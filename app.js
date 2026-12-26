/* Santuario • mobile UI, active-time simulation, gestures, offline storage. */
(() => {
"use strict";
const G=window.Sanctuary,C=G.CONFIG, $=id=>document.getElementById(id);
const SAVE_KEY="pequeno-santuario.save";
let storageOK=true, raw=null;try{raw=localStorage.getItem(SAVE_KEY);}catch{storageOK=false;}
let s=G.load(raw),tab="care",toastTimer=0,modalAction=null,last=performance.now(),saveClock=0,lastUI=0,drag=null,mini=null;
const entityMap=new Map(),decorationMap=new Map(),walks=new Map(),bubbles=new Map(),fx=$("sceneFx");
let socialAt=s.activeTime+6, ambience=$("ambience"), lockedLevel=-1;
let audioStarting=false,audioRun=0,audioContext=null,audioBuffer=null,audioNode=null;
const esc=t=>String(t).replace(/[&<>"']/g,v=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[v]));
const selected=()=>s.pets.find(p=>p.id===s.selected)||s.pets[0];
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(s));storageOK=true;}catch{storageOK=false;document.querySelector(".footer span").textContent="Guardado no disponible en este navegador";}}
function announce(message){$("toast").textContent=message;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2600);}
function reward(p,points){const el=document.createElement("span");el.className="float-reward";el.textContent="+"+points+" ✦";el.style.left=(p.x*100)+"%";el.style.top=(p.y*100-13)+"%";fx.append(el);setTimeout(()=>el.remove(),1250);}
function spriteStyle(species,stage){return "background-position:"+(G.sp(species).col*100/3)+"% "+(stage*50)+"%;";}
function sprite(species,stage){return '<div class="pet-sprite" style="'+spriteStyle(species,stage)+'"></div>';}
function rarity(spec){return spec.tier===2?"magic":spec.tier===1?"rare":"";}
function growthText(p){const st=G.stage(p);if(st===2)return "Ya es adulto";const next=st+1;return "Siguiente etapa: "+["","Joven","Adulto"][next]+" · "+Math.max(0,C.growthCare[next]-p.care)+" cuidados · "+Math.max(0,Math.ceil(C.age[next]-p.age))+" s";}
function careAvailable(p,action){const a=G.ACTIONS[action];return !(p.cooldowns[action]>s.activeTime)&&p.needs[a.stat]<=91&&(action!=="feed"||s.food>0)&&(action!=="play"||p.needs.energy>=18);}
function updateHud(){
 $("points").textContent=s.points;$("foodStock").textContent=s.food;$("capacity").textContent=G.count(s)+" / "+G.capacity(s);
 $("habitatStatus").textContent=["Santuario inicial","Jardín ampliado","Gran santuario"][s.level];
 updateSoundButton();
 const remaining=Math.max(0,Math.ceil(s.freeFoodAt-s.activeTime));$("forage").disabled=remaining>0;
 $("forage").innerHTML=remaining?"🌿 Fruta en "+remaining+" s":"🌿 Recoger fruta";
 renderLocked();
 if(s.eggs.length>0&&s.pets.length===0)$("sceneHint").textContent="Tu primer amigo está por nacer…";
 else if(s.pets.length===0)$("sceneHint").textContent="Consigue un huevo para empezar";
 else if(s.eggs.length>0)$("sceneHint").textContent="Un huevo está incubándose…";
 else $("sceneHint").textContent="Toca o arrastra una mascota";
}
function decorSprite(spec){return '<span class="decor-sprite" style="background-position:'+spec.col*50+'% '+spec.row*100+'%"></span>';}
function renderLocked(){
 if(lockedLevel===s.level)return;lockedLevel=s.level;
 const layer=$("locked");layer.replaceChildren();
 for(const rock of G.blockingRocks(s.level)){
  const el=document.createElement("button");el.type="button";el.className="blocking-rock"+(rock.flip?" flipped":"");
  el.style.setProperty("--x",rock.x*100+"%");el.style.setProperty("--y",rock.y*100+"%");el.style.setProperty("--rock-size",rock.size*100+"%");
  el.setAttribute("aria-label","Rocas grandes: ampliar terreno");el.innerHTML=decorSprite({col:0,row:0});
  el.addEventListener("click",()=>setTab("shop"));layer.append(el);
 }
 if(s.level<2){const el=document.createElement("button");el.type="button";el.className="rock-unlock";el.textContent="🔒 Ampliar";el.addEventListener("click",()=>setTab("shop"));layer.append(el);}
}
function renderDecorations(){
 const ids=new Set();
 for(const d of s.decorations){
  const spec=G.decorationSpec(d.id);if(!spec)continue;ids.add(d.id);
  let el=decorationMap.get(d.id);
  if(!el){
    el=document.createElement("button");el.type="button";el.className="deco";el.dataset.decor=d.id;el.setAttribute("aria-label",spec.label+": arrastra para mover");
    el.innerHTML=decorSprite(spec);el.addEventListener("pointerdown",e=>startDecorationDrag(e,d.id));el.addEventListener("pointermove",moveDrag);el.addEventListener("pointerup",endDrag);el.addEventListener("pointercancel",endDrag);
    decorationMap.set(d.id,el);$("decorationLayer").append(el);
  }
  el.style.setProperty("--x",d.x*100+"%");el.style.setProperty("--y",d.y*100+"%");el.style.setProperty("--deco-size",spec.size+"px");
  el.style.zIndex=String(drag?.kind==="decor"&&drag.id===d.id?999:Math.round(d.y*100));
 }
 for(const [id,el] of decorationMap)if(!ids.has(id)){el.remove();decorationMap.delete(id);}
}
function makePet(p){
 const el=document.createElement("button");el.type="button";el.className="pet";el.dataset.id=p.id;
 el.innerHTML='<span class="pet-shadow"></span>'+sprite(p.species,G.stage(p))+'<span class="pet-label"></span><span class="pet-alerts" hidden></span>';
 el.addEventListener("pointerdown",e=>startDrag(e,p.id));el.addEventListener("pointermove",moveDrag);el.addEventListener("pointerup",endDrag);el.addEventListener("pointercancel",endDrag);
 el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();selectPet(p.id);}});
 // Keyboard/synthetic click; pointer taps are handled by pointerup.
 el.addEventListener("click",e=>{if(e.detail===0)selectPet(p.id);});
 return el;
}
function makeEgg(e){
 const el=document.createElement("div");el.className="egg";el.dataset.id=e.id;el.dataset.kind=e.kind;el.innerHTML='<div class="egg-shell"></div><span class="egg-time"></span>';
 el.setAttribute("role","img");return el;
}
function updateEntities(){
 const ids=new Set();
 for(const p of s.pets){
  ids.add(p.id);let el=entityMap.get(p.id);
  if(!el){el=makePet(p);entityMap.set(p.id,el);$("entities").append(el);}
  const st=G.stage(p);
  el.dataset.stage=st;el.classList.toggle("selected",p.id===s.selected);
  el.style.setProperty("--x",p.x*100+"%");el.style.setProperty("--y",p.y*100+"%");el.style.zIndex=String(drag?.id===p.id?999:Math.round(p.y*100));
  el.querySelector(".pet-sprite").style.cssText=spriteStyle(p.species,st);
  const label=el.querySelector(".pet-label");if(label.textContent!==p.name)label.textContent=p.name;
  const needs=G.needsAttention(p),alert=el.querySelector(".pet-alerts");
  const key=needs.map(n=>n.id+":"+n.level).join(",");
  if(el.dataset.alerts!==key){el.dataset.alerts=key;alert.hidden=needs.length===0;alert.innerHTML=needs.map(n=>'<span class="need-icon '+n.level+'" title="'+n.message+'">'+n.icon+'</span>').join("");}
  el.setAttribute("aria-label",p.name+", "+G.sp(p.species).label+", "+G.ageName(p)+(needs.length?", "+needs.map(n=>n.message).join(", "):""));
  // Social/care animations do not reuse the needs indicator.
  const reaction=bubbles.get(p.id),reacting=!!reaction&&reaction.until>s.activeTime;
  el.classList.toggle("reacting",reacting);
  if(!reacting)bubbles.delete(p.id);
 }
 for(const egg of s.eggs){
  ids.add(egg.id);let el=entityMap.get(egg.id);if(!el){el=makeEgg(egg);entityMap.set(egg.id,el);$("entities").append(el);}
  el.style.setProperty("--x",egg.x*100+"%");el.style.setProperty("--y",egg.y*100+"%");el.style.zIndex=String(Math.round(egg.y*100));const txt=Math.max(1,Math.ceil(egg.remaining))+" s";
  el.querySelector(".egg-time").textContent=txt;el.setAttribute("aria-label","Huevo, eclosiona en "+txt);
 }
 for(const [id,el] of entityMap)if(!ids.has(id)){el.remove();entityMap.delete(id);walks.delete(id);bubbles.delete(id);}
}
function selectPet(id){if(!s.pets.some(p=>p.id===id))return;s.selected=id;setTab("care");updateEntities();save();}
function startDrag(e,id){
 if(e.button!==0&&e.pointerType==="mouse")return;e.preventDefault();
 const p=s.pets.find(p=>p.id===id);if(!p)return;
 s.selected=id;setTab("care");updateEntities();
 const rect=$("scene").getBoundingClientRect();drag={kind:"pet",id,pointerId:e.pointerId,x:e.clientX,y:e.clientY,offsetX:p.x-(e.clientX-rect.left)/rect.width,offsetY:p.y-(e.clientY-rect.top)/rect.height,moved:false};
 try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
 e.currentTarget.classList.add("dragging");
}
function startDecorationDrag(e,id){
 if(e.button!==0&&e.pointerType==="mouse")return;e.preventDefault();
 const d=s.decorations.find(d=>d.id===id);if(!d)return;
 const rect=$("scene").getBoundingClientRect();drag={kind:"decor",id,pointerId:e.pointerId,x:e.clientX,y:e.clientY,offsetX:d.x-(e.clientX-rect.left)/rect.width,offsetY:d.y-(e.clientY-rect.top)/rect.height,moved:false};
 try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
 e.currentTarget.classList.add("dragging");
}
function moveDrag(e){
 if(!drag||drag.pointerId!==e.pointerId)return;e.preventDefault();
 if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;
 if(!drag.moved)return;const rect=$("scene").getBoundingClientRect();
 const x=(e.clientX-rect.left)/rect.width+drag.offsetX,y=(e.clientY-rect.top)/rect.height+drag.offsetY;
 if(drag.kind==="decor"){G.moveDecoration(s,drag.id,x,y);renderDecorations();}else{G.move(s,drag.id,x,y);updateEntities();}
}
function endDrag(e){if(!drag||drag.pointerId!==e.pointerId)return;e.preventDefault();const p=drag.kind==="pet"?s.pets.find(p=>p.id===drag.id):null;if(p)walks.set(p.id,{until:s.activeTime+4,tx:p.x,ty:p.y});e.currentTarget.classList.remove("dragging");try{e.currentTarget.releasePointerCapture(e.pointerId);}catch{}drag=null;renderDecorations();save();}
function shopItem(icon,title,detail,action,price,disabled=false,extra=""){
 return '<div class="shop-item"><div class="shop-icon">'+icon+'</div><div class="shop-copy"><b>'+title+'</b><small>'+detail+'</small></div><button class="shop-buy" data-do="'+action+'" '+extra+(disabled?' disabled':'')+'>'+price+'</button></div>';
}
function renderCare(){
 const p=selected();if(!p){
  let body=s.eggs.length?'<div class="empty"><span class="big">🥚</span><h2>¡Paciencia!</h2><p class="sub">Tu primer huevo está incubándose. Cuando nazca, podrás cuidarlo aquí.</p></div>':
  '<div class="empty"><span class="big">🌱</span><h2>Tu santuario espera</h2><p class="sub">Adopta un nuevo amigo.</p><div style="margin-top:12px"><button class="primary" data-do="'+(s.points<C.eggPrices.common?"rescue":"shop")+'">'+(s.points<C.eggPrices.common?"Huevo de rescate gratuito":"Ir a la tienda")+'</button></div></div>';
  return body;
 }
 s.selected=p.id;const spec=G.sp(p.species),st=G.stage(p);
 let html='<div class="pethead"><div class="pet-avatar">'+sprite(p.species,st)+'</div><div class="pet-info"><div class="name-row"><h2>'+esc(p.name)+'</h2><button class="edit" aria-label="Cambiar nombre" data-do="rename">✎</button></div><p class="sub">'+spec.label+'</p><div style="margin-top:5px"><span class="pill '+rarity(spec)+'">'+spec.rarity+'</span><span class="pill">'+G.ageName(p)+'</span></div></div></div>';
 if(s.pets.length>1)html+='<div class="pet-switch">'+s.pets.map(x=>'<button data-do="select" data-id="'+x.id+'" class="'+(x.id===p.id?"active":"")+'">'+G.sp(x.species).mark+' '+esc(x.name)+'</button>').join("")+'</div>';
 const names={food:["🍎 Alimentación","#dfa03d"],joy:["❤️ Felicidad","#e1809b"],hygiene:["🫧 Higiene","#62a9cf"],energy:["⚡ Energía","#78b865"]};
 html+='<div class="stats">'+Object.entries(names).map(([k,[label,col]])=>'<div class="stat"><span>'+label+'</span><b data-stat="'+k+'">'+Math.round(p.needs[k])+'%</b><div class="bar"><i data-bar="'+k+'" style="--v:'+p.needs[k]+'%;--color:'+col+'" class="'+G.needLevel(p.needs[k])+'"></i></div></div>').join("")+'</div>';
 html+='<div class="actions">'+Object.entries(G.ACTIONS).map(([id,a])=>'<button class="action '+(careAvailable(p,id)?"ready":"")+'" data-do="care" data-action="'+id+'" '+(careAvailable(p,id)?"":' disabled')+'><span>'+a.icon+'</span>'+a.label+'<em data-timer="'+id+'">'+((p.cooldowns[id]||0)>s.activeTime?Math.ceil(p.cooldowns[id]-s.activeTime)+" s":id==="feed"&&s.food===0?"Sin comida":"")+'</em></button>').join("")+'</div>';
 html+='<div class="growth"><span>🌱 <strong> '+G.ageName(p)+'</strong></span><span id="growthText">'+growthText(p)+'</span></div>';
 const pair=s.pets.some(x=>G.eligiblePair(s,p,x));
 html+='<div class="care-menu"><button class="breed" data-do="breed" '+(pair&&!G.isFull(s)?"":' disabled')+'>🥚 Reproducir</button><button data-do="sell">Vender · '+G.salePrice(p)+' ✦</button><button data-do="trade">Intercambiar</button><button class="danger" data-do="release">Liberar</button></div>';
 if(st===2&&!pair)html+='<p class="sub">Para reproducir: dos adultos de la misma especie, necesidades ≥65% y espacio libre.</p>';
 return html;
}
function renderShop(){
 let h='<h2>Tienda</h2><p class="sub">Invierte los puntos que ganas cuidando a tus mascotas.</p>';
 h+='<h3>Comida</h3><div class="shop-list">'+shopItem("🍎","Comida básica","Una ración","food",C.foodPrice+" ✦",s.points<C.foodPrice)+shopItem("🧺","Cesta de comida","Cuatro raciones","foodpack",C.foodPackPrice+" ✦",s.points<C.foodPackPrice)+'</div>';
 h+='<h3>Huevos</h3><div class="shop-list">';
 const eggs=[["common","🥚","Huevo común","Principalmente especies comunes"],["rare","🩵","Huevo especial","Más probabilidades de especies raras"],["magic","💜","Huevo mágico","Mayor probabilidad de dragón"]];
 for(const [id,icon,label,detail] of eggs)h+=shopItem(icon,label,detail,"egg",C.eggPrices[id]+" ✦",s.points<C.eggPrices[id]||G.isFull(s),'data-kind="'+id+'" ');
 h+='</div>';
 if(s.level<2)h+='<h3>Espacio</h3><div class="shop-list">'+shopItem("🌳","Ampliar terreno","Capacidad "+G.capacity(s)+" → "+C.levelCapacity[s.level+1],"expand",C.expansionPrices[s.level]+" ✦",s.points<C.expansionPrices[s.level])+'</div>';
 h+='<h3>Decoración</h3><div class="shop-list">'+C.decorations.map(d=>shopItem(decorSprite(d),d.label,G.ownsDecoration(s,d.id)?"Arrastra para recolocarla":"Coloca y mueve en el jardín","decor",G.ownsDecoration(s,d.id)?"✓":d.price+" ✦",G.ownsDecoration(s,d.id)||s.points<d.price,'data-id="'+d.id+'" ')).join("")+'</div>';
 if(G.isFull(s))h+='<p class="sub">El terreno está lleno. Amplía el espacio o libera una plaza.</p>';
 return h;
}
function renderAlbum(){
 const n=C.species.filter(x=>s.collection[x.id]).length;
 return '<div class="collection-top"><h2>Colección</h2><span class="pill">'+n+' / '+C.species.length+' especies</span></div><p class="sub">Cada nueva especie queda registrada para siempre.</p><div class="album-grid">'+C.species.map(spec=>{const known=s.collection[spec.id];return '<div class="album-card '+(known?"":"unknown")+'"><div class="portrait">'+sprite(spec.id,2)+'</div><b>'+(known?spec.label:"Por descubrir")+'</b><span class="pill '+rarity(spec)+'">'+spec.rarity+'</span><small>'+(known?known+" nacimientos":"?")+'</small></div>';}).join("")+'</div><div class="growth"><span>🥚 '+s.stats.hatched+' nacimientos</span><strong>❤️ '+s.stats.care+' cuidados</strong></div>';
}
function renderGames(){
 const p=selected(),ready=p?G.minigameReady(s,p.id).ok:false;
 return '<h2>Juega con tu mascota</h2><div class="game-card"><h3>✨ Atrapa luciérnagas</h3><p>Toca las luciérnagas antes de que se escapen. Tienes 12 segundos para conseguir puntos'+(p?" con "+esc(p.name):"")+'.</p><button class="primary" data-do="minigame" '+(ready?"":'disabled')+'>'+(ready?"Empezar":!p?"Primero consigue una mascota":s.activeTime<s.minigameAt?"Descanso · "+Math.ceil(s.minigameAt-s.activeTime)+" s":"Necesita descansar")+'</button></div><p class="sub">Cada luciérnaga atrapada suma 2 puntos y mejora su felicidad.</p>';
}
function renderPanel(){$("panel").innerHTML=({care:renderCare,shop:renderShop,album:renderAlbum,games:renderGames}[tab])();}
function setTab(t){tab=t;document.querySelectorAll(".tab").forEach(el=>{el.classList.toggle("active",el.dataset.tab===t);el.setAttribute("aria-selected",el.dataset.tab===t?"true":"false");});renderPanel();}
function refresh(){updateHud();updateEntities();renderPanel();renderDecorations();save();}
function updateDynamic(){
 updateHud();if(tab==="care"){
  const p=selected();if(!p)return;
  for(const [k,v] of Object.entries(p.needs)){let b=$("panel").querySelector('[data-stat="'+k+'"]'),bar=$("panel").querySelector('[data-bar="'+k+'"]');if(b)b.textContent=Math.round(v)+"%";if(bar){bar.style.setProperty("--v",v+"%");bar.className=G.needLevel(v);}}
  const growth=$("growthText");if(growth)growth.textContent=growthText(p);
  for(const [id,a] of Object.entries(G.ACTIONS)){const btn=$("panel").querySelector('[data-action="'+id+'"]'),txt=$("panel").querySelector('[data-timer="'+id+'"]');if(btn){const yes=careAvailable(p,id);btn.disabled=!yes;btn.classList.toggle("ready",yes);}if(txt)txt.textContent=(p.cooldowns[id]||0)>s.activeTime?Math.ceil(p.cooldowns[id]-s.activeTime)+" s":id==="feed"&&!s.food?"Sin comida":"";}
  const breed=$("panel").querySelector('[data-do="breed"]');if(breed)breed.disabled=G.isFull(s)||!s.pets.some(x=>G.eligiblePair(s,p,x));
 }else if(tab==="games"){const p=selected(),b=$("panel").querySelector('[data-do="minigame"]');if(b&&p){b.disabled=!G.minigameReady(s,p.id).ok;b.textContent=b.disabled?(s.activeTime<s.minigameAt?"Descanso · "+Math.ceil(s.minigameAt-s.activeTime)+" s":"Necesita descansar"):"Empezar";}}
}
function openModal(html,action=null){$("modalContent").innerHTML=html;$("modal").hidden=false;modalAction=action;const el=$("modalContent").querySelector("input, button");el?.focus();}
function closeModal(){if(mini)mini=null;$("modal").hidden=true;modalAction=null;}
function confirmDialog(title,desc,label,action,danger=false){openModal('<h2 id="modalTitle">'+title+'</h2><p>'+desc+'</p><div class="modal-actions"><button class="secondary" data-modal="cancel">Cancelar</button><button class="primary '+(danger?"danger":"")+'" data-modal="confirm">'+label+'</button></div>',action);}
function renamed(p){openModal('<h2 id="modalTitle">Cambiar nombre</h2><p>Elige un nombre para tu '+G.sp(p.species).label.toLowerCase()+'.</p><input id="newName" maxlength="20" value="'+esc(p.name)+'" aria-label="Nombre"><div class="modal-actions"><button class="secondary" data-modal="cancel">Cancelar</button><button class="primary" data-modal="confirm">Guardar</button></div>',()=>{const r=G.rename(s,p.id,$("newName").value);if(!r.ok){announce(r.reason);return false;}refresh();return true;});}
function handle(result,success){if(!result.ok){announce(result.reason);return false;}if(success)announce(success);refresh();return true;}
function perform(action,btn){
 const p=selected();
 switch(action){
 case "care":if(p){const r=G.care(s,p.id,btn.dataset.action);if(r.ok){bubbles.set(p.id,{until:s.activeTime+.85});reward(p,r.points);announce(r.grew?p.name+" ha crecido. +"+r.points+" ✦":"+"+r.points+" puntos");refresh();}else announce(r.reason);}break;
 case "shop":setTab("shop");break;
 case "egg":handle(G.buyEgg(s,btn.dataset.kind),"Huevo en incubación");break;
 case "food":handle(G.buyFood(s),"Comida comprada");break;
 case "foodpack":handle(G.buyFood(s,true),"4 raciones añadidas");break;
 case "expand":handle(G.expand(s),"¡Terreno ampliado!");break;
 case "decor":handle(G.buyDecoration(s,btn.dataset.id),"Decoración añadida");break;
 case "select":selectPet(btn.dataset.id);break;
 case "rename":if(p)renamed(p);break;
 case "breed":if(p)handle(G.breed(s,p.id),"¡Un nuevo huevo está en camino!");break;
 case "sell":case "release":case "trade":if(p){
  const words={sell:["Vender",esc(p.name)+" dejará el santuario a cambio de "+G.salePrice(p)+" puntos."],release:["Liberar",esc(p.name)+" dejará el santuario. No recibirás puntos."],trade:["Intercambiar",esc(p.name)+" dejará el santuario y recibirás un huevo misterioso de su categoría."]}[action];
  confirmDialog(words[0]+" mascota",words[1]+" Esta acción no se puede deshacer.",words[0],()=>handle(G.removePet(s,p.id,action),action==="trade"?"¡Nuevo huevo recibido!":action==="sell"?"Mascota vendida":"Mascota liberada"),true);
 }break;
 case "rescue":handle(G.rescue(s),"Huevo de rescate en incubación");break;
 case "minigame":if(p)startMinigame(p);break;
 }
}
function startMinigame(p){
 const ready=G.minigameReady(s,p.id);if(!ready.ok){announce(ready.reason);return;}
 mini={petId:p.id,started:s.activeTime,hits:0,nextAt:s.activeTime+1.4};
 openModal('<h2 id="modalTitle">Atrapa luciérnagas</h2><div class="game-stats"><span>⏱ <b id="miniTime">12</b> s</span><span>✦ <b id="miniHits">0</b></span></div><div class="game-area" id="gameArea"><button class="firefly" id="firefly" aria-label="Atrapar luciérnaga">✦</button></div><div class="modal-actions"><button class="secondary" data-modal="cancel">Salir</button></div>');
 placeFirefly();
 $("firefly").addEventListener("click",()=>{
  if(!mini||s.activeTime-mini.started>=12)return;
  mini.hits++;$("miniHits").textContent=mini.hits*2;
  if(mini.hits>=12){finishMinigame();return;}placeFirefly();
 });
}
function placeFirefly(){if(!mini)return;const f=$("firefly");if(!f)return;f.style.left=(14+Math.random()*72)+"%";f.style.top=(15+Math.random()*70)+"%";mini.nextAt=s.activeTime+1.35;}
function updateMinigame(){
 if(!mini)return;let left=12-(s.activeTime-mini.started);
 if(left<=0){finishMinigame();return;}$("miniTime").textContent=Math.ceil(left);
 if(s.activeTime>mini.nextAt)placeFirefly();
}
function finishMinigame(){
 if(!mini)return;const data=mini;mini=null;const r=G.completeMinigame(s,data.petId,data.hits);
 refresh();openModal('<h2 id="modalTitle">¡Fin del juego!</h2><p>Has atrapado '+data.hits+' luciérnagas.</p><div style="font-size:32px;font-weight:900;color:#b56f16">+'+(r.points||0)+' ✦</div><div class="modal-actions"><button class="primary" data-modal="cancel">Continuar</button></div>');
}
function wandering(dt){
 for(const p of s.pets){
  if(drag?.kind==="pet"&&drag.id===p.id)continue;let w=walks.get(p.id);
  if(!w||s.activeTime>w.until){
   const tx=G.clamp(p.x+(Math.random()-.5)*.25,.1,C.bounds[s.level]),ty=G.clamp(p.y+(Math.random()-.5)*.23,.40,.88);
   w={tx,ty,until:s.activeTime+3+Math.random()*5};walks.set(p.id,w);
  }
  const dx=w.tx-p.x,dy=w.ty-p.y,d=Math.hypot(dx,dy),speed=(p.needs.energy<12?.012:.035)*dt;
  if(d>speed&&d>.003){p.x+=dx/d*speed;p.y+=dy/d*speed;}
 }
 if(s.pets.length>1&&s.activeTime>=socialAt){
  socialAt=s.activeTime+8+Math.random()*9;
  const a=s.pets[Math.floor(Math.random()*s.pets.length)],near=s.pets.filter(p=>p!==a&&Math.hypot(p.x-a.x,p.y-a.y)<.2);
  if(near.length){const b=near[0];for(const p of [a,b])bubbles.set(p.id,{until:s.activeTime+1.6});}
  else {const b=s.pets.find(x=>x!==a);bubbles.set(a.id,{until:s.activeTime+1.2});walks.set(a.id,{tx:G.clamp(b.x-.09,.1,C.bounds[s.level]),ty:b.y,until:s.activeTime+5});}
 }
}
function onEvents(events){for(const ev of events){if(ev.type==="hatch"){bubbles.set(ev.pet.id,{until:s.activeTime+1.6});announce("¡Ha nacido "+ev.pet.name+", "+G.sp(ev.pet.species).label.toLowerCase()+"!");tab="care";setTab("care");}else if(ev.type==="growth"){bubbles.set(ev.pet.id,{until:s.activeTime+1.6});announce(ev.pet.name+" ha crecido: "+G.ageName(ev.pet));}}if(events.length)refresh();}
function frame(now){
 const dt=Math.min(.25,Math.max(0,(now-last)/1000));last=now;
 if(document.visibilityState==="visible"){
  const events=G.tick(s,dt);wandering(dt);onEvents(events);updateEntities();updateMinigame();
  if(s.activeTime-lastUI>=.5){lastUI=s.activeTime;updateDynamic();}
  saveClock+=dt;if(saveClock>=4){saveClock=0;save();}
 }
 requestAnimationFrame(frame);
}
function audioPlaying(){return (!ambience.paused&&!ambience.ended&&ambience.readyState>=2)||!!(audioNode&&audioContext?.state==="running");}
function updateSoundButton(){
 const playing=audioPlaying(),icon=$("soundIcon"),label=$("soundLabel");
 icon.textContent=playing?"🔊":!s.sound?"🔇":"🔈";
 label.textContent=playing?"Ambiente":!s.sound?"Silencio":audioStarting?"Cargando":"Activar";
 $("sound").classList.toggle("playing",playing);
 $("sound").setAttribute("aria-label",playing?"Silenciar sonido ambiental":!s.sound?"Activar sonido ambiental":"Iniciar sonido ambiental");
 $("sound").setAttribute("aria-pressed",String(playing));
}
function stopAmbient(){
 ++audioRun;audioStarting=false;ambience.pause();
 if(audioNode){try{audioNode.stop();}catch{}audioNode=null;}
 updateSoundButton();
}
async function fallbackAudio(run){
 const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return false;
 try{
  if(!audioContext)audioContext=new AudioCtx();
  await Promise.race([audioContext.resume(),new Promise((_,reject)=>setTimeout(()=>reject(Error("Audio bloqueado")),1500))]);
  if(!audioBuffer){
   const src=ambience.getAttribute("src");
   let buffer;
   if(src.startsWith("data:")){
    const b64=src.slice(src.indexOf(",")+1),bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));buffer=bytes.buffer;
   }else{
    const r=await fetch(src);if(!r.ok)throw Error("Audio no disponible");buffer=await r.arrayBuffer();
   }
   audioBuffer=await audioContext.decodeAudioData(buffer);
  }
  if(run!==audioRun||!s.sound||document.hidden)return false;
  audioNode=audioContext.createBufferSource();audioNode.buffer=audioBuffer;audioNode.loop=true;
  const gain=audioContext.createGain();gain.gain.value=.82;audioNode.connect(gain);gain.connect(audioContext.destination);audioNode.start();
  if(audioContext.state!=="running"){try{audioNode.stop();}catch{}audioNode=null;return false;}
  return true;
 }catch{return false;}
}
async function startAmbient(report=false){
 if(!s.sound||document.hidden||audioStarting||audioPlaying())return;
 const run=++audioRun;audioStarting=true;updateSoundButton();
 ambience.volume=.9;ambience.muted=false;ambience.loop=true;
 let ok=false;
 try{await ambience.play();ok=!ambience.paused;}catch{}
 if(run!==audioRun){if(!s.sound||document.hidden)ambience.pause();return;}
 if(!ok)ok=await fallbackAudio(run);
 if(run!==audioRun)return;
 audioStarting=false;updateSoundButton();
 if(!ok&&report)announce("No se pudo iniciar el ambiente. Vuelve a tocar Activar y comprueba el volumen multimedia.");
}
function soundToggle(){
 if(s.sound&&(audioPlaying()||audioStarting)){s.sound=false;stopAmbient();}
 else{s.sound=true;startAmbient(true);}
 updateSoundButton();save();
}
$("sound").addEventListener("click",soundToggle);
// Mobile browsers block autoplay until a real gesture. Start on the first ordinary game tap.
const unlockAudio=e=>{if(s.sound&&!audioPlaying()&&!audioStarting&&!e.target.closest?.("#sound"))startAmbient(false);};
document.addEventListener("pointerup",unlockAudio,true);
document.addEventListener("click",unlockAudio,true);
ambience.addEventListener("playing",updateSoundButton);
ambience.addEventListener("pause",updateSoundButton);
$("forage").addEventListener("click",()=>handle(G.forage(s),"Has recogido 1 fruta"));
document.querySelectorAll(".tab").forEach(x=>x.addEventListener("click",()=>setTab(x.dataset.tab)));
$("panel").addEventListener("click",e=>{const b=e.target.closest("[data-do]");if(b&&!b.disabled)perform(b.dataset.do,b);});
$("modalContent").addEventListener("click",e=>{const b=e.target.closest("[data-modal]");if(!b)return;if(b.dataset.modal==="cancel")closeModal();else if(b.dataset.modal==="confirm"){const result=modalAction?.();if(result!==false)closeModal();}});
$("modalContent").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.id==="newName"){e.preventDefault();const result=modalAction?.();if(result!==false)closeModal();}});
$("modal").addEventListener("click",e=>{if(e.target===$("modal")&&!mini)closeModal();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("modal").hidden)closeModal();});
$("reset").addEventListener("click",()=>confirmDialog("¿Nueva partida?","Se borrarán las mascotas, puntos, colección y compras guardadas en este dispositivo.","Borrar y empezar",()=>{const sound=s.sound;s=G.createState();s.sound=sound;walks.clear();bubbles.clear();drag=null;socialAt=6;lastUI=0;setTab("care");refresh();announce("Nueva partida");return true;},true));
document.addEventListener("visibilitychange",()=>{last=performance.now();if(document.hidden){save();stopAmbient();}else if(s.sound){startAmbient(false);}});
window.addEventListener("pagehide",()=>{save();stopAmbient();});
updateHud();renderDecorations();updateEntities();renderPanel();save();requestAnimationFrame(frame);
})();
