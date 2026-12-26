const test=require("node:test");
const assert=require("node:assert/strict");
const G=require("../game-core.js");
const rng=()=>.1;
function born(){const s=G.createState(rng);const ev=G.tick(s,8,rng);assert.equal(ev[0].type,"hatch");return [s,s.pets[0]];}
test("starter egg hatches only after active seconds, collection recorded",()=>{
 const s=G.createState(rng);assert.equal(s.eggs.length,1);assert.equal(s.pets.length,0);
 G.tick(s,7,rng);assert.equal(s.pets.length,0);
 const ev=G.tick(s,1,rng);assert.equal(s.pets.length,1);assert.equal(s.eggs.length,0);assert.equal(ev[0].type,"hatch");assert.equal(s.collection.rabbit,1);
});
test("care rewards actual need and performs food consumption; cooldown prevents farming",()=>{
 const [s,p]=born(),before=s.points;
 const r=G.care(s,p.id,"feed");assert.equal(r.ok,true);assert.equal(s.food,1);assert.equal(s.points,before+r.points);
 assert.equal(G.care(s,p.id,"feed").ok,false);
 assert.equal(s.points,before+r.points);
 G.tick(s,10,rng);assert.equal(G.care(s,p.id,"feed").ok,false); // deficit only six
 G.tick(s,6,rng);assert.equal(G.care(s,p.id,"feed").ok,true);assert.equal(s.food,0);
 assert.equal(G.care(s,p.id,"feed").ok,false);
});
test("saving and reloading does not apply offline elapsed time",()=>{
 const [s,p]=born();G.tick(s,10,rng);const copy=G.load(JSON.stringify(s),rng);
 assert.deepEqual(copy,s);assert.equal(copy.pets[0].age,p.age);assert.equal(copy.activeTime,s.activeTime);
});
test("capacity includes eggs; purchase does not allow overspending",()=>{
 const [s]=born();s.points=1000;
 assert.equal(G.buyEgg(s,"common",rng).ok,true);assert.equal(G.buyEgg(s,"rare",rng).ok,true);
 const old=s.points;assert.equal(G.buyEgg(s,"magic",rng).ok,false);assert.equal(s.points,old);
 assert.equal(G.expand(s).ok,true);assert.equal(G.capacity(s),6);assert.equal(G.buyEgg(s,"magic",rng).ok,true);
 s.points=0;assert.equal(G.buyEgg(s,"common",rng).ok,false);assert.equal(G.buyFood(s).ok,false);
});
test("foraging free food has active-time cooldown; no points",()=>{
 const s=G.createState(rng),stock=s.food,pts=s.points;assert.equal(G.forage(s).ok,true);assert.equal(s.food,stock+1);
 assert.equal(G.forage(s).ok,false);G.tick(s,22,rng);assert.equal(G.forage(s).ok,true);assert.equal(s.points,pts);
});
test("growth depends on both age and care",()=>{
 const [s,p]=born();G.tick(s,60,rng);assert.equal(G.stage(p),0);
 p.care=2;assert.equal(G.stage(p),1);G.tick(s,60,rng);assert.equal(G.stage(p),1);
 p.care=7;assert.equal(G.stage(p),2);
});
test("breed requires two well cared for adults of same species and free space",()=>{
 const [s,a]=born();assert.equal(G.breed(s,a.id,rng).ok,false);s.points=1000;
 G.buyEgg(s,"common",rng);G.tick(s,8,rng);const b=s.pets[1];
 for(const p of [a,b]){p.age=130;p.care=8;for(const k in p.needs)p.needs[k]=100;}
 assert.equal(G.breed(s,a.id,rng).ok,true);assert.equal(s.eggs[0].speciesId,"rabbit");
 assert.equal(G.breed(s,a.id,rng).ok,false);G.tick(s,15,rng);assert.equal(s.pets.length,3);assert.equal(s.pets[2].species,"rabbit");
});
test("trade replaces pet with an egg, sell grants price, release grants no points",()=>{
 const [s,p]=born();let old=s.points;assert.equal(G.removePet(s,p.id,"trade",rng).ok,true);assert.equal(s.pets.length,0);assert.equal(s.eggs.length,1);assert.equal(s.points,old);
 G.tick(s,8,rng);let q=s.pets[0];const price=G.salePrice(q);
 assert.equal(G.removePet(s,q.id,"sell",rng).ok,true);assert.equal(s.points,old+price);
 G.rescue(s,rng);G.tick(s,8,rng);q=s.pets[0];assert.equal(G.salePrice(q),0);old=s.points;
 assert.equal(G.removePet(s,q.id,"release",rng).ok,true);assert.equal(s.points,old);
});
test("drag positions clamped to available garden",()=>{
 const [s,p]=born();G.move(s,p.id,5,-4);assert.equal(p.x,G.CONFIG.bounds[0]);assert.equal(p.y,.4);
 G.move(s,p.id,-2,2);assert.equal(p.x,.1);assert.equal(p.y,.88);
});
test("minigame rewards player taps and blocks immediate repetition",()=>{
 const [s,p]=born();const old=s.points;assert.equal(G.completeMinigame(s,p.id,7).points,14);assert.equal(s.points,old+14);
 assert.equal(G.completeMinigame(s,p.id,7).ok,false);
});
test("invalid save starts cleanly; decorations cannot be purchased twice",()=>{
 const s=G.load("broken",rng);assert.equal(s.eggs.length,1);s.points=100;
 assert.equal(G.buyDecoration(s,"flowers").ok,true);const old=s.points;assert.equal(G.buyDecoration(s,"flowers").ok,false);assert.equal(s.points,old);
});
test("an admitted minigame still awards points if energy decays during play",()=>{
 const [s,p]=born();p.needs.energy=18;assert.equal(G.minigameReady(s,p.id).ok,true);G.tick(s,12,rng);assert.ok(p.needs.energy<18);assert.equal(G.completeMinigame(s,p.id,4).points,8);
});
test("needs warnings reflect only actual shown percentages, sorted lowest first",()=>{
 const [s,p]=born();
 p.needs={food:90,joy:45.4,hygiene:19.8,energy:45.6};
 assert.deepEqual(G.needsAttention(p).map(n=>[n.id,n.value,n.level]),[["hygiene",20,"critical"],["joy",45,"warning"]]);
 assert.equal(G.needLevel(45.6),"normal");
 assert.equal(G.needLevel(20.4),"critical");
 assert.equal(G.needLevel(20.6),"warning");
 p.needs={food:41,joy:80,hygiene:80,energy:80};
 assert.equal(G.needsAttention(p).length,1);
 G.care(s,p.id,"feed");
 assert.equal(G.needsAttention(p).length,0);
});
test("garden decorations can be purchased and moved, remaining inside currently open terrain",()=>{
 const s=G.createState(rng);s.points=150;
 assert.equal(G.buyDecoration(s,"rocks").ok,true);
 assert.equal(G.buyDecoration(s,"pond").ok,true);
 assert.equal(G.buyDecoration(s,"bed").ok,false);
 assert.equal(G.buyDecoration(s,"ball").ok,false);
 assert.equal(G.moveDecoration(s,"pond",.32,.62),true);
 assert.equal(s.decorations.find(d=>d.id==="pond").x,.32);
 assert.equal(G.moveDecoration(s,"pond",2,-1),true);
 const pond=s.decorations.find(d=>d.id==="pond");assert.ok(pond.x<G.CONFIG.bounds[0]);assert.equal(pond.y,.42);
 assert.equal(G.ownsDecoration(s,"rocks"),true);
});
test("two expansions progressively remove all blocking rocks",()=>{
 const s=G.createState(rng);s.points=1000;
 assert.equal(G.blockingRocks(s.level).length,6);
 assert.equal(G.expand(s).ok,true);assert.equal(G.blockingRocks(s.level).length,3);
 assert.equal(G.expand(s).ok,true);assert.equal(G.blockingRocks(s.level).length,0);
});
test("v1 saved games preserve progress and replace ball and bed without new charge",()=>{
 const [s,p]=born();s.version=1;s.decorations=["bed","ball","flowers","butterfly"];s.sound=false;s.points=77;
 const upgraded=G.load(JSON.stringify(s),rng);
 assert.equal(upgraded.version,2);assert.equal(upgraded.points,77);assert.equal(upgraded.pets[0].name,p.name);
 assert.deepEqual(upgraded.decorations.map(d=>d.id),["pond","rocks","flowers","butterfly"]);
 assert.ok(upgraded.decorations.every(d=>Number.isFinite(d.x)&&Number.isFinite(d.y)));
 assert.equal(upgraded.sound,true);
 assert.deepEqual(G.load(JSON.stringify(upgraded),rng),upgraded);
});
