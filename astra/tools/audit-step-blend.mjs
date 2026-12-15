// ME2.4: evaluate authored lower-body step motion, not further ankle locks.
// Actual runtime attack pose + independent authored step clip sampler.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AnimationMixer,LoopOnce,Vector3,Quaternion,Group} from 'three';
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
const pos=b=>b.getWorldPosition(new Vector3());
const planar=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const deg=x=>x*180/Math.PI;
const candidates=[];
for(const clip of ['Advance','Walk'])for(const schedule of ['split','whole'])for(const offset of [0,.25,.5,.75])for(const amount of [.25,.5,.75])candidates.push({clip,schedule,offset,amount});
const all=[],sourceClips=[];
for(const [id,spec] of Object.entries({...config.heroes,...config.enemies})){
 const enemy=!spec.wardrobe;
 const [{scene:model},{scene:stepModel},{animations}]=await Promise.all([read(spec.model),read(spec.model),read(spec.motion)]);
 const a=fighter(model,animations,enemy,spec);
 const blade=enemy?null:config.wardrobes[spec.wardrobe].weapon.arcBlade;
 a.dress({parts:enemy?spec.base:[...spec.base,'Boots'],style:blade?.style||'',length:blade?.length||0,travel:blade?.travel??spec.travel,socket:spec.socket?sockets[spec.socket]:undefined},blade?new Group():null);
 const names=['thigh_r','calf_r','foot_r','thigh_l','calf_l','foot_l'];
 const bones=names.map(n=>model.getObjectByName(n)),stepBones=names.map(n=>stepModel.getObjectByName(n));
 assert([...bones,...stepBones].every(Boolean),id+' lower-body mapping');
 const feet=[bones[2],bones[5]],stepFeet=[stepBones[2],stepBones[5]],hand=model.getObjectByName('hand_r');
 const mixer=new AnimationMixer(stepModel),cache={};
 for(const kind of ['Advance','Walk']){
  const name=kind+(blade?.style||''),clip=animations.find(x=>x.name===(spec.clips?.[name]||name));assert(clip,id+' '+name);
  const action=mixer.clipAction(clip).setLoop(LoopOnce,1).play();action.paused=true;action.clampWhenFinished=true;
  const samples=[];
  for(let i=0;i<=480;i++){
   action.time=clip.duration*i/480;mixer.update(0);stepModel.updateMatrixWorld(true);
   samples.push({q:stepBones.map(b=>b.quaternion.clone()),feet:stepFeet.map(pos)});
  }
  cache[kind]={samples,loop:Math.max(...samples[0].q.map((q,j)=>deg(q.angleTo(samples[480].q[j]))))<1};
  sourceClips.push({actor:id,clip:name,duration:clip.duration,footHeightRangeM:[0,1].map(j=>Math.max(...samples.map(s=>s.feet[j].y))-Math.min(...samples.map(s=>s.feet[j].y))),footForwardRangeM:[0,1].map(j=>Math.max(...samples.map(s=>s.feet[j].z))-Math.min(...samples.map(s=>s.feet[j].z))),endpointAngleDeg:Math.max(...samples[0].q.map((q,j)=>deg(q.angleTo(samples[480].q[j]))))});
  action.stop();mixer.update(0);
 }
 function step(p,t,c){
  const u=p.schedule==='whole'?t:t<c?t/c:1-(t-c)/(1-c);
  const track=cache[p.clip],x=(track.loop?((u+p.offset)%1+1)%1:clamp(u+p.offset-.375))*480;
  const i=Math.floor(x),f=x-i,k=track.samples;
  return k[i].q.map((q,j)=>q.clone().slerp(k[Math.min(480,i+1)].q[j],f));
 }
 for(const direction of ['up','mid','down'])for(const contact of [.35,.5,.65]){
  const event={actor:enemy?'enemy':'hero',kind:'attack',direction,hit:true,hp:{hero:100,enemy:100}};
  const times=[...new Set([...Array.from({length:121},(_,i)=>i/120),contact])].sort((a,b)=>a-b);
  function pose(t){a.pose(.95,true,event,t,contact,null,undefined,undefined,{enabled:true,amount:.65,support:true,supportAmount:1});a.root.updateMatrixWorld(true);}
  const rows=times.map(t=>{pose(t);const tip=new Vector3();return {t,feet:feet.map(pos),q:bones.map(b=>b.quaternion.clone()),hand:pos(hand),root:pos(model),tip:a.edge(tip)?tip:null};});
  const min=[0,1].map(j=>Math.min(...rows.map(r=>r.feet[j].y)));
  const mask=rows.map(r=>r.feet.map((p,j)=>p.y<=min[j]+.015));
  function score(points){
   let lowTravel=0,allTravel=0,lowFrames=0;
   for(let i=1;i<points.length;i++)for(let j=0;j<2;j++){
    const d=planar(points[i-1][j],points[i][j]);allTravel+=d;
    if(mask[i-1][j]&&mask[i][j])lowTravel+=d;
    if(points[i][j].y<=min[j]+.015&&points[i-1][j].y<=min[j]+.015)lowFrames++;
   }
   return {lowTravel,allTravel,lowFrames};
  }
  const base=score(rows.map(r=>r.feet)),results=[];
  for(const p of candidates){
   let maxAngle=0,maxMove=0,maxLower=0,maxRaise=0,maxUpper=0,maxEnd=0,maxStep=0;
   const points=[];
   for(let i=0;i<rows.length;i++){
    const row=rows[i];pose(row.t);
    const envelope=smooth(row.t/.1)*smooth((1-row.t)/.1)*smooth(Math.abs(row.t-contact)/.1);
    // Pure lower-body blending, no changes to pelvis, root or upper body.
    if(envelope>0){const target=step(p,row.t,contact);bones.forEach((b,j)=>b.quaternion.slerp(target[j],p.amount*envelope).normalize());model.updateMatrixWorld(true);}
    const now=feet.map(pos);points.push(now);
    maxAngle=Math.max(maxAngle,...bones.map((b,j)=>deg(b.quaternion.angleTo(row.q[j]))));
    maxMove=Math.max(maxMove,...now.map((x,j)=>planar(x,row.feet[j])));
    maxLower=Math.max(maxLower,...now.map((x,j)=>row.feet[j].y-x.y));
    maxRaise=Math.max(maxRaise,...now.map((x,j)=>x.y-row.feet[j].y));
    const tip=new Vector3();maxUpper=Math.max(maxUpper,pos(hand).distanceTo(row.hand),pos(model).distanceTo(row.root),row.tip&&a.edge(tip)?tip.distanceTo(row.tip):0);
    if(i===0||i===rows.length-1||Math.abs(row.t-contact)<1e-10)maxEnd=Math.max(maxEnd,...now.map((x,j)=>x.distanceTo(row.feet[j])));
    // Restore only the external experimental layer before fighter restores ME2.1.
    bones.forEach((b,j)=>b.quaternion.copy(row.q[j]));model.updateMatrixWorld(true);
   }
   for(let i=1;i<points.length;i++)for(let j=0;j<2;j++)maxStep=Math.max(maxStep,Math.abs(planar(points[i][j],points[i-1][j])-planar(rows[i].feet[j],rows[i-1].feet[j])));
   results.push({...score(points),maxAngle,maxMove,maxLower,maxRaise,maxUpper,maxEnd,maxStep});
  }
  all.push({id,direction,contact,base,results});
 }
 mixer.stopAllAction();mixer.uncacheRoot(stepModel);a.release();
}
const aggregate=candidates.map((p,i)=>{
 const values=all.map(c=>c.results[i]);
 // Do not reward foot lift alone: fixed mask, and retain at least 85% of low-height intervals.
 const eligible=values.every((v,k)=>v.maxAngle<=30&&v.maxMove<=.18&&v.maxLower<=.015&&v.maxRaise<=.09&&v.maxUpper<1e-8&&v.maxEnd<1e-8&&v.maxStep<=.025&&v.lowFrames>=all[k].base.lowFrames*.85);
 const reduce=cases=>100*(1-cases.reduce((s,c)=>s+c.results[i].lowTravel,0)/cases.reduce((s,c)=>s+c.base.lowTravel,0));
 return {p,i,eligible,trainReduction:reduce(all.filter(c=>c.contact===.5)),validationReduction:reduce(all.filter(c=>c.contact!==.5)),worstCaseReduction:Math.min(...all.map(c=>100*(1-c.results[i].lowTravel/c.base.lowTravel))),maxAngle:Math.max(...values.map(v=>v.maxAngle)),maxMove:Math.max(...values.map(v=>v.maxMove)),maxLower:Math.max(...values.map(v=>v.maxLower)),maxRaise:Math.max(...values.map(v=>v.maxRaise)),maxStep:Math.max(...values.map(v=>v.maxStep)),minLowRetention:Math.min(...values.map((v,k)=>v.lowFrames/all[k].base.lowFrames))};
});
const best=aggregate.filter(x=>x.eligible).sort((a,b)=>b.trainReduction-a.trainReduction)[0]??null;
const accepted=!!best&&best.trainReduction>=5&&best.validationReduction>=5&&best.worstCaseReduction>=-2;
const report={schema:1,scope:'Offline lower-body authored clip blend; fixed low-height proxy, not sole collision or visual approval',candidateCount:candidates.length,caseCount:all.length,eligibleCount:aggregate.filter(x=>x.eligible).length,accepted,best,sourceClips,ranking:aggregate,cases:best?all.map(({results,...c})=>({...c,selected:results[best.i]})):[]};
await mkdir('../review/me2-step',{recursive:true});await writeFile('../review/me2-step/report.json',JSON.stringify(report,null,2));
console.log('ME2_STEP_RESULT',JSON.stringify(Object.fromEntries(Object.entries(report).filter(([k])=>!['cases','ranking'].includes(k)))));
