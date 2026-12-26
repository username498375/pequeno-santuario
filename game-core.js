/* Santuario • deterministic, dependency-free game model. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.Sanctuary=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const CONFIG={
  saveVersion:2, hatchSeconds:8, bredHatchSeconds:15,
  startingPoints:30, startingFood:2, foodPrice:5, foodPackPrice:18,
  eggPrices:{common:70,rare:160,magic:300},
  eggWeights:{common:[.50,.36,.12,.02],rare:[.16,.22,.48,.14],magic:[.03,.07,.30,.60]},
  age:[0,40,120], growthCare:[0,2,7],
  decay:{food:.60,joy:.45,hygiene:.34,energy:.26},
  needAlertThreshold:45, needCriticalThreshold:20,
  levelCapacity:[3,6,10], expansionPrices:[115,260], bounds:[.64,.79,.92],
  freeFoodCooldown:22, minigameCooldown:35, breedCooldown:90,
  species:[
    {id:"rabbit",label:"Conejo",rarity:"Común",tier:0,col:0,mark:"🐰",names:["Nube","Copito","Luna","Pompón"]},
    {id:"fox",label:"Zorro",rarity:"Común",tier:0,col:1,mark:"🦊",names:["Chispa","Canela","Sol","Ginger"]},
    {id:"panda",label:"Panda rojo",rarity:"Raro",tier:1,col:2,mark:"🐾",names:["Bambú","Mochi","Avellana","Maple"]},
    {id:"dragon",label:"Dragón",rarity:"Legendario",tier:2,col:3,mark:"🐉",names:["Bruma","Esmeralda","Nimbo","Draco"]}
  ],
  decorations:[
    {id:"flowers",label:"Flores",price:25,icon:"🌷",col:0,row:1,x:.20,y:.78,size:70},
    {id:"rocks",label:"Rocas de jardín",price:30,icon:"🪨",col:1,row:0,x:.47,y:.49,size:76},
    {id:"pond",label:"Estanque pequeño",price:40,icon:"💧",col:2,row:0,x:.48,y:.77,size:108},
    {id:"butterfly",label:"Mariposas",price:45,icon:"🦋",col:1,row:1,x:.25,y:.46,size:64}
  ]
};
const ACTIONS={
 feed:{stat:"food",restore:36,cooldown:6,icon:"🍎",label:"Alimentar"},
 pet:{stat:"joy",restore:21,cooldown:5,icon:"❤️",label:"Acariciar"},
 clean:{stat:"hygiene",restore:35,cooldown:6,icon:"🫧",label:"Limpiar"},
 play:{stat:"joy",restore:34,cooldown:8,icon:"⚽",label:"Jugar"},
 rest:{stat:"energy",restore:38,cooldown:8,icon:"💤",label:"Descansar"}
};
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const sp=id=>CONFIG.species.find(x=>x.id===id)||CONFIG.species[0];
const count=s=>s.pets.length+s.eggs.length;
const capacity=s=>CONFIG.levelCapacity[s.level];
const isFull=s=>count(s)>=capacity(s);
function makeId(s,prefix){return prefix+(++s.nextId);}
function randomPoint(s,rng=Math.random){return{x:.13+rng()*(CONFIG.bounds[s.level]-.21),y:.44+rng()*.39};}
function egg(s,kind="common",rng=Math.random,speciesId=null){
 const pos=randomPoint(s,rng);
 return {id:makeId(s,"e"),kind,speciesId,remaining:speciesId?CONFIG.bredHatchSeconds:CONFIG.hatchSeconds,...pos};
}
function createState(rng=Math.random){
 const s={version:CONFIG.saveVersion,points:CONFIG.startingPoints,food:CONFIG.startingFood,level:0,
   pets:[],eggs:[],collection:{},decorations:[],activeTime:0,nextId:0,freeFoodAt:0,minigameAt:0,
   sound:true,selected:null,stats:{hatched:0,care:0,earned:0,breeds:0,minigames:0}};
 s.eggs.push(egg(s,"common",rng));return s;
}
function stage(p){return p.age>=CONFIG.age[2]&&p.care>=CONFIG.growthCare[2]?2:p.age>=CONFIG.age[1]&&p.care>=CONFIG.growthCare[1]?1:0;}
function ageName(p){return ["Cría","Joven","Adulto"][stage(p)];}
function chooseSpecies(kind,rng){
 const weights=CONFIG.eggWeights[kind]||CONFIG.eggWeights.common;
 let n=rng();for(let i=0;i<weights.length;i++){n-=weights[i];if(n<0)return CONFIG.species[i].id;}return CONFIG.species.at(-1).id;
}
function hatch(s,e,rng=Math.random){
 const id=e.speciesId||chooseSpecies(e.kind,rng),spec=sp(id);
 let name=spec.names[Math.floor(rng()*spec.names.length)];
 if(s.pets.some(p=>p.name===name)){let i=2;while(s.pets.some(p=>p.name===name+" "+i))i++;name+=" "+i;}
 const p={id:makeId(s,"p"),species:id,name,age:0,care:0,needs:{food:64,joy:65,hygiene:72,energy:76},cooldowns:{},breedAt:0,rescue:!!e.rescue,x:clamp(e.x,.1,CONFIG.bounds[s.level]),y:e.y};
 s.pets.push(p);s.collection[id]=(s.collection[id]||0)+1;s.stats.hatched++;s.selected=p.id;
 return p;
}
function tick(s,dt,rng=Math.random){
 if(!Number.isFinite(dt)||dt<=0)return [];
 dt=Math.min(dt,60);s.activeTime+=dt;
 let events=[];
 for(const p of s.pets){
  const before=stage(p);p.age+=dt;
  for(const k in CONFIG.decay)p.needs[k]=clamp(p.needs[k]-CONFIG.decay[k]*dt,0,100);
  if(stage(p)>before)events.push({type:"growth",pet:p,stage:stage(p)});
 }
 const hatched=[];
 for(const e of s.eggs){e.remaining-=dt;if(e.remaining<=0){hatched.push(e);events.push({type:"hatch",pet:hatch(s,e,rng)});}}
 if(hatched.length)s.eggs=s.eggs.filter(e=>!hatched.includes(e));
 return events;
}
function fail(reason){return{ok:false,reason};}
function credit(s,n){s.points+=n;s.stats.earned+=n;}
function care(s,id,action){
 const p=s.pets.find(x=>x.id===id),a=ACTIONS[action];if(!p||!a)return fail("Selecciona una mascota.");
 if((p.cooldowns[action]||0)>s.activeTime)return fail("Espera un poquito antes de repetir.");
 const missing=100-p.needs[a.stat];if(missing<9)return fail("No lo necesita todavía.");
 if(action==="feed"&&s.food<1)return fail("No queda comida. Consigue comida en la tienda.");
 if(action==="play"&&p.needs.energy<18)return fail("Necesita descansar antes de jugar.");
 const before=stage(p),restore=Math.min(missing,a.restore);p.needs[a.stat]+=restore;
 if(action==="feed")s.food--;
 if(action==="play")p.needs.energy=clamp(p.needs.energy-8,0,100);
 p.care++;p.cooldowns[action]=s.activeTime+a.cooldown;
 const points=Math.max(2,Math.round(restore/3.5));credit(s,points);s.stats.care++;
 return{ok:true,points,pet:p,grew:stage(p)>before};
}
function buyEgg(s,kind,rng=Math.random){
 if(!(kind in CONFIG.eggPrices))return fail("Tipo de huevo desconocido.");
 if(isFull(s))return fail("El terreno está lleno. Amplía el espacio.");
 const price=CONFIG.eggPrices[kind];if(s.points<price)return fail("No tienes suficientes puntos.");
 s.points-=price;const e=egg(s,kind,rng);s.eggs.push(e);return{ok:true,egg:e};
}
function buyFood(s,pack=false){
 const price=pack?CONFIG.foodPackPrice:CONFIG.foodPrice,n=pack?4:1;
 if(s.points<price)return fail("No tienes suficientes puntos.");
 s.points-=price;s.food+=n;return{ok:true,n};
}
function forage(s){if(s.activeTime<s.freeFoodAt)return fail("La fruta todavía está creciendo.");s.food++;s.freeFoodAt=s.activeTime+CONFIG.freeFoodCooldown;return{ok:true};}
function expand(s){if(s.level>=CONFIG.expansionPrices.length)return fail("Tu terreno ya está completo.");const price=CONFIG.expansionPrices[s.level];if(s.points<price)return fail("No tienes suficientes puntos.");s.points-=price;s.level++;return{ok:true};}
function decorationSpec(id){return CONFIG.decorations.find(d=>d.id===id);}
function ownsDecoration(s,id){return s.decorations.some(d=>d.id===id);}
function makeDecoration(s,id){
 const d=decorationSpec(id);if(!d)return null;
 return{id,x:clamp(d.x,.13,CONFIG.bounds[s.level]-.04),y:clamp(d.y,.42,.86)};
}
function buyDecoration(s,id){
 const d=decorationSpec(id);if(!d)return fail("Decoración desconocida.");
 if(ownsDecoration(s,id))return fail("Ya tienes esta decoración.");
 if(s.points<d.price)return fail("No tienes suficientes puntos.");
 s.points-=d.price;const placed=makeDecoration(s,id);s.decorations.push(placed);return{ok:true,decoration:placed};
}
function moveDecoration(s,id,x,y){
 const d=s.decorations.find(d=>d.id===id);if(!d||!Number.isFinite(x)||!Number.isFinite(y))return false;
 const margin=id==="pond"?.10:.06;
 d.x=clamp(x,.12+margin/2,CONFIG.bounds[s.level]-margin);
 d.y=clamp(y,.42,.88);
 return true;
}
const NEEDS = {
 food:{label:"Alimentación",icon:"🍎",message:"Tiene hambre"},
 joy:{label:"Felicidad",icon:"❤️",message:"Necesita afecto o juego"},
 hygiene:{label:"Higiene",icon:"🫧",message:"Necesita limpieza"},
 energy:{label:"Energía",icon:"⚡",message:"Necesita descansar"}
};
function needLevel(value){
 const shown=Math.round(value);
 return shown<=CONFIG.needCriticalThreshold?"critical":shown<=CONFIG.needAlertThreshold?"warning":"normal";
}
function needsAttention(p){
 return Object.entries(NEEDS).map(([id,info])=>({id,...info,value:Math.round(p.needs[id]),level:needLevel(p.needs[id])}))
 .filter(n=>n.level!=="normal").sort((a,b)=>a.value-b.value);
}
// Each expansion removes only its own group of large rocks. Bounds still enforce the locked land.
function blockingRocks(level){
 return [
  {tier:0,x:.71,y:.46,size:.22,flip:false},{tier:0,x:.71,y:.66,size:.24,flip:true},{tier:0,x:.71,y:.84,size:.22,flip:false},
  {tier:1,x:.89,y:.45,size:.24,flip:true},{tier:1,x:.88,y:.65,size:.23,flip:false},{tier:1,x:.89,y:.84,size:.25,flip:true}
 ].filter(r=>r.tier>=level);
}
function eligiblePair(s,a,b){
 if(!a||!b||a.id===b.id||a.species!==b.species)return false;
 return [a,b].every(p=>stage(p)===2&&Object.values(p.needs).every(v=>v>=65)&&p.breedAt<=s.activeTime);
}
function breed(s,id,rng=Math.random){
 const a=s.pets.find(p=>p.id===id),b=s.pets.find(p=>eligiblePair(s,a,p));
 if(!a||!b)return fail("Necesitas dos adultos de la misma especie, bien cuidados y disponibles.");
 if(isFull(s))return fail("Necesitas espacio libre para un huevo.");
 const e=egg(s,"common",rng,a.species);
 for(const p of [a,b]){p.breedAt=s.activeTime+CONFIG.breedCooldown;p.needs.energy=clamp(p.needs.energy-20,0,100);p.needs.joy=clamp(p.needs.joy-8,0,100);}
 s.eggs.push(e);s.stats.breeds++;return{ok:true,egg:e};
}
function salePrice(p){return p.rescue?0:22+sp(p.species).tier*40+stage(p)*12;}
function removePet(s,id,mode,rng=Math.random){
 const p=s.pets.find(x=>x.id===id);if(!p)return fail("No existe la mascota.");
 if(!["sell","release","trade"].includes(mode))return fail("Acción desconocida.");
 s.pets=s.pets.filter(x=>x.id!==id);if(s.selected===id)s.selected=s.pets[0]?.id||null;
 let reward=0,newEgg=null;
 // Sale is a one-time transaction, not earned care points.
 if(mode==="sell"){reward=salePrice(p);s.points+=reward;}
 if(mode==="trade"){
  const kind=["common","rare","magic"][sp(p.species).tier];
  newEgg=egg(s,kind,rng);newEgg.rescue=!!p.rescue;s.eggs.push(newEgg);
 }
 return{ok:true,reward,egg:newEgg};
}
function rescue(s,rng=Math.random){
 if(count(s)!==0)return fail("Ya tienes mascotas o huevos.");
 if(s.points>=CONFIG.eggPrices.common)return fail("Puedes comprar otro huevo en la tienda.");
 // Prevent free-hatch/sell farming: rescue pets cannot be sold for points.
 const e=egg(s,"common",rng);e.rescue=true;s.eggs.push(e);return{ok:true,egg:e};
}
function rename(s,id,name){const p=s.pets.find(x=>x.id===id);name=String(name).trim().slice(0,20);if(!p||!name)return fail("Escribe un nombre.");p.name=name;return{ok:true};}
function move(s,id,x,y){const p=s.pets.find(p=>p.id===id);if(!p)return false;p.x=clamp(x,.10,CONFIG.bounds[s.level]);p.y=clamp(y,.40,.88);return true;}
function minigameReady(s,id){
 const p=s.pets.find(x=>x.id===id);
 if(!p)return fail("Selecciona una mascota para jugar.");
 if(s.activeTime<s.minigameAt)return fail("Descansa un momento antes de repetir.");
 if(p.needs.energy<18)return fail("Tu mascota necesita descansar.");
 return{ok:true};
}
function completeMinigame(s,id,hits){
 const p=s.pets.find(x=>x.id===id);if(!p)return fail("Selecciona una mascota.");
 if(s.activeTime<s.minigameAt)return fail("Descansa un momento antes de repetir.");
 // A game admitted while energy was sufficient can finish even if energy falls during play.
 hits=clamp(Math.floor(hits),0,12);
 const points=hits*2;credit(s,points);s.stats.minigames++;p.needs.joy=clamp(p.needs.joy+hits*2,0,100);p.needs.energy=clamp(p.needs.energy-12,0,100);s.minigameAt=s.activeTime+CONFIG.minigameCooldown;
 if(hits>=4){p.care++;s.stats.care++;}
 return{ok:true,points};
}
function load(raw,rng=Math.random){
 try{
 const s=typeof raw==="string"?JSON.parse(raw):raw;
 if(!s||![1,CONFIG.saveVersion].includes(s.version)||!Array.isArray(s.pets)||!Array.isArray(s.eggs)||!Number.isFinite(s.points)||!Number.isFinite(s.activeTime)||!Number.isFinite(s.food)||!s.stats||!s.collection||!Array.isArray(s.decorations)||!Number.isInteger(s.level)||s.level<0||s.level>=CONFIG.levelCapacity.length)return createState(rng);
 if(s.version===1){
  // Preserve previous purchases, replacing the obsolete ball and bed without charging again.
  const replace={ball:"rocks",bed:"pond",flowers:"flowers",butterfly:"butterfly"};
  s.decorations=[...new Set(s.decorations.map(d=>replace[d]).filter(Boolean))].map(id=>makeDecoration(s,id));
  s.version=2;s.sound=true;
 }else{
  s.decorations=s.decorations.filter(d=>d&&decorationSpec(d.id)&&Number.isFinite(d.x)&&Number.isFinite(d.y));
 }
 return s;
 }catch{return createState(rng);}
}
return{CONFIG,ACTIONS,sp,clamp,count,capacity,isFull,createState,stage,ageName,tick,care,buyEgg,buyFood,forage,expand,buyDecoration,ownsDecoration,decorationSpec,moveDecoration,NEEDS,needLevel,needsAttention,blockingRocks,eligiblePair,breed,salePrice,removePet,rescue,rename,move,minigameReady,completeMinigame,load};
});
