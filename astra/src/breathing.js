import * as T from 'three';
// ME1: reversible upper-body breathing layer; existing clip sampling is untouched.
// Only known humanoid skeletons, and only a torso ancestor that does not own the feet.
export function createBreathing(model,spec){
 const noOp={restore(){},apply(){},stats:()=>({supported:false,active:false,bone:null,angleDeg:0})};
 if(spec.rig!=='mpfb55')return noOp;
 const right=model.getObjectByName('upperarm_r'),left=model.getObjectByName('upperarm_l');
 const feet=['foot_r','foot_l'].map(n=>model.getObjectByName(n));
 if(!right||!left||feet.some(n=>!n))return noOp;
 const ancestor=(node,root)=>{for(let p=node;p;p=p.parent)if(p===root)return true;return false;};
 let torso=right.parent;
 while(torso&&!ancestor(left,torso))torso=torso.parent;
 if(!torso?.isBone||feet.some(n=>ancestor(n,torso)))return noOp;
 const base=new T.Quaternion(),delta=new T.Quaternion(),axis=new T.Vector3(),world=new T.Quaternion(),parent=new T.Quaternion();
 let applied=false,angle=0;
 function restore(){if(applied)torso.quaternion.copy(base);applied=false;angle=0;}
 function apply(clock,options={},weight=1,phase=0){
  if(options?.enabled!==true||!Number.isFinite(clock)||!Number.isFinite(weight)||weight<=0)return;
  const amount=Number.isFinite(options.amount)?T.MathUtils.clamp(options.amount,0,1):.65;
  if(!amount)return;
  const wave=Math.sin((clock/3.8+phase)*Math.PI*2);
  angle=wave*.8*amount*T.MathUtils.clamp(weight,0,1);
  if(Math.abs(angle)<1e-10){angle=0;return;}
  // Express the model's lateral axis in the torso parent's coordinates.
  model.getWorldQuaternion(world);torso.parent.getWorldQuaternion(parent);
  axis.set(1,0,0).applyQuaternion(world).applyQuaternion(parent.invert()).normalize();
  base.copy(torso.quaternion);delta.setFromAxisAngle(axis,angle*Math.PI/180);
  torso.quaternion.premultiply(delta).normalize();applied=true;
 }
 return {restore,apply,stats:()=>({supported:true,active:applied,bone:torso.name,angleDeg:angle})};
}
