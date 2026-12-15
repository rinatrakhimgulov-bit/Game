// ME2: CPU-only execution of the actual fighter.pose implementation.
// Canvas stub is ONLY for the decorative shadow texture; no renderer or physics.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Group} from 'three';
import {fighter} from '../src/actors.js';
globalThis.document={createElement(type){
 assert.equal(type,'canvas');
 return {width:64,height:64,getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})};
}};
const config=JSON.parse(await readFile('assets/catalog.json','utf8'));
const sockets=JSON.parse(await readFile('assets/equipment/sockets.json','utf8'));
const read=async p=>{const b=await readFile(p);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const round=x=>Math.round(x*1e6)/1e6;
const planar=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const footNames=['foot_r','foot_l'];
const report={version:1,scope:'Runtime skeleton joints, not sole or collision measurements',samplesPerCase:121,actors:{}};
for(const [id,spec] of Object.entries({...config.heroes,...config.enemies})){
 const enemy=!spec.wardrobe;
 const [{scene:model},{animations}]=await Promise.all([read(spec.model),read(spec.motion)]);
 const a=fighter(model,animations,enemy,spec);
 const blade=enemy?null:config.wardrobes[spec.wardrobe].weapon.arcBlade;
 a.dress({parts:enemy?spec.base:[...spec.base,'Boots'],style:blade?.style||'',length:blade?.length||0,travel:blade?.travel??spec.travel,socket:spec.socket?sockets[spec.socket]:undefined},blade?new Group():null);
 const point=name=>model.getObjectByName(name).getWorldPosition(new Vector3());
 const sample=(clock,event,t,contact,enabled,support=false)=>{
  a.pose(clock,true,event,t,contact,null,undefined,undefined,{enabled,amount:.65,support,supportAmount:1});
  a.root.updateMatrixWorld(true);
  const tip=new Vector3();
  return {root:model.getWorldPosition(new Vector3()),feet:footNames.map(point),hand:point('hand_r'),tip:a.edge(tip)?tip:null,breathing:a.breathingStats(),support:a.supportStats()};
 };
 const base=sample(.95,null,0,.5,false),enhanced=sample(.95,null,0,.5,true),repeat=sample(.95,null,0,.5,true),reset=sample(.95,null,0,.5,false);
 const diff=(x,y)=>Math.max(x.root.distanceTo(y.root),...x.feet.map((p,i)=>p.distanceTo(y.feet[i])),x.hand.distanceTo(y.hand),x.tip&&y.tip?x.tip.distanceTo(y.tip):0);
 assert(enhanced.breathing.supported&&enhanced.breathing.active,id+' torso not supported');
 assert(Math.max(...base.feet.map((p,i)=>p.distanceTo(enhanced.feet[i])))<1e-8,id+' breathing moved feet');
 assert(base.hand.distanceTo(enhanced.hand)>1e-5,id+' no upper-body motion');
 assert(diff(enhanced,repeat)<1e-8&&diff(base,reset)<1e-8,id+' ME1 accumulated or reset failed');
 const idle=[];
 for(let i=0;i<=120;i++)idle.push(sample(i*3.8/120,null,0,.5,true));
 const stance=footNames.map((name,i)=>({name,maxPlanarDriftM:round(Math.max(...idle.map(s=>planar(s.feet[i],idle[0].feet[i])))),verticalRangeM:round(Math.max(...idle.map(s=>s.feet[i].y))-Math.min(...idle.map(s=>s.feet[i].y)))}));
 const cases=[];
 for(const direction of ['up','mid','down'])for(const contact of [.35,.5,.65]){
  const event={actor:enemy?'enemy':'hero',kind:'attack',direction,hit:true,hp:{hero:100,enemy:100}};
  const rows=[],fixed=[];
  for(let i=0;i<=120;i++){
   const t=i/120,x=sample(.95,event,t,contact,false),y=sample(.95,event,t,contact,true);
   assert(diff(x,y)<1e-8&&!y.breathing.active,id+' ME1 changed attack');
   assert([x.root,...x.feet,x.hand].every(p=>p.toArray().every(Number.isFinite)));
   const z=sample(.95,event,t,contact,true,true);
   assert(z.root.distanceTo(x.root)<1e-8 && z.hand.distanceTo(x.hand)<1e-8,id+' root or hand changed');
   assert(!z.tip||z.tip.distanceTo(x.tip)<1e-8,id+' tip changed');
   assert(z.feet.every((p,j)=>planar(p,x.feet[j])<.0002),id+' planar ankle movement');
   assert(z.feet.every((p,j)=>p.y>=x.feet[j].y-.0002),id+' ankle lowered');
   if(i===0||i===120)assert(diff(x,z)<1e-8,id+' endpoint changed');
   rows.push(x);fixed.push(z);
  }
  const impact=sample(.95,event,contact,contact,true);
  assert(diff(impact,sample(.95,event,contact,contact,true,true))<1e-8,id+' contact changed');
  const feet=footNames.map((name,i)=>{
   const minY=Math.min(...rows.map(s=>s.feet[i].y));
   let lowBandPlanarTravel=0,allPlanarTravel=0;
   for(let k=1;k<rows.length;k++){
    const p=rows[k-1].feet[i],q=rows[k].feet[i],d=planar(p,q);
    allPlanarTravel+=d;
    if(p.y<=minY+.015&&q.y<=minY+.015)lowBandPlanarTravel+=d;
   }
   return {name,correctedMinYRelativeToGuardM:round(Math.min(...fixed.map(s=>s.feet[i].y))-base.feet[i].y),maxRaisedM:round(Math.max(...fixed.map((s,k)=>s.feet[i].y-rows[k].feet[i].y))),minYRelativeToGuardM:round(minY-base.feet[i].y),maxYRelativeToGuardM:round(Math.max(...rows.map(s=>s.feet[i].y))-base.feet[i].y),planarTravelM:round(allPlanarTravel),lowHeightProxyTravelM:round(lowBandPlanarTravel),impactRelativeToGuardM:round(impact.feet[i].y-base.feet[i].y)};
  });
  const rootMax=Math.max(...rows.map(s=>planar(s.root,rows[0].root)));
  assert(rows[0].root.distanceTo(rows.at(-1).root)<1e-8,id+' root does not return');
  cases.push({direction,contact,rootMaxDisplacementM:round(rootMax),feet});
 }
 assert(cases.some(c=>c.feet.some(f=>f.maxRaisedM>.005)),id+' no useful correction');
 report.actors[id]={stance,breathing:enhanced.breathing,handOffsetM:round(base.hand.distanceTo(enhanced.hand)),cases};
 console.log(id,JSON.stringify(report.actors[id]));
 a.release();
}
await mkdir('../review/me2-correction',{recursive:true});await writeFile('../review/me2-correction/report.json',JSON.stringify(report,null,2));
console.log('ME2 bounded vertical correction, unchanged hand, horizontal target and contact passed for',Object.keys(report.actors).length,'actors.');
