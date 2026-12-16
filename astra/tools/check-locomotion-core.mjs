import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createLocomotion,solveLegIK} from '../studio/locomotion-core.mjs';
const a=new Vector3(0,.82,0),b=new Vector3(.1,.07,.17),z=new Vector3(0,0,1);
const same=(a,b,tol=1e-8)=>Math.abs(a-b)<tol;
const close=solveLegIK(a,b,z,.455,.465);
assert(close.reachable&&close.ankle.distanceTo(b)<1e-8);
assert(same(close.knee.distanceTo(a),.455)&&same(close.ankle.distanceTo(close.knee),.465));
const distant=solveLegIK(a,new Vector3(1,.07,0),z,.455,.465);
assert(!distant.reachable&&same(distant.ankle.distanceTo(a),.92,1e-4));
const controller=createLocomotion();
const normal=new Map(),sampleRate=120, count=sampleRate*8;
let prev=null,maxSlide=0,maxMiss=0,maxAcceleration=0,minFoot=Infinity,maxPelvisDelta=0,maxTurn=0,steps=0,look=false;
for(let i=0;i<count;i++){
 const t=i/sampleRate, moving=t>.4&&t<4.2||t>5.8&&t<6.45;
 const heading=t<2?0:t<4.9?Math.PI/2:-.6;
 const state=controller.update({move:moving?.82:0,heading,lookYaw:heading+.9,face:{jaw:.57}},1/sampleRate);
 assert([...state.position,...state.left.ankle,...state.right.ankle].every(Number.isFinite));
 assert(same(state.weights.idle+state.weights.walk,1));
 assert.equal(state.face.jaw,.57);
 if(Math.abs(state.look.headYaw)>.05&&state.velocity>.12)look=true;
 minFoot=Math.min(minFoot,state.left.ankle.y,state.right.ankle.y);
 normal.set(state.state,(normal.get(state.state)||0)+1);
 if(prev){
  for(const side of ['left','right']){
   const p=prev[side],n=state[side];
   if(!p.planted&&n.planted)steps++;
   if(n.planted){maxMiss=Math.max(maxMiss,n.ankle.distanceTo(n.target));if(p.planted)maxSlide=Math.max(maxSlide,p.ankle.distanceTo(n.ankle));}
  }
  maxAcceleration=Math.max(maxAcceleration,Math.abs(state.velocity-prev.velocity)*sampleRate);
  maxPelvisDelta=Math.max(maxPelvisDelta,state.position.distanceTo(prev.position));
  maxTurn=Math.max(maxTurn,Math.abs(Math.atan2(Math.sin(state.yaw-prev.yaw),Math.cos(state.yaw-prev.yaw)))*sampleRate);
 }
 prev=state;
}
assert(normal.has('idle')&&normal.has('accelerating')&&normal.has('moving')&&normal.has('braking')&&normal.has('turning'));
assert.equal(prev.state,'idle');
assert(steps>=10&&look);
assert(maxSlide<.002&&maxMiss<.002,JSON.stringify({maxSlide,maxMiss,minFoot,maxPelvisDelta,maxTurn,steps}));
assert(minFoot>=.0699);assert(maxAcceleration<3.51&&maxTurn<3.51);assert(maxPelvisDelta<.01);
const controller2=createLocomotion();const r=controller2.update({move:0,heading:Math.PI,face:{eyeBlink_L:.42}},1/8);
assert(r.face.eyeBlink_L===.42&&r.weights.idle===1);
console.log('NEO_LOCOMOTION_PASS',JSON.stringify({maxSlide,maxMiss,minFoot,maxAcceleration,maxTurn,maxPelvisDelta,steps,states:[...normal.keys()]}));

function replay(hz){
 const c=createLocomotion(),timeline=[];
 for(const control of [{move:.82,heading:0},{move:.82,heading:Math.PI/2},{move:0,heading:Math.PI/2},{move:0,heading:-.6},{move:0,heading:-.6}]){
  for(let i=0;i<hz;i++)c.update(control,1/hz);
  timeline.push(c.current.position.clone());
 }return timeline;
}
for(const hz of [30,60])replay(hz).forEach((p,i)=>assert(p.distanceTo(replay(120)[i])<1e-8));
const {Bone,Group,Quaternion}=await import('three');
const {bindLocomotionLeg}=await import('../studio/locomotion-rig.mjs');
const {blendJointRotation}=await import('../studio/locomotion-core.mjs');
const root=new Group(),hip=new Bone(),knee=new Bone(),ankle=new Bone();
root.add(hip);hip.add(knee);knee.add(ankle);hip.position.y=.82;knee.position.y=-.455;ankle.position.y=-.465;
const adapter=bindLocomotionLeg(hip,knee,ankle);
for(let i=0;i<60;i++){
 root.position.z=i*.003;root.rotation.y=i*.008;root.updateMatrixWorld(true);
 assert(adapter.apply(new Vector3(.1,.07,.17),z,.2).miss<1e-8);
 assert(same(hip.getWorldPosition(new Vector3()).distanceTo(knee.getWorldPosition(new Vector3())),.455));
}
const neutral=new Quaternion(),walk=new Quaternion().setFromAxisAngle(z,1);
assert(same(blendJointRotation(neutral,walk,.5).angleTo(neutral),.5));
console.log('NEO_LOCOMOTION_RIG_AND_RATE_PASS 30/60/120 Hz, exact bone lengths, repeated updated root, quaternion blend');
