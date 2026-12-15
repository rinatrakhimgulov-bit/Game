// ME2.3 offline experiment: bounded planar ankle anchors on actual blended poses.
// Fixed low-height intervals are proxies for potential support, not sole contacts.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Quaternion,Group} from 'three';
import {fighter} from '../src/actors.js';
globalThis.document={createElement(type){
 assert.equal(type,'canvas');
 return {width:64,height:64,getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})};
}};
const config=JSON.parse(await readFile('assets/catalog.json','utf8'));
const sockets=JSON.parse(await readFile('assets/equipment/sockets.json','utf8'));
const read=async p=>{const b=await readFile(p);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const pos=b=>b.getWorldPosition(new Vector3());
const planar=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const deg=q=>q*180/Math.PI;
const candidates=[];
for(const cap of [.025,.04,.06])for(const strength of [.5,.75,1])for(const ramp of [4,8,12])candidates.push({cap,strength,ramp});
function aim(b,from,to){
 const d=new Quaternion().setFromUnitVectors(from.clone().normalize(),to.clone().normalize());
 const q=b.getWorldQuaternion(new Quaternion()),p=b.parent.getWorldQuaternion(new Quaternion());
 b.quaternion.copy(p.invert().multiply(d).multiply(q)).normalize();b.updateWorldMatrix(true,true);
}
function solve(l,target){
 const h=pos(l.hip),k=pos(l.knee),f=pos(l.foot),a=h.distanceTo(k),b=k.distanceTo(f);
 const d=target.clone().sub(h),n=d.length();
 if(n<Math.abs(a-b)+.0001||n>a+b-.0001)return false;
 d.normalize();const pole=k.clone().sub(h);pole.addScaledVector(d,-pole.dot(d));
 if(pole.lengthSq()<1e-8)return false;pole.normalize();
 const x=(a*a-b*b+n*n)/(2*n),y=Math.sqrt(Math.max(0,a*a-x*x));
 const k2=h.clone().addScaledVector(d,x).addScaledVector(pole,y);
 const q=l.foot.getWorldQuaternion(new Quaternion());
 aim(l.hip,k.clone().sub(h),k2.clone().sub(h));
 const nk=pos(l.knee),nf=pos(l.foot);
 aim(l.knee,nf.clone().sub(nk),target.clone().sub(nk));
 l.foot.quaternion.copy(l.foot.parent.getWorldQuaternion(new Quaternion()).invert().multiply(q)).normalize();
 l.foot.updateWorldMatrix(true,true);
 return true;
}
const all=[];
for(const [id,spec] of Object.entries({...config.heroes,...config.enemies})){
 const enemy=!spec.wardrobe;
 const [{scene:model},{animations}]=await Promise.all([read(spec.model),read(spec.motion)]);
 const a=fighter(model,animations,enemy,spec);
 const blade=enemy?null:config.wardrobes[spec.wardrobe].weapon.arcBlade;
 a.dress({parts:enemy?spec.base:[...spec.base,'Boots'],style:blade?.style||'',length:blade?.length||0,travel:blade?.travel??spec.travel,socket:spec.socket?sockets[spec.socket]:undefined},blade?new Group():null);
 const legs=['r','l'].map(side=>({hip:model.getObjectByName('thigh_'+side),knee:model.getObjectByName('calf_'+side),foot:model.getObjectByName('foot_'+side)}));
 assert(legs.every(l=>l.hip&&l.knee&&l.foot),id+' leg map');
 const joints=legs.flatMap(l=>[l.hip,l.knee,l.foot]);
 const hand=model.getObjectByName('hand_r');
 for(const direction of ['up','mid','down'])for(const contact of [.35,.5,.65]){
  const event={actor:enemy?'enemy':'hero',kind:'attack',direction,hit:true,hp:{hero:100,enemy:100}};
  const times=[...new Set([...Array.from({length:121},(_,i)=>i/120),contact])].sort((a,b)=>a-b);
  const rows=times.map(t=>{
   a.pose(.95,true,event,t,contact,null,undefined,undefined,{enabled:true,amount:.65,support:true,supportAmount:1});
   a.root.updateMatrixWorld(true);
   const tip=new Vector3();
   return {t,feet:legs.map(l=>pos(l.foot)),q:joints.map(b=>b.quaternion.clone()),hand:pos(hand),root:pos(model),tip:a.edge(tip)?tip:null};
  });
  const min=[0,1].map(j=>Math.min(...rows.map(r=>r.feet[j].y)));
  const mask=rows.map(r=>r.feet.map((p,j)=>p.y<=min[j]+.015));
  // Separate intervals at exact impact: neither contact nor endpoints can move.
  const intervals=[[],[]];
  for(let j=0;j<2;j++){
   let start=-1;
   for(let i=0;i<=rows.length;i++){
    const valid=i<rows.length&&mask[i][j]&&Math.abs(rows[i].t-contact)>1e-10&&i>0&&i<rows.length-1;
    if(valid&&start<0)start=i;
    if(!valid&&start>=0){if(i-start>=5)intervals[j].push({start,end:i-1,anchor:rows[start].feet[j]});start=-1;}
   }
  }
  const score=points=>{let s=0;for(let i=1;i<points.length;i++)for(let j=0;j<2;j++)if(mask[i-1][j]&&mask[i][j])s+=planar(points[i-1][j],points[i][j]);return s;};
  const baseline=score(rows.map(r=>r.feet)),results=[];
  for(const p of candidates){
   let maxAngle=0,maxMove=0,maxVertical=0,maxUpper=0,maxEnd=0,maxStep=0,skips=0;
   const points=[];
   for(let i=0;i<rows.length;i++){
    const row=rows[i];
    a.pose(.95,true,event,row.t,contact,null,undefined,undefined,{enabled:true,amount:.65,support:true,supportAmount:1});
    a.root.updateMatrixWorld(true);
    for(let j=0;j<2;j++){
     const span=intervals[j].find(s=>i>=s.start&&i<=s.end);if(!span)continue;
     const w=p.strength*smooth(Math.min(i-span.start,span.end-i)/p.ramp);
     const f=pos(legs[j].foot),delta=span.anchor.clone().sub(f);delta.y=0;
     if(delta.length()>p.cap)delta.setLength(p.cap);
     if(w>0&&!solve(legs[j],f.clone().addScaledVector(delta,w)))skips++;
    }
    const now=legs.map(l=>pos(l.foot));points.push(now);
    maxAngle=Math.max(maxAngle,...joints.map((b,k)=>deg(b.quaternion.angleTo(row.q[k]))));
    maxMove=Math.max(maxMove,...now.map((x,j)=>planar(x,row.feet[j])));
    maxVertical=Math.max(maxVertical,...now.map((x,j)=>Math.abs(x.y-row.feet[j].y)));
    const tip=new Vector3();
    maxUpper=Math.max(maxUpper,pos(hand).distanceTo(row.hand),pos(model).distanceTo(row.root),row.tip&&a.edge(tip)?tip.distanceTo(row.tip):0);
    if(i===0||i===rows.length-1||Math.abs(row.t-contact)<1e-10)maxEnd=Math.max(maxEnd,...now.map((x,j)=>x.distanceTo(row.feet[j])));
    // Restore immediately: ME2.1 owns its own correction stack, not this offline one.
    joints.forEach((b,k)=>b.quaternion.copy(row.q[k]));model.updateMatrixWorld(true);
   }
   for(let i=1;i<points.length;i++)for(let j=0;j<2;j++)maxStep=Math.max(maxStep,Math.abs(planar(points[i][j],points[i-1][j])-planar(rows[i].feet[j],rows[i-1].feet[j])));
   results.push({travel:score(points),maxAngle,maxMove,maxVertical,maxUpper,maxEnd,maxStep,skips});
  }
  all.push({id,direction,contact,baseline,results});
 }
 a.release();
}
const aggregate=candidates.map((p,i)=>{
 const values=all.map(c=>c.results[i]),eligible=values.every(v=>v.maxAngle<=15&&v.maxMove<=p.cap+.0002&&v.maxVertical<.0002&&v.maxUpper<1e-8&&v.maxEnd<1e-8&&v.maxStep<=.02);
 const reduce=cases=>100*(1-cases.reduce((s,c)=>s+c.results[i].travel,0)/cases.reduce((s,c)=>s+c.baseline,0));
 return {p,i,eligible,trainReduction:reduce(all.filter(c=>c.contact===.5)),validationReduction:reduce(all.filter(c=>c.contact!==.5)),worstCaseReduction:Math.min(...all.map(c=>100*(1-c.results[i].travel/c.baseline))),maxAngle:Math.max(...values.map(v=>v.maxAngle)),maxMove:Math.max(...values.map(v=>v.maxMove)),maxStep:Math.max(...values.map(v=>v.maxStep)),skips:values.reduce((s,v)=>s+v.skips,0)};
});
const best=aggregate.filter(x=>x.eligible).sort((a,b)=>b.trainReduction-a.trainReduction)[0]??null;
const accepted=!!best&&best.trainReduction>=5&&best.validationReduction>=5&&best.worstCaseReduction>=-2;
const report={schema:1,scope:'Offline IK on actual pose; low-height proxy not measured sole contact. No runtime changes.',candidateCount:candidates.length,caseCount:all.length,eligibleCount:aggregate.filter(x=>x.eligible).length,accepted,best,thresholds:{minReductionPct:5,maxRegressionPct:2,maxJointRotationDeg:15,maxFrameStepDeltaM:.02,maxVerticalErrorM:.0002},ranking:aggregate,cases:best?all.map(({results,...c})=>({...c,selected:results[best.i]})):[]};
await mkdir('../review/me2-anchor',{recursive:true});await writeFile('../review/me2-anchor/report.json',JSON.stringify(report,null,2));
console.log('ME2_ANCHOR_RESULT',JSON.stringify(Object.fromEntries(Object.entries(report).filter(([k])=>!['cases','ranking'].includes(k)))));
