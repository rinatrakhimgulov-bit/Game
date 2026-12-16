// NEO H3: anatomical attachment studies, not a medical atlas or FEM solver.
// Independent muscle meshes derived from H2 bone fields and H1 skin landmarks.
import {buildSkull,generateSkull} from './skull.js';
import {buildCranioface} from './cranioface.js';
import {fuseVolumes,auditSurface} from './volume-fusion.js';
export const TISSUE_RANGES={masseter:[.65,1.35,1],temporalis:[.65,1.35,1],cheek:[.65,1.35,1],mouth:[.65,1.35,1],orbit:[.65,1.35,1],forehead:[.65,1.35,1]};
export const TISSUE_LABELS={masseter:'Жевательная мышца',temporalis:'Височная мышца',cheek:'Скуловые и щёчные мышцы',mouth:'Мышцы губ и подбородка',orbit:'Круговая мышца глаза',forehead:'Лобная мышца'};
export function normalizeTissue(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid tissue recipe');
 for(const k of Object.keys(input))if(!Object.hasOwn(TISSUE_RANGES,k))throw Error('Unknown tissue '+k);
 return Object.fromEntries(Object.entries(TISSUE_RANGES).map(([k,[lo,hi,d]])=>{const v=input[k]??d;if(!Number.isFinite(v)||v<lo||v>hi)throw Error('Invalid tissue '+k);return [k,v];}));
}
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len=a=>Math.hypot(...a),unit=a=>mul(a,1/len(a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>add(a,mul(sub(b,a),t));
const lerp=(a,b,t)=>a+(b-a)*t;
// Find the first zero crossing on a line from outside a selected bone.
// The approximate SDF is used only for root finding, not true metric distance.
export function attachToBone(field,seed,direction,span){
 const d=unit(direction),outside=add(seed,mul(d,span));
 let a=outside,fa=field.distance(...a);
 if(fa<=0)throw Error('Attachment ray starts inside '+field.name);
 for(let i=1;i<=128;i++){
  const b=add(outside,mul(d,-2*span*i/128)),fb=field.distance(...b);
  if(fb<=0&&fa>0){
   let lo=a,hi=b;
   for(let j=0;j<20;j++){const m=mix(lo,hi,.5);if(field.distance(...m)>0)lo=m;else hi=m;}
   return mix(lo,hi,.5);
  }
  a=b;fa=fb;
 }
 throw Error('Attachment ray missed '+field.name);
}
// A continuous tapered fascicle with elliptical sections in a local frame.
// Smooth quadratic path, sampling independent of display mesh resolution.
function fascicle(name,a,b,c,normal,width,depth,scale){
 const pts=Array.from({length:13},(_,i)=>{const t=i/12;return add(add(mul(a,(1-t)**2),mul(b,2*t*(1-t))),mul(c,t*t));});
 const radii=pts.map((_,i)=>.24+.76*Math.sin(Math.PI*i/12)**.65);
 const segments=pts.slice(1).map((b,i)=>{
  const a=pts[i],d=sub(b,a),L=len(d),axis=unit(d),u=unit(cross(axis,normal)),v=cross(axis,u);
  return {a,axis,u,v,L,r0:radii[i],r1:radii[i+1]};
 });
 const pad=Math.max(width,depth)*scale*1.6;
 return {name,min:[0,1,2].map(k=>Math.min(...pts.map(p=>p[k]))-pad),max:[0,1,2].map(k=>Math.max(...pts.map(p=>p[k]))+pad),
 distance(x,y,z){let best=Infinity;const p=[x,y,z];for(const s of segments){
  const q=sub(p,s.a),ax=dot(q,s.axis),t=clamp(ax/s.L,0,1),r=lerp(s.r0,s.r1,t)*scale,w=width*r,h=depth*r;
  const d=(Math.hypot(dot(q,s.u)/w,dot(q,s.v)/h,(ax-t*s.L)/Math.min(w,h))-1)*Math.min(w,h);
  best=Math.min(best,d);
 }return best;}};
}
// Sphincters use a continuous oval ring, not disconnected spheres.
function sphincter(name,c,rx,ry,w,h,scale){
 const pad=Math.max(w,h)*scale*1.5;
 return {name,min:[c[0]-rx-pad,c[1]-ry-pad,c[2]-pad],max:[c[0]+rx+pad,c[1]+ry+pad,c[2]+pad],distance(x,y,z){
  x-=c[0];y-=c[1];z-=c[2];const t=Math.atan2(y/ry,x/rx);
  return (Math.hypot((x-rx*Math.cos(t))/(w*scale),(y-ry*Math.sin(t))/(w*scale),z/(h*scale))-1)*Math.min(w,h)*scale;
 }};
}
export function buildFacialTissue(r,input=r.tissue){
 const cfg=normalizeTissue(input),s=buildSkull(r),h=buildCranioface(r,r.face),S=r.scale,Y=r.parameters.height;
 const pt=a=>[a[0]*S,a[1]*S*Y,a[2]*S],a=s.anchors,items=[],links=[];
 const angle=s.recipe.skull.jawOpen*Math.PI/180,co=Math.cos(angle),si=Math.sin(angle),p=s.pivot;
 const rotate=q=>{const y=q[1]-p[1],z=q[2]-p[2];return [q[0],p[1]+co*y-si*z,p[2]+si*y+co*z];};
 const bind=(bone,seed,d)=>attachToBone(bone,seed,d,.16*S);
 const insert=(name,group,origin,mid,end,normal,w,d,originType,endType)=>{
  const target=endType==='mandible'?rotate(end):endType==='soft-lower'?mix(end,rotate(end),.72):endType==='soft-corner'?mix(end,rotate(end),.32):end;
  const control=add(mid,mul(sub(target,end),.45));
  items.push({name,group,volume:fascicle(name,origin,control,target,normal,w*S,d*S,cfg[group])});
  links.push({name,group,origin,insertion:target,restInsertion:end,originType,insertionType:endType,originResidual:originType==='upper'?Math.abs(s.upper.distance(...origin)):originType==='lower'?Math.abs(s.lower.distance(...origin)):null,
   restInsertionResidual:endType==='mandible'?Math.abs(s.lower.distance(...end)):null});
 };
 const upper=(q,d)=>bind(s.upper,q,d),lower=(q,d)=>bind(s.lower,q,d);
 const mouth=add(mix(h.anchors.mouth_L,h.anchors.mouth_R,.5),pt([0,0,.005]));
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R',x=v=>sign*v,lat=[sign,0,0],front=[0,0,1],P=(u,y,z)=>pt([x(u),y,z]);
  const eye=h.anchors[side+'_eye_center'],corner=add(h.anchors[side+'_mouth_corner'],pt([0,0,.004]));
  const arch=upper(P(.052,.124,.006),lat),gon=lower(a[side+'_jaw_angle'],lat);
  insert(side+'_masseter','masseter',arch,P(.064,.085,-.009),gon,lat,.012,.0055,'upper','mandible');
  // Three converging slips approximate the fan-shaped temporalis.
  const cor=lower(P(.048,.094,-.006),lat);
  for(const [i,y,z] of [[0,.168,.005],[1,.187,-.025],[2,.165,-.055]]){
   const o=upper(P(.052,y,z),lat);
   insert(side+'_temporalis_'+i,'temporalis',o,add(mix(o,cor,.5),P(.009,.005,0)),cor,lat,.008,.0035,'upper','mandible');
  }
  const cheek=upper(P(.046,.119,.032),front);
  insert(side+'_zygomaticus_major','cheek',cheek,P(.046,.097,.064),corner,front,.0048,.0028,'upper','soft-corner');
  const minor=upper(P(.035,.117,.034),front);
  insert(side+'_zygomaticus_minor','cheek',minor,P(.032,.096,.071),add(mouth,P(.018,.006,0)),front,.0035,.0025,'upper','soft');
  const maxilla=upper(P(.021,.101,.038),front);
  insert(side+'_levator_labii','mouth',maxilla,P(.022,.086,.076),add(mouth,P(.012,.006,0)),front,.004,.0025,'upper','soft');
  const buccal=upper(P(.031,.084,.013),lat);
  insert(side+'_buccinator','cheek',buccal,P(.047,.076,.044),corner,front,.010,.0035,'upper','soft-corner');
  const chin=lower(P(.022,.039,.045),front);
  // Lower-origin attachment follows the mandible.
  const o=rotate(chin),end=add(mouth,P(.014,-.006,0));
  insert(side+'_depressor_labii','mouth',o,add(mix(o,end,.5),P(.004,0,.006)),end,front,.0045,.0025,'lower-moving','soft-lower');
  const fr=upper(P(.026,.200,.025),front),brow=add(h.anchors[side+'_brow'],pt([0,.003,.004]));
  insert(side+'_frontalis','forehead',fr,add(mix(fr,brow,.5),P(.004,0,.008)),brow,front,.011,.0023,'upper','soft');
  const center=add(eye,pt([0,0,.011])),er=.012*r.parameters.eyeSize;
  items.push({name:side+'_orbicularis_oculi',group:'orbit',volume:sphincter(side+'_orbicularis_oculi',center,er*1.55*S,er*1.30*S*Y,.0035*S,.0025*S,cfg.orbit)});
 }
 const mc=mix(mouth,rotate(mouth),angle? .28:0);
 items.push({name:'orbicularis_oris',group:'mouth',volume:sphincter('orbicularis_oris',mc,.030*r.parameters.mouthWidth*S,.009*S*Y,.0035*S,.0032*S,cfg.mouth)});
 return {recipe:cfg,items,links,anchors:a,skull:s,skin:h.skin};
}
export function generateFacialTissue(r,input=r.tissue,{includeSkull=true}={}){
 const b=buildFacialTissue(r,input),segments=[],audits=[];
 for(const item of b.items){
  const m=fuseVolumes([item.volume],{resolution:44,blend:0});m.name=item.name;m.tissueGroup=item.group;segments.push(m);audits.push({name:m.name,...auditSurface(m)});
 }
 // Coverage audit of neutral H1 skin. Not a signed-distance thickness measure.
 // Positive field values identify samples beyond the old surface.
 let samples=0,outside=0;
 if(!b.skull.recipe.skull.jawOpen)for(const m of segments)for(let i=0;i<m.positions.length;i+=9){samples++;if(b.skin.distance(...m.positions.slice(i,i+3))>0)outside++;}
 const report={muscles:segments.length,attachments:b.links.length,skinSamples:samples,skinOutsideSamples:outside,skinFitted:false,physics:false};
 const bones=includeSkull?generateSkull(r):null;
 return {segments:includeSkull?[...bones.segments,...segments]:segments,audits:includeSkull?[...bones.audits,...audits]:audits,links:b.links,report,recipe:b.recipe,units:'metres',diagnosticOnly:true};
}
