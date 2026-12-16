import {Vector3,Quaternion} from 'three';
import {solveLegIK} from './locomotion-core.mjs';

const Y=new Vector3(0,1,0);
const here=o=>o.getWorldPosition(new Vector3());
const worldRot=o=>o.getWorldQuaternion(new Quaternion());
const setWorldRot=(o,q)=>{
 o.quaternion.copy(o.parent?worldRot(o.parent).invert().multiply(q):q).normalize();
 o.updateWorldMatrix(true,true);
};
function aim(bone,from,to){
 const delta=new Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
 setWorldRot(bone,delta.multiply(worldRot(bone)));
}

// v1 binds a known upright thigh→knee→ankle chain in its rest pose; not an auto-retargeter.
export function bindLocomotionLeg(hip,knee,ankle){
 if(!hip?.isBone||!knee?.isBone||!ankle?.isBone||knee.parent!==hip||ankle.parent!==knee)throw Error('Use a direct thigh → knee → ankle bone chain');
 const start=[hip,knee,ankle].map(o=>o.quaternion.clone());
 const s=hip.getWorldScale(new Vector3());
 if(s.x<=0||Math.max(...s)-Math.min(...s)>1e-5)throw Error('Apply uniform object scale before binding locomotion');
 const lengthA=here(hip).distanceTo(here(knee)),lengthB=here(knee).distanceTo(here(ankle));
 if(Math.min(lengthA,lengthB)<.001)throw Error('Leg bones have no length');
 const restore=()=>{[hip,knee,ankle].forEach((o,i)=>o.quaternion.copy(start[i]));hip.updateWorldMatrix(true,true);};
 return {restore,lengthA,lengthB,apply(target,forward,footYaw){
  restore();
  const h=here(hip),k=here(knee);
  const sol=solveLegIK(h,target,forward,lengthA,lengthB);
  aim(hip,k.clone().sub(h),sol.knee.clone().sub(h));
  const k1=here(knee),a1=here(ankle);
  aim(knee,a1.sub(k1),sol.ankle.clone().sub(k1));
  setWorldRot(ankle,new Quaternion().setFromAxisAngle(Y,footYaw));
  const actual=here(ankle);
  return {...sol,actual,miss:actual.distanceTo(target)};
 }};
}
