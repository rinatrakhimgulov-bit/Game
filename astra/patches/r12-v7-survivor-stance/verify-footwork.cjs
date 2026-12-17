const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict')
const [client,source,previous]=process.argv.slice(2)
global.matchMedia=()=>({matches:false})
global.self=global.window=global;global.navigator ||= {userAgent:"node"}
global.document={body:{dataset:{}},querySelector(){return null},createElement(){return {getContext(){return {createRadialGradient(){return {addColorStop(){}}},fillRect(){}}}}}}
global.Image=class {set src(s){this.width=this.height=1;queueMicrotask(()=>this.onload())}}
global.createImageBitmap=async()=>({width:1,height:1,close(){}})
global.ProgressEvent=class{}
const code=f=>fs.readFileSync(f,'utf8').replace('window.Astra={','window.test={fa,r8Load,xr,yr,L,g71WorldX};window.Astra={')
function init(c){eval(c);return global.test}
const old=init(code(path.join(client,'astra.js'))),next=init(code(source)), prior=init(code(previous));
async function actor(eng,eid=null){
 const set=eid===null?eng.xr({sex:'male',equipment:{weapon:'basicBlade'}}):eng.yr(eid)
 async function load(p){const b=fs.readFileSync(path.join(client,p));return new eng.fa().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')}
 const f=await eng.r8Load({loadAsync:load},set.spec)
 return (await f.prepare(set))()
}
const snapshot=a=>{a.root.updateMatrixWorld(true);const out={};a.root.traverse(o=>{if(o.isBone||o.name==='v7-survivor-weapon')out[o.name]=o.matrixWorld.toArray()});return out}
const compare=(p,q,tol=1e-8)=>{A.equal(p.length,q.length);for(let i=0;i<p.length;i++)A(Math.abs(p[i]-q[i])<tol, 'different matrix channel '+i)}
function samples(actor,V){
 const v=new V(),lows=[1e6,1e6]
 actor.root.updateMatrixWorld(true)
 actor.root.traverse(m=>{if(!m.isSkinnedMesh)return;m.skeleton.update();const pp=m.geometry.attributes.position
  for(let i=0;i<pp.count;i++){
    if(pp.getY(i)>.115)continue;const s=pp.getX(i)>=0?0:1
    m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);lows[s]=Math.min(lows[s],v.y)
  }})
 return lows
}
const c=.37, twoVec=(V,a)=>new V().fromArray(a)
;(async()=>{
 const [a,b,x,y,z]=await Promise.all([actor(old),actor(next),actor(old,'scavenger'),actor(next,'scavenger'),actor(prior)])
 const V=next.L, pos=(n)=>b.root.getObjectByName(n).getWorldPosition(new V())
 function knee(side){const f=pos('foot_'+side),h=pos('thigh_'+side),k=pos('calf_'+side);return h.sub(k).angleTo(f.sub(k))*180/Math.PI}
 b.pose(0,true);
 const spanIdle=pos('foot_l').x-pos('foot_r').x;
 const readyFront=pos('hand_l').x-pos('pelvis').x;
 const readyBack=pos('hand_r').x-pos('pelvis').x;
 console.log('READY: spread, free hand lead, weapon hand trail',spanIdle,readyFront,readyBack);
 A(spanIdle>1,'ready stance needs wide footprint');
 A(readyFront>.25 && readyBack<-.12,'free hand forward, sword hand behind pelvis');
 const toe=s=>pos('ball_'+s).sub(pos('foot_'+s)).setY(0).normalize();
 const frontToe=toe('l'),rearToe=toe('r');
 const elbow=pos('upperarm_l').sub(pos('lowerarm_l')).angleTo(pos('hand_l').sub(pos('lowerarm_l')))*180/Math.PI;
 console.log('TOES / LEFT ELBOW',frontToe.toArray(),rearToe.toArray(),elbow);
 A(frontToe.x>.94,'left toe faces the foe');
 A(rearToe.z>.92 && rearToe.x>-.28 && rearToe.x<.34,'right toe faces into the arena');
 A(frontToe.angleTo(rearToe)>.85,'separate boot headings');
 A(elbow>105 && elbow<155,'free elbow visibly bent, not straight');
 const idle=snapshot(b),feet=samples(b,V),angles=['l','r'].map(knee),grip=b.root.getObjectByName('v7-survivor-weapon');
 let tip=null; grip.traverse(m=>{if(m.isMesh){const p=m.geometry.attributes.position;const v=new V()
 for(let i=0;i<p.count;i++){m.localToWorld(v.fromBufferAttribute(p,i));grip.worldToLocal(v)
 if(!tip||tip.y<v.y)tip=v.clone()}
 }})
 A(tip)
 const del=grip.localToWorld(tip.clone()).sub(grip.getWorldPosition(new V()))
 A(del.y<-.04 && del.y>-.36,'weapon should not be vertical or horizontal above elbow');
 A(Math.abs(feet[0])<.009&&Math.abs(feet[1])<.009)
 console.log('READY ANGLES',angles);
 A(angles[0]>101&&angles[0]<130&&angles[1]>148&&angles[1]<179,'asymmetric ready stance')
 A(pos('foot_l').x-pos('foot_r').x>.65)
 console.log('IDLE FEET m',feet.map(z=>z.toFixed(5)),'KNEES deg',angles.map(z=>z.toFixed(2)),'blade tip offset m',del.toArray().map(z=>z.toFixed(3)))
 const oldSoles=[],newSoles=[]
 let poses=0,maxFloor=0,minToe=1
 for(const side of ['hero','enemy'])for(const direction of ['up','center','down'])for(const hit of [true,false]){
  const e={kind:'attack',actor:side,target:side==='hero'?'enemy':'hero',direction,hit,hp:{hero:55,enemy:100},enemyId:'scavenger'}
  for(const t of [0,.08,.19,.3,c,.55,.72,.88,1]){
   a.pose(0,true,e,t,c);b.pose(0,true,e,t,c);x.pose(0,true,e,t,c);y.pose(0,true,e,t,c)
   const aa=snapshot(a),bb=snapshot(b),xx=snapshot(x),yy=snapshot(y)
   for(const name in xx)compare(xx[name],yy[name])
   A(Math.abs(a.anchor().x-b.anchor().x)<1e-8)
   const soles=samples(b,V)
   maxFloor=Math.max(maxFloor,Math.abs(soles[1]));minToe=Math.min(minToe,soles[0])
   A(Math.abs(soles[1])<.012,'rear grounded '+[side,direction,hit,t,soles])
   A(soles[0]>-.011&&soles[0]<.06,'front toe controlled '+[side,direction,hit,t,soles])
   A(Object.values(bb).flat().every(Number.isFinite));
   if(side==='hero'&&t===c){
    z.pose(0,true,e,t,c);const zz=snapshot(z);
    for(const n in bb)compare(bb[n],zz[n]);

    if(direction==='center'&&hit){
     const chest=pos('spine_03').sub(pos('pelvis'));
     const lunge=Math.atan2(chest.x,chest.y)*180/Math.PI;
     const span=pos('foot_l').x-pos('foot_r').x;
     const reach=pos('hand_r').x-pos('upperarm_r').x;
     const rear=pos('hand_l').x-pos('spine_03').x;
     console.log('CENTER CONTACT', {lunge,span,reach,rear});
     A(lunge>16 && lunge<39,'contact must lean into the strike');
     A(span>.95,'contact must have a wide split stance');
     A(reach>.46,'strike arm must be visibly extended');
     A(rear<-.09,'free hand must trail the body');
    }else{
     for(const n of ['pelvis','spine_01','spine_03','head','upperarm_l','upperarm_r','lowerarm_r','hand_r','index_02_r','middle_02_r','v7-survivor-weapon'])compare(aa[n],bb[n]);
    }
    oldSoles.push(samples(a,V));newSoles.push(soles)
   }
   if(t===0||t===1){
    for(const n in bb)compare(bb[n],idle[n])
   }
   poses++
  }
 }
 a.pose(0,false);b.pose(0,false);const aa=snapshot(a),bb=snapshot(b);for(const n in aa)if(n!=='v7-survivor-weapon')compare(aa[n],bb[n]);A.equal(grip.visible,false)
 const eWind={kind:'attack',actor:'hero',target:'enemy',hit:true,direction:'center'};
 b.pose(0,true);
 const readyHand=pos('hand_r').x-pos('pelvis').x;
 b.pose(0,true,eWind,.17,c);
 const windHand=pos('hand_r').x-pos('pelvis').x;
 b.pose(0,true,eWind,c,c);
 const hitHand=pos('hand_r').x-pos('pelvis').x;
 console.log('RIGHT WRIST relative to hips',readyHand,windHand,hitHand);
 A(windHand < readyHand-.055 && hitHand>.42,'right wrist first draws back then reaches the foe');
 b.pose(0,true);
 const footDrift=[0,0], neutralFeet=['foot_l','foot_r'].map(pos), h0=pos('spine_03');
 let shift=0;
 for(let i=0;i<32;i++){
  b.pose(i*.125,true);
  for(const [j,side] of ['l','r'].entries())footDrift[j]=Math.max(footDrift[j],pos('foot_'+side).distanceTo(neutralFeet[j]));
  shift=Math.max(shift,pos('spine_03').distanceTo(h0));
 }
 console.log('DRIFT actual',footDrift,shift);
 A(Math.max(...footDrift)<.003,'boots stay planted during the idle motion');
 A(shift>.012&&shift<.06,'visible breathing and weight shift without sway');
 console.log('READY MOTION max foot drift m',footDrift,'chest travel m',shift);
 for(const ranged of ['rifle','gun']){
  const e={kind:'attack',actor:'hero',target:'enemy',direction:'center',hit:true,visualWeapon:ranged};
  b.pose(0,true,e,c,c);z.pose(0,true,e,c,c);
  const bb=snapshot(b),zz=snapshot(z);for(const n in bb)compare(bb[n],zz[n]);
 }
 console.log('PASS',poses,'poses; idle/return symmetry, exact unchanged-direction hand/grip and foe matrices, unchanged neutral profile; rear worst mm',(1000*maxFloor).toFixed(2),'front minimum mm',(1000*minToe).toFixed(2))
 console.log('CONTACT BEFORE/AFTER meters',oldSoles[0],newSoles[0])
})().catch(err=>{console.error(err.stack);process.exit(1)})
