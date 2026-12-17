// Survivor-only pose solver. G7.1 actor-root paths, event timing and VFX stay in Astra.
function createV7SurvivorStance(model,bones,aim,grip){
 const rootQ=model.getWorldQuaternion(bones.foot_l.quaternion.clone()).invert();
 const foot={};
 for(const side of ['l','r']){
  const thigh=bones['thigh_'+side],calf=bones['calf_'+side],ankle=bones['foot_'+side];
  foot[side]={thigh,calf,ankle,length1:calf.position.length(),length2:ankle.position.length(),
   neutralQ:rootQ.clone().multiply(ankle.getWorldQuaternion(ankle.quaternion.clone()))};
 }
 const pelvis=bones.pelvis,pelvisRest=pelvis.position.clone();
 const gripBase=grip?.quaternion.clone(),up=new L(0,1,0);
 function localPosition(o){return model.worldToLocal(o.getWorldPosition(new L()));}
 function localRotate(obj,orientation){
  const q=model.getWorldQuaternion(obj.quaternion.clone()).multiply(orientation);
  obj.quaternion.copy(obj.parent.getWorldQuaternion(obj.quaternion.clone()).invert().multiply(q));
 }
 function turn(obj,axis,angle){
  const q=obj.getWorldQuaternion(obj.quaternion.clone());
  const worldAxis=axis.clone().applyQuaternion(model.getWorldQuaternion(q.clone()));
  const delta=q.clone().setFromAxisAngle(worldAxis,angle);
  obj.quaternion.copy(obj.parent.getWorldQuaternion(q.clone()).invert().multiply(delta).multiply(q));
 }
 function leg(side,z,x,targetY,stance) {
  const {thigh,calf,ankle,length1:a,length2:b,neutralQ}=foot[side],
   hip=localPosition(thigh),toward=new L(x-hip.x,0,z-hip.z),dy=targetY-hip.y;
  // Never reach past the chain: preserve y/ground rather than silently floating the ankle.
  const max=a+b-.0055,maxHorizontal=Math.sqrt(Math.max(.001,max*max-dy*dy));
  if(toward.length()>maxHorizontal)toward.setLength(maxHorizontal);
  toward.y=dy;
  const length=Math.max(.001,toward.length()),axis=toward.clone().divideScalar(length);
  const along=(a*a+length*length-b*b)/(2*length);
  // Anatomical knee bend pole, slightly splayed outward, ahead of the feet.
  const pole=new L(side==='l'?.24:-.18,.05,1);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const knee=hip.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(.000001,a*a-along*along)));
  aim('thigh_'+side,...knee.clone().sub(hip).toArray());
  aim('calf_'+side,...hip.clone().add(toward).sub(knee).toArray());
  // Stable sole orientation: do not inherit knee bend or tibia twist.
  const turn=(side==='l'?.35:-.68)*stance;
  localRotate(ankle,neutralQ.clone().premultiply(neutralQ.clone().setFromAxisAngle(axisY,turn)));
 }
 function readyBlend(bone,from,to,k){
  aim(bone,...from.map((v,i)=>v+(to[i]-v)*k));
 }
 const axisX=new L(1,0,0),axisY=new L(0,1,0);
 function resetRoot(){pelvis.position.copy(pelvisRest);}
 function update({p,draw,stride,step,fall,level,breath,lean,evade,slash,guardPose,clock,windup}){
  if(grip)grip.quaternion.copy(gripBase);
  const k=(1-p)*(1-.58*draw)*(1-fall);
  const settle=k*(1-.80*lean)*(1-.6*evade);
  const a=Math.sin(clock*1.95),b=Math.sin(clock*1.18+.45);
  if(settle>0){
   // Move the hips inside the support area; hinge from the pelvis, not from the neck.
   const hip=localPosition(pelvis).addScaledVector(new L(.025+.005*b*guardPose,.003*a*guardPose,.062+.005*b*guardPose),settle);
   pelvis.position.copy(pelvis.parent.worldToLocal(model.localToWorld(hip)));
   turn(pelvis,axisX,(.31+(.079+.026*a)*guardPose)*settle);
   turn(bones.spine_03,axisY,(-.115+(.045+.020*b)*guardPose)*settle);
   turn(bones.head,axisX,(-.19-.047*guardPose)*settle);
   turn(bones.head,axisY,.115*settle);
  }
  if(slash>0){
   const hip=localPosition(pelvis).addScaledVector(new L(.025,0,.074),slash);
   pelvis.position.copy(pelvis.parent.worldToLocal(model.localToWorld(hip)));
   turn(pelvis,axisX,.48*slash);
   turn(bones.spine_03,axisY,.18*slash);
   turn(bones.head,axisX,-.26*slash);
   turn(bones.head,axisY,-.25*slash);
  }
  const floorLocal=-model.position.y,ankleY=.174+floorLocal;
  if(fall>.00001){
   // A defeated actor no longer has planted feet; retain the older fall pose.
   aim('thigh_l',.20,-.94,.39+.47*stride);aim('calf_l',.11,-.98,-.07-.25*step);
   aim('thigh_r',-.24,-.96,.04-.38*stride);aim('calf_r',-.09,-.87,-.48-.12*stride);
   for(const k of ['foot_l','foot_r'])aim(k,0,-.45,1);
  }else{
   leg('l',.281+.047*stride+.251*slash+.209*guardPose,.221-.055*slash+.078*guardPose,ankleY+.045*step*(1-slash),guardPose);
   leg('r',-.362-.043*stride-.183*slash-.092*guardPose,-.235+.07*slash-.075*guardPose,ankleY,guardPose);
  }
  readyBlend('upperarm_l',[.33,-.94,.27-.18*p],[.36,-.86,.34+.026*b],k);
  readyBlend('lowerarm_l',[-.20,-.50-.20*p+breath,.82-.22*p],[-.06,-.36+breath,.89],k);
  readyBlend('hand_l',[-.23,-.38-.19*p,.94-.23*p],[.08,-.52,.83],k);
  readyBlend('upperarm_r',[-.32+.15*p,-.97+.67*p+.42*level*p,.12+.74*p-.55*draw],[-.44,-.64,-.64+.038*b],k);
  const fy=-.32+.53*p+.58*level*p+.38*draw;
  readyBlend('lowerarm_r',[.12+.09*p,fy,.94],[-.04,-.98,.11],k);
  readyBlend('hand_r',[.12+.09*p,fy-.04,.94],[.03,-.94,.22],k);
  if(windup>0){
   // During anticipation the armed hand loads behind the hips, never during the hit.
   for(const [name,target] of Object.entries({
    upperarm_r:[-.39,-.44,-.81],lowerarm_r:[-.10,-.71,-.69],hand_r:[.09,-.66,-.74]
   })){
    const axis=new L(0,1,0).applyQuaternion(bones[name].getWorldQuaternion(bones[name].quaternion.clone()))
     .applyQuaternion(model.getWorldQuaternion(bones[name].quaternion.clone()).invert());
    readyBlend(name,axis.toArray(),target,windup);
   }
  }
  if(slash>0){
   // Author both arm silhouettes at contact, not just the weapon wrist.
   for(const [name,target] of Object.entries({
    upperarm_r:[-.19,-.25,.95], lowerarm_r:[-.01,-.16,.98],hand_r:[.01,-.07,1],
    upperarm_l:[.37,-.34,-.81],lowerarm_l:[.23,-.27,-.92],hand_l:[.19,-.30,-.91]
   })){
    const axis=new L(0,1,0).applyQuaternion(bones[name].getWorldQuaternion(bones[name].quaternion.clone()))
     .applyQuaternion(model.getWorldQuaternion(bones[name].quaternion.clone()).invert());
    readyBlend(name,axis.toArray(),target,slash);
   }
  }
  if(grip?.children.length&&k>.00001){
   const q=grip.getWorldQuaternion(grip.quaternion.clone()),old=up.clone().applyQuaternion(q);
   const target=new L(-.02,-.48,.88).normalize().applyQuaternion(model.getWorldQuaternion(q.clone()));
   const down=q.clone().setFromUnitVectors(old,target).multiply(q);
   const local=grip.parent.getWorldQuaternion(q.clone()).invert().multiply(down);
   grip.quaternion.slerp(local,k);
  }
  if(grip?.children.length&&slash>0){
   const q=grip.getWorldQuaternion(grip.quaternion.clone());
   const target=new L(.98,.12,-.07).normalize();
   const world=q.clone().setFromUnitVectors(up.clone().applyQuaternion(q),target).multiply(q);
   const local=grip.parent.getWorldQuaternion(q.clone()).invert().multiply(world);
   grip.quaternion.slerp(local,slash);
  }
 };
 return {update,resetRoot};
}
