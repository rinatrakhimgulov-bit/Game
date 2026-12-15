// C3: bounded display-space adaptation from LDR metering.
// Uses existing background analysis, or explicit ungraded composite measurement.
// No continuous GPU readback, no physical camera/HDR exposure claim.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f)=>Number.isFinite(v)?v:f;
const srgb=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
export function exposureTarget(profile,amount=1){
 if(!profile||!Number.isFinite(profile.median)||!Number.isFinite(profile.highlight))return 0;
 const mid=srgb(clamp(profile.median,0,1)),high=srgb(clamp(profile.highlight,0,1));
 const desire=Math.log2(.25/Math.max(.035,mid));
 const ceiling=Math.log2(.91/Math.max(.1,high));
 return (clamp(Math.min(desire,ceiling),-.28,.18)*clamp(finite(amount,1),0,1))||0;
}
export function createExposure(){
 let profile=null,source='none',enabled=false,amount=.65,current=0,target=0;
 function retarget(){target=enabled?exposureTarget(profile,amount):0;if(!enabled)current=0;}
 function meter(p,kind='background'){profile=p;source=p?kind:'none';retarget();}
 function configure(o={}){
  const next=o.enabled===true,a=clamp(finite(o.amount,.65),0,1);
  if(next===enabled&&a===amount)return;
  enabled=next;amount=a;retarget();
 }
 function step(dt){
  const seconds=clamp(finite(dt,0),0,1);
  if(seconds===0||!enabled)return;
  const tau=target<current?.35:1.1;
  current=target+(current-target)*Math.exp(-seconds/tau);
  if(Math.abs(current-target)<.0001)current=target;
 }
 function settle(){current=target;}
 function stats(){return {enabled,amount,source,target,current,applied:(Math.round(current*100)/100)||0,meter:profile?{median:profile.median,highlight:profile.highlight}:null};}
 return {meter,configure,step,settle,stats};
}
