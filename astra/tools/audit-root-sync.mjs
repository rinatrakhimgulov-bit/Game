// ME2.2 research: compare root motion schedules with frozen authored skeleton poses.
// This does not modify runtime or production animation.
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
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const warp=(u,k)=>u+k*u*(1-u);
const root=(t,c,p)=>t<c?smooth(warp(clamp((t/c-p.onset)/(1-p.onset)),p.approach)):1-smooth(warp(clamp((t-c)/(1-c)),p.recovery));
const original={onset:.42,approach:0,recovery:0};
const candidates=[];
for(const onset of [.30,.36,.42,.48,.54])for(const approach of [-.3,-.15,0,.15,.3])for(const recovery of [-.3,-.15,0,.15,.3])candidates.push({onset,approach,recovery});
const cases=[];
for(const [id,spec] of Object.entries({...config.heroes,...config.enemies})){
 const enemy=!spec.wardrobe, sign=enemy?-1:1;
 const [{scene:model},{animations}]=await Promise.all([read(spec.model),read(spec.motion)]);
 const a=fighter(model,animations,enemy,spec);
 const blade=enemy?null:config.wardrobes[spec.wardrobe].weapon.arcBlade;
 a.dress({parts:enemy?spec.base:[...spec.base,'Boots'],style:blade?.style||'',length:blade?.length||0,travel:blade?.travel??spec.travel,socket:spec.socket?sockets[spec.socket]:undefined},blade?new Group():null);
 const travel=blade?.travel??spec.travel??.53,D=new Vector3(sign*(travel+.24),0,-.13);
 const feet=['foot_r','foot_l'].map(n=>model.getObjectByName(n));
 for(const direction of ['up','mid','down'])for(const contact of [.35,.5,.65]){
  const event={actor:enemy?'enemy':'hero',kind:'attack',direction,hit:true,hp:{hero:100,enemy:100}};
  const times=[...new Set([...Array.from({length:121},(_,i)=>i/120),contact])].sort((a,b)=>a-b);
  const rows=times.map(t=>{
   a.pose(.95,true,event,t,contact,null,undefined,undefined,{enabled:true,amount:.65,support:true,supportAmount:1});
   a.root.updateMatrixWorld(true);
   const p=model.getWorldPosition(new Vector3());
   return {t,p,feet:feet.map(f=>f.getWorldPosition(new Vector3()))};
  });
  const start=rows[0].p;
  for(const row of rows)assert(row.p.distanceTo(start.clone().addScaledVector(D,root(row.t,contact,original)))<1e-8,id+' root reconstruction mismatch');
  const min=[0,1].map(j=>Math.min(...rows.map(r=>r.feet[j].y)));
  const mask=rows.slice(1).map((r,i)=>[0,1].map(j=>r.feet[j].y<=min[j]+.015&&rows[i].feet[j].y<=min[j]+.015));
  cases.push({id,direction,contact,rows,D,mask});
 }
 a.release();
}
function measure(c,p){
 let travel=0,all=0,maxDeviation=0,peakSpeed=0,peakAcceleration=0,prevSpeed=null;
 let previous=null;
 for(let i=0;i<c.rows.length;i++){
  const row=c.rows[i],value=root(row.t,c.contact,p),baseline=root(row.t,c.contact,original),delta=c.D.clone().multiplyScalar(value-baseline);
  const f=row.feet.map(x=>x.clone().add(delta));
  maxDeviation=Math.max(maxDeviation,delta.length());
  if(previous){
   const dt=row.t-previous.t,v=(value-previous.value)/dt*c.D.length();
   peakSpeed=Math.max(peakSpeed,Math.abs(v));
   if(prevSpeed!==null)peakAcceleration=Math.max(peakAcceleration,Math.abs(v-prevSpeed)/dt);
   prevSpeed=v;
   for(let j=0;j<2;j++){const d=Math.hypot(f[j].x-previous.f[j].x,f[j].z-previous.f[j].z);all+=d;if(c.mask[i-1][j])travel+=d;}
  }
  previous={t:row.t,value,f};
 }
 for(const t of [0,c.contact,1])assert(Math.abs(root(t,c.contact,p)-root(t,c.contact,original))<1e-10);
 return {travel,all,maxDeviation,peakSpeed,peakAcceleration};
}
const base=cases.map(c=>measure(c,original));
function evaluate(p){
 const m=cases.map(c=>measure(c,p));
 const eligible=m.every((x,i)=>x.maxDeviation<=.08&&x.peakSpeed<=base[i].peakSpeed*1.35&&x.peakAcceleration<=base[i].peakAcceleration*1.5);
 const train=cases.map((c,i)=>c.contact===.5?i:-1).filter(i=>i>=0),valid=cases.map((c,i)=>c.contact!==.5?i:-1).filter(i=>i>=0);
 const total=(xs,ids)=>ids.reduce((sum,i)=>sum+xs[i].travel,0);
 const reduction=ids=>100*(1-total(m,ids)/total(base,ids));
 return {p,eligible,trainReduction:reduction(train),validationReduction:reduction(valid),worstCaseReduction:Math.min(...m.map((x,i)=>100*(1-x.travel/base[i].travel))),maxDeviation:Math.max(...m.map(x=>x.maxDeviation)),m};
}
const results=candidates.map(evaluate);
const best=results.filter(r=>r.eligible).sort((a,b)=>b.trainReduction-a.trainReduction)[0];
assert(best,'baseline must be eligible');
const pass=best.trainReduction>=5&&best.validationReduction>=5&&best.worstCaseReduction>=-2;
const report={schema:1,scope:'Counterfactual root translation only; fixed baseline low-height mask, no sole contact or visual validation',candidateCount:candidates.length,eligibleCount:results.filter(x=>x.eligible).length,selection:'train contact .5 only, validate contacts .35/.65; same models and clips, not independent generalization',constraints:{maxDeviationM:.08,maxSpeedRatio:1.35,maxAccelerationRatio:1.5,minTrainReductionPct:5,minValidationReductionPct:5,maxCaseRegressionPct:2},selected:best.p,trainReductionPct:best.trainReduction,validationReductionPct:best.validationReduction,worstCaseReductionPct:best.worstCaseReduction,maxDeviationM:best.maxDeviation,accepted:pass,cases:cases.map((c,i)=>({actor:c.id,direction:c.direction,contact:c.contact,baseline:base[i],candidate:best.m[i]})),ranking:results.filter(x=>x.eligible).sort((a,b)=>b.trainReduction-a.trainReduction).slice(0,10).map(({m,...x})=>x)};
await mkdir('../review/me2-sync',{recursive:true});await writeFile('../review/me2-sync/report.json',JSON.stringify(report,null,2));
console.log('ME2_SYNC_RESULT',JSON.stringify(Object.fromEntries(Object.entries(report).filter(([k])=>!['cases','ranking'].includes(k)))));
