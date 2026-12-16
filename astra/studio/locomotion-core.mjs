import {Vector3,Quaternion} from 'three';
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const safe=(x,fallback=0)=>Number.isFinite(x)?x:fallback;
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const toward=(x,y,n)=>x+clamp(y-x,-n,n);
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const fwd=yaw=>new Vector3(Math.sin(yaw),0,Math.cos(yaw));
const right=yaw=>new Vector3(Math.cos(yaw),0,-Math.sin(yaw));
const dirEps=1e-8;

export function solveLegIK(hip,target,forward,upper,lower){
 if(![...hip,...target,...forward,upper,lower].every(Number.isFinite)||upper<.001||lower<.001)
  throw new Error('Invalid 2-bone chain');
 const offset=target.clone().sub(hip),length=offset.length();
 const dir=length>dirEps?offset.multiplyScalar(1/length):new Vector3(0,-1,0);
 const min=Math.abs(upper-lower)+.00001,max=upper+lower-.00001,d=clamp(length,min,max);
 const pole=forward.clone().addScaledVector(dir,-forward.dot(dir));
 if(pole.lengthSq()<dirEps){const alt=Math.abs(dir.x)<.8?new Vector3(1,0,0):new Vector3(0,0,1);pole.copy(alt).addScaledVector(dir,-alt.dot(dir));}
 pole.normalize();
 const along=(upper*upper-lower*lower+d*d)/(2*d);
 const height=Math.sqrt(Math.max(0,upper*upper-along*along));
 const knee=hip.clone().addScaledVector(dir,along).addScaledVector(pole,height);
 return {hip:hip.clone(),knee,ankle:hip.clone().addScaledVector(dir,d),reachable:length>=min&&length<=max};
}

export function blendJointRotation(idle,walk,weight){
 const alpha=clamp(safe(weight));
 return new Quaternion().copy(idle).normalize().slerp(walk.clone().normalize(),alpha);
}

const STEP=1/120, ANKLE=.07, HIP=.82, STRADDLE=.12, UPPER=.455, LOWER=.465;
const MAX_SPEED=1.05, ACCEL=2.2,BRAKE=3.45,YAW_RATE=3.4;
const DURATION=.30,LIFT=.085;

export function createLocomotion(){
 const root=new Vector3();let yaw=0,speed=0,walk=0,head=0,eyes=0,phase=0,elapsed=0,remainder=0,swing=null,next=0,last=null;
 const feet=[-1,1].map(side=>({side,yaw:0,target:new Vector3(side*STRADDLE,ANKLE,0)}));
 function stance(foot,orientation=yaw){return root.clone().addScaledVector(right(orientation),foot.side*STRADDLE).setY(ANKLE);}
 function tick(input,throttle,heading,desiredSpeed){
  const turning=angle(heading-yaw);
  yaw=angle(yaw+clamp(turning,-YAW_RATE*STEP,YAW_RATE*STEP));
  speed=toward(speed,desiredSpeed,(desiredSpeed>speed?ACCEL:BRAKE)*STEP);
  const ahead=fwd(yaw);
  root.addScaledVector(ahead,speed*STEP);
  walk=toward(walk,smooth(speed/.65),4.5*STEP);
  const headResidual=angle(safe(input.lookYaw,yaw)-yaw);
  head=toward(head,clamp(headResidual,-.92,.92),4.2*STEP);
  eyes=toward(eyes,clamp(headResidual-head,-.32,.32),9*STEP);
  phase+=(speed/MAX_SPEED)*STEP*2.7;
  if(swing){
   swing.elapsed+=STEP;
   const a=clamp(swing.elapsed/DURATION),p=smooth(a);
   feet[swing.leg].target.copy(swing.start).lerp(swing.end,p);
   feet[swing.leg].yaw=angle(swing.startYaw+angle(swing.endYaw-swing.startYaw)*p);
   feet[swing.leg].target.y=ANKLE+Math.sin(Math.PI*a)**2*LIFT;
   if(a>=1){feet[swing.leg].target.copy(swing.end);next=1-swing.leg;swing=null;}
  }
  if(!swing){
   const lengths=feet.map(f=>f.target.distanceTo(stance(f)));
   const moving=speed>.11||throttle>.14;
   const err=Math.abs(angle(heading-yaw));
   const pick=moving?next:lengths[0]>lengths[1]?0:1;
   if(moving||lengths[pick]>.050||(err>.16&&lengths[pick]>.025)){
    // A planted target is never transformed with the model root. Only the free leg is replanned.
    const orient=angle(yaw+clamp(angle(heading-yaw),-YAW_RATE*DURATION,YAW_RATE*DURATION)*.7);
    const lead=moving?clamp(speed*DURATION+.11*throttle,0,.39):0;
    const end=stance(feet[pick],orient).addScaledVector(fwd(orient),lead);
    swing={leg:pick,start:feet[pick].target.clone(),end,startYaw:feet[pick].yaw,endYaw:orient,elapsed:0};
   }
  }
  elapsed+=STEP;
 }
 function snapshot(input,throttle,heading,desiredSpeed){
  const ahead=fwd(yaw);
  const legs=feet.map((f,i)=>{
   const hip=root.clone().addScaledVector(right(yaw),f.side*STRADDLE).setY(HIP);
   return {...solveLegIK(hip,f.target,ahead,UPPER,LOWER),target:f.target.clone(),soleYaw:f.yaw,planted:swing?.leg!==i};
  });
  const dirError=Math.abs(angle(heading-yaw));
  const state=throttle>.05?(desiredSpeed-speed>.03?'accelerating':'moving')
   :speed>.03?'braking':dirError>.04?'turning':swing?'settling':'idle';
  const reaction=clamp(safe(input.armLayer));
  const swingAngle=.42*walk*Math.sin(phase*Math.PI*2);
  return {state,elapsed,position:root.clone(),yaw,velocity:speed,weights:{idle:1-walk,walk},
   left:legs[0],right:legs[1],look:{headYaw:head,eyesYaw:eyes},
   arms:{left:swingAngle*(1-reaction)+.72*reaction,right:-swingAngle*(1-reaction)+.36*reaction},
   face:{...input.face}};
 }
 function update(input={},dt=0){
  const throttle=clamp(safe(input.move)),heading=angle(safe(input.heading,yaw)),desiredSpeed=throttle*MAX_SPEED;
  remainder+=clamp(safe(dt),0,.1);
  while(remainder>=STEP-1e-10){tick(input,throttle,heading,desiredSpeed);remainder-=STEP;}
  last=snapshot(input,throttle,heading,desiredSpeed);
  return last;
 }
 return {update, get current(){return last??update();}};
}
