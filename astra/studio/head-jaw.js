// H4 preview jaw: one carved mouth and one weighted deformation, without mutating the source recipe.
import {normalizeHeadRecipe} from './head.js';
import {buildFittedHead} from './head-fit.js';
import {ellipsoidVolume} from './appendages.js';
import {subtractVolumes} from './volume-csg.js';
import {fuseVolumes} from './volume-fusion.js';

const clamp=(t)=>Math.min(1,Math.max(0,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
export const JAW_MAX_DEG=24;

export function createJawHead(input){
 const r=normalizeHeadRecipe({...input,fit:{...input.fit,enabled:1},pose:{}});
 const built=buildFittedHead(r),s=r.scale,hy=r.parameters.height*s;
 const y=(built.anchors.mouth_L[1]+built.anchors.mouth_R[1])*.5-.0016*hy;
 const z=(built.anchors.mouth_L[2]+built.anchors.mouth_R[2])*.5;
 const half=Math.abs(built.anchors.mouth_R[0]-built.anchors.mouth_L[0])*.5;
 const inset=ellipsoidVolume([0,y,z+.006*s],[half*.84,.0075*hy,.031*s],'jaw_mouth_cavity');
 const volume=subtractVolumes(built.skin,[inset],.0004*s,'jaw_skin');
 const skin=fuseVolumes([volume],{resolution:r.resolution,blend:0});skin.name='head_skin';
 const eyes=built.eyes.map(e=>{const m=fuseVolumes([e.volume],{resolution:32,blend:0});m.name=e.name;return m;});
 const samples=[y+.0075*hy,y-.0075*hy].map(yy=>{
  let best=-1,score=Infinity;
  for(let i=0;i<skin.positions.length;i+=3){
   const [x,b,c]=skin.positions.slice(i,i+3);
   if((yy>y&&b<=y)||(yy<y&&b>=y))continue;
   const d=(2*x)**2+(2*(b-yy))**2+(c-(z-.004*s))**2;
   if(d<score){score=d;best=i;}
  }
  if(best<0)throw new Error('No mouth surface sample');
  return best;
 });
 const weights=Array.from({length:skin.positions.length/3},(_,i)=>{
  const [,b,c]=skin.positions.slice(i*3,i*3+3);
  return ease((y+.002*hy-b)/(.013*hy))*ease((b-.001*hy)/(.035*hy))*ease((c+.040*s)/(.073*s));
 });
 return {recipe:r,segments:[skin,...eyes],anchors:built.anchors,weights,samples};
}
export function poseJaw(model,angle){
 if(!Number.isFinite(angle)||angle<0||angle>JAW_MAX_DEG)throw new RangeError('Jaw angle outside preview limits');
 const skin=model.segments[0];
 if(angle===0)return skin;
 const pivot=model.anchors.skull_jaw_pivot,positions=skin.positions.slice();
 const rad=angle*Math.PI/180;
 for(let i=0;i<positions.length;i+=3){
  const w=model.weights[i/3];if(!w)continue;
  const c=Math.cos(rad*w),s=Math.sin(rad*w),y=positions[i+1]-pivot[1],z=positions[i+2]-pivot[2];
  positions[i+1]=pivot[1]+c*y-s*z;positions[i+2]=pivot[2]+s*y+c*z;
 }
 return {...skin,positions};
}
// Vertical movement between two sampled lip surfaces, not a visibility guarantee.
export function mouthOpening(model,skin){
 return skin.positions[model.samples[0]+1]-skin.positions[model.samples[1]+1];
}
