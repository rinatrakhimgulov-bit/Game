import * as T from 'three';
// Experimental ankle-height guard, not collision detection or horizontal foot lock.
// Two-bone analytic IK maintains current horizontal ankle position and foot orientation.
export function createSupportGuard(model,spec){
 const noop={restore(){},apply(){},stats:()=>({supported:false,active:false,feet:[]})};
 if(spec.rig!=='mpfb55')return noop;
 const legs=['r','l'].map(side=>({side,hip:model.getObjectByName('thigh_'+side),knee:model.getObjectByName('calf_'+side),foot:model.getObjectByName('foot_'+side)}));
 if(legs.some(l=>!l.hip||!l.knee||!l.foot||l.knee.parent!==l.hip||l.foot.parent!==l.knee))return noop;
 model.updateMatrixWorld(true);
 for(const l of legs){l.restY=model.worldToLocal(l.foot.getWorldPosition(new T.Vector3())).y;l.saved=[l.hip,l.knee,l.foot].map(()=>new T.Quaternion());l.changed=false;}
 let rows=[];
 function restore(){for(const l of legs)if(l.changed){[l.hip,l.knee,l.foot].forEach((b,i)=>b.quaternion.copy(l.saved[i]));l.changed=false;}rows=[];}
 const pos=b=>b.getWorldPosition(new T.Vector3());
 function aim(b,from,to){
  const u=from.clone().normalize(),v=to.clone().normalize();
  if(u.lengthSq()<.5||v.lengthSq()<.5)return;
  const delta=new T.Quaternion().setFromUnitVectors(u,v),world=b.getWorldQuaternion(new T.Quaternion());
  const parent=b.parent.getWorldQuaternion(new T.Quaternion());
  b.quaternion.copy(parent.invert().multiply(delta).multiply(world)).normalize();
  b.updateWorldMatrix(true,true);
 }
 function apply(options={},weight=1){
  if(options?.support!==true||weight<=0)return;
  const strength=T.MathUtils.clamp(Number.isFinite(options.supportAmount)?options.supportAmount:1,0,1)*T.MathUtils.clamp(weight,0,1);
  if(!strength)return;
  model.updateWorldMatrix(true,true);
  for(const l of legs){
   const h=pos(l.hip),k=pos(l.knee),f=pos(l.foot),local=model.worldToLocal(f.clone());
   const deficit=l.restY-local.y;
   if(deficit<=.002)continue;
   const wanted=Math.min(.045,deficit-.002)*strength;
   local.y+=wanted;
   const target=model.localToWorld(local);
   const upper=h.distanceTo(k),lower=k.distanceTo(f);
   const dir=target.clone().sub(h),distance=dir.length();
   if(distance<Math.abs(upper-lower)+.0001||distance>upper+lower-.0001)continue;
   dir.normalize();
   const pole=k.clone().sub(h);pole.addScaledVector(dir,-pole.dot(dir));
   if(pole.lengthSq()<1e-8)continue;
   pole.normalize();
   const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
   const height=Math.sqrt(Math.max(0,upper*upper-along*along));
   const kneeTarget=h.clone().addScaledVector(dir,along).addScaledVector(pole,height);
   const footWorld=l.foot.getWorldQuaternion(new T.Quaternion());
   [l.hip,l.knee,l.foot].forEach((b,i)=>l.saved[i].copy(b.quaternion));l.changed=true;
   aim(l.hip,k.clone().sub(h),kneeTarget.clone().sub(h));
   const nowK=pos(l.knee),nowF=pos(l.foot);
   aim(l.knee,nowF.clone().sub(nowK),target.clone().sub(nowK));
   l.foot.quaternion.copy(l.foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(footWorld)).normalize();
   l.foot.updateWorldMatrix(true,true);
   const actual=pos(l.foot);
   rows.push({side:l.side,deficitM:deficit,requestedM:wanted,raisedM:actual.y-f.y,planarErrorM:Math.hypot(actual.x-f.x,actual.z-f.z)});
  }
 }
 return {restore,apply,stats:()=>({supported:true,active:rows.length>0,feet:rows.map(r=>({...r}))})};
}
