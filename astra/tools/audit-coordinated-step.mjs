// ME2.5 offline evaluation of explicit stance/swing trajectories.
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
import {stepTarget,stepWindow} from '../src/step-path.js';
const candidates=[];
for(const rightFirst of [true,false])for(const overlap of [-.05,0])for(const lift of [.045,.075])for(const rootMix of [.5,1])for(const crouch of [0,.025,.05])candidates.push({rightFirst,overlap,lift,rootMix,crouch});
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
 const joints=legs.flatMap(l=>[l.hip,l.knee,l.foot]),hand=model.getObjectByName('hand_r');
 for(const direction of ['up','mid','down'])for(const contact of [.35,.5,.65]){
  const event={actor:enemy?'enemy':'hero',kind:'attack',direction,hit:true,hp:{hero:100,enemy:100}};
  const times=[...new Set([...Array.from({length:121},(_,i)=>i/120),contact])].sort((a,b)=>a-b);
  function pose(t){a.pose(.95,true,event,t,contact,null,undefined,undefined,{enabled:true,amount:.65,support:true,supportAmount:1});a.root.updateMatrixWorld(true);}
  const rows=times.map(t=>{pose(t);const tip=new Vector3();return {t,feet:legs.map(l=>pos(l.foot)),q:joints.map(b=>b.quaternion.clone()),hand:pos(hand),root:pos(model),tip:a.edge(tip)?tip:null};});
  const impact=rows.find(r=>r.t===contact);assert(impact);
  const anchors=[0,1].map(j=>[rows[0],impact,rows.at(-1)].map(r=>r.feet[j].toArray()));
  const min=[0,1].map(j=>Math.min(...rows.map(r=>r.feet[j].y)));
  const mask=rows.map(r=>r.feet.map((p,j)=>p.y<=min[j]+.015));
  function score(points,planned){
   let lowTravel=0,allTravel=0,plantedTravel=0,baselinePlantedTravel=0,plantedCount=0,unsupported=0;
   for(let i=1;i<points.length;i++){
    if(!planned[i][0]&&!planned[i][1])unsupported++;
    for(let j=0;j<2;j++){
     const d=planar(points[i-1][j],points[i][j]);allTravel+=d;
     if(mask[i-1][j]&&mask[i][j])lowTravel+=d;
     if(planned[i-1][j]&&planned[i][j]){plantedCount++;plantedTravel+=d;baselinePlantedTravel+=planar(rows[i-1].feet[j],rows[i].feet[j]);}
    }
   }
   return {lowTravel,allTravel,plantedTravel,baselinePlantedTravel,plantedCount,unsupported};
  }
  const base=score(rows.map(r=>r.feet),rows.map(()=>[false,false])),results=[];
  for(const p of candidates){
   let maxAngle=0,maxMove=0,maxLower=0,maxRaise=0,maxUpper=0,maxEnd=0,maxStep=0,maxTargetError=0,skips=0,maxRoot=0,maxContactError=0,maxRootSpeed=0,baseRootSpeed=0;
   const points=[],planned=[],roots=[];
   for(let i=0;i<rows.length;i++){
    const row=rows[i];pose(row.t);
    const boundary=i===0||i===rows.length-1||row.t===contact;
    const plans=legs.map((l,j)=>stepTarget(row.t,contact,j,anchors[j],p));
    planned.push(plans.map(x=>x.planted));
    // Move the body in concert with mean swing progress, retaining the original impact and start/end root positions.
    const out=row.t<=contact,u=out?row.t/contact:(row.t-contact)/(1-contact);
    const from=out?rows[0].root:impact.root,to=out?impact.root:rows.at(-1).root;
    const mean=(stepWindow(row.t,contact,0,p).progress+stepWindow(row.t,contact,1,p).progress)/2;
    const desired=from.clone().lerp(to,mean);desired.y=row.root.y-p.crouch*Math.sin(Math.PI*u)**2;
    const rootTarget=row.root.clone().lerp(desired,p.rootMix);
    if(!boundary){model.position.add(rootTarget.clone().sub(pos(model)));model.updateMatrixWorld(true);}
    roots.push(pos(model));maxRoot=Math.max(maxRoot,roots.at(-1).distanceTo(row.root));
    for(let j=0;j<2;j++){
     const f=pos(legs[j].foot),target=new Vector3(...plans[j].position);
     if(!boundary&&target.distanceTo(f)>1e-8&&!solve(legs[j],target))skips++;
     maxTargetError=Math.max(maxTargetError,pos(legs[j].foot).distanceTo(target));
    }
    const now=legs.map(l=>pos(l.foot));points.push(now);
    maxAngle=Math.max(maxAngle,...joints.map((b,k)=>deg(b.quaternion.angleTo(row.q[k]))));
    maxMove=Math.max(maxMove,...now.map((x,j)=>planar(x,row.feet[j])));
    maxLower=Math.max(maxLower,...now.map((x,j)=>row.feet[j].y-x.y));
    maxRaise=Math.max(maxRaise,...now.map((x,j)=>x.y-row.feet[j].y));
    const tip=new Vector3();
    maxUpper=Math.max(maxUpper,pos(hand).distanceTo(row.hand),pos(model).distanceTo(row.root),row.tip&&a.edge(tip)?tip.distanceTo(row.tip):0);
    if(boundary){maxEnd=Math.max(maxEnd,...now.map((x,j)=>x.distanceTo(row.feet[j])));maxContactError=Math.max(maxContactError,pos(hand).distanceTo(row.hand),pos(model).distanceTo(row.root),row.tip&&a.edge(tip)?tip.distanceTo(row.tip):0);}
    joints.forEach((b,k)=>b.quaternion.copy(row.q[k]));model.position.add(row.root.clone().sub(pos(model)));model.updateMatrixWorld(true);
   }
   for(let i=1;i<points.length;i++)for(let j=0;j<2;j++)maxStep=Math.max(maxStep,Math.abs(planar(points[i][j],points[i-1][j])-planar(rows[i].feet[j],rows[i-1].feet[j])));
   for(let i=1;i<roots.length;i++){const dt=rows[i].t-rows[i-1].t;maxRootSpeed=Math.max(maxRootSpeed,roots[i].distanceTo(roots[i-1])/dt);baseRootSpeed=Math.max(baseRootSpeed,rows[i].root.distanceTo(rows[i-1].root)/dt);}
   results.push({...score(points,planned),maxAngle,maxMove,maxLower,maxRaise,maxUpper,maxEnd,maxStep,maxTargetError,skips,maxRoot,maxContactError,speedRatio:maxRootSpeed/baseRootSpeed});
  }
  all.push({id,direction,contact,base,results});
 }
 a.release();
}
const aggregate=candidates.map((p,i)=>{
 const values=all.map(c=>c.results[i]);
 const eligible=values.every(v=>v.maxAngle<=45&&v.maxRoot<=.18&&v.maxUpper<=.18&&v.maxContactError<1e-8&&v.maxEnd<1e-8&&v.maxStep<=.05&&v.maxTargetError<=.001&&v.unsupported===0&&v.speedRatio<=1.6&&v.maxRaise<=.13);
 const reduce=cases=>100*(1-cases.reduce((s,c)=>s+c.results[i].lowTravel,0)/cases.reduce((s,c)=>s+c.base.lowTravel,0));
 const planted=100*(1-values.reduce((s,v)=>s+v.plantedTravel,0)/values.reduce((s,v)=>s+v.baselinePlantedTravel,0));
 return {p,i,eligible,trainReduction:reduce(all.filter(c=>c.contact===.5)),validationReduction:reduce(all.filter(c=>c.contact!==.5)),worstCaseReduction:Math.min(...all.map(c=>100*(1-c.results[i].lowTravel/c.base.lowTravel))),plannedSupportReduction:planted,maxAngle:Math.max(...values.map(v=>v.maxAngle)),maxMove:Math.max(...values.map(v=>v.maxMove)),maxTargetError:Math.max(...values.map(v=>v.maxTargetError)),maxLower:Math.max(...values.map(v=>v.maxLower)),maxRaise:Math.max(...values.map(v=>v.maxRaise)),maxStep:Math.max(...values.map(v=>v.maxStep)),maxUnsupportedSamples:Math.max(...values.map(v=>v.unsupported)),maxRoot:Math.max(...values.map(v=>v.maxRoot)),maxUpper:Math.max(...values.map(v=>v.maxUpper)),maxContactError:Math.max(...values.map(v=>v.maxContactError)),maxSpeedRatio:Math.max(...values.map(v=>v.speedRatio)),skips:values.reduce((s,v)=>s+v.skips,0)};
});
const best=aggregate.filter(x=>x.eligible).sort((a,b)=>b.trainReduction-a.trainReduction)[0]??null;
const accepted=!!best&&best.trainReduction>=5&&best.validationReduction>=5&&best.worstCaseReduction>=-2&&best.plannedSupportReduction>=95;
const report={schema:1,scope:'Offline joint root and foot trajectory feasibility; planned support is not sole contact; no runtime changes',candidateCount:candidates.length,caseCount:all.length,eligibleCount:aggregate.filter(x=>x.eligible).length,accepted,best,closest:aggregate.slice().sort((a,b)=>b.trainReduction-a.trainReduction)[0],ranking:aggregate,cases:best?all.map(({results,...c})=>({...c,selected:results[best.i]})):[]};
await mkdir('../review/me2-coordinated',{recursive:true});await writeFile('../review/me2-coordinated/report.json',JSON.stringify(report,null,2));
console.log('ME2_COORDINATED_RESULT',JSON.stringify(Object.fromEntries(Object.entries(report).filter(([k])=>!['cases','ranking'].includes(k)))));
