// A5: assemble existing A2/A3/A4 geometry in one metric character coordinate system.
// Junctions overlap intentionally; separate detailed meshes retain independent resolution.
// This is static authoring geometry, not a welded skin, final UV layout or animated rig.
import {normalizeRecipe} from './recipe.js';
import {buildBodyVolumes,normalizeSurfaceSettings} from './anatomy-surface.js';
import {createHeadRecipe,normalizeHeadRecipe,generateHead} from './head.js';
import {createDigitRecipe,normalizeDigitRecipe,generateAppendage} from './appendages.js';
import {fuseVolumes,auditSurface} from './volume-fusion.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function createAssemblyDetails(){return {head:{...createHeadRecipe(),resolution:84},hand:{...createDigitRecipe('hand'),resolution:84},foot:{...createDigitRecipe('foot'),resolution:84}};}
export function normalizeAssemblyDetails(input={}){
 const d=createAssemblyDetails(),h=normalizeHeadRecipe(input.head??d.head),hand=normalizeDigitRecipe(input.hand??d.hand),foot=normalizeDigitRecipe(input.foot??d.foot);
 if(hand.kind!=='hand'||foot.kind!=='foot')throw Error('Wrong detailed module kind');
 // Local standalone scale is normalized; the body recipe owns global dimensions.
 return {head:{...h,scale:1},hand:{...hand,scale:1,side:'R'},foot:{...foot,scale:1,side:'R'}};
}
function bounds(meshes){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const m of meshes)for(let i=0;i<m.positions.length;i++){const j=i%3;min[j]=Math.min(min[j],m.positions[i]);max[j]=Math.max(max[j],m.positions[i]);}
 return {min,max};
}
function mapMesh(mesh,name,transform){
 const positions=[];for(let i=0;i<mesh.positions.length;i+=3)positions.push(...transform(mesh.positions.slice(i,i+3)));
 return {...mesh,name,positions,indices:mesh.indices.slice(),uv:mesh.uv.slice()};
}
export function generateAssembly(recipe,settings={},detailInput={}){
 const r=normalizeRecipe(recipe),s=normalizeSurfaceSettings(settings),d=normalizeAssemblyDetails(detailInput),H=r.anatomy.height,p=r.anatomy;
 const {base,volumes}=buildBodyVolumes(r,{terminalDetails:true}),anchors={...base.anchors},segments=[];
 const core=fuseVolumes(volumes,{resolution:s.resolution,blend:H*s.blend});core.name='body_core';segments.push(core);
 return attachExtremities(p,s,d,anchors,segments);
}
export function attachExtremities(p,s,d,anchors,segments,options={}){
 const H=p.height,attachments=[];
 function attach(name,model,origin,target,transform){
  for(const m of model.segments)segments.push(mapMesh(m,name==='head'?m.name:name,transform));
  for(const [k,v] of Object.entries(model.anchors))anchors[name+'_'+k]=transform(v);
  const mapped=transform(origin),error=Math.hypot(...sub(mapped,target));
  attachments.push({name,origin:mapped,target:target.slice(),error});
 }
 const h=options.head??generateHead(d.head),o=h.anchors.neck_attachment,target=anchors.neck,scale=(H-target[1])/(bounds(h.segments).max[1]-o[1]);
 attach('head',h,o,target,q=>q.map((v,i)=>target[i]+(v-o[i])*scale));
 for(const side of ['L','R']){
  const wrist=anchors[side+'_wrist'],elbow=anchors[side+'_elbow'];
  const h=options.hands?.[side]??generateAppendage({...d.hand,side},options.claw),o=h.anchors.attachment;
  const scale=H*.103*p.hand/(options.handSpan??(bounds(h.segments).max[1]-o[1]));
  attach(side+'_hand',h,o,wrist,handTransform(wrist,elbow,scale,o));
  // Local foot generator's hallux is on signed X; swap side so hallux points medially.
  const f=options.feet?.[side]??generateAppendage({...d.foot,side:side==='L'?'R':'L'}),fo=f.anchors.attachment,ankle=anchors[side+'_ankle'],b=bounds(f.segments);
  const xy=ankle[1]/(fo[1]-b.min[1]),sz=H*.135*p.foot/(b.max[2]-b.min[2]);
  attach(side+'_foot',f,fo,ankle,q=>[ankle[0]+(q[0]-fo[0])*sz,ankle[1]+(q[1]-fo[1])*xy,ankle[2]+(q[2]-fo[2])*sz]);
 }
 const audits=segments.map(m=>({name:m.name,...auditSurface(m)})),b=bounds(segments);
 return {segments,anchors,attachments,details:d,surfaceSettings:s,audits,bounds:b,units:'metres',topology:'aligned-modular-assembly',rigged:false,welded:false};
}

export function handTransform(wrist,elbow,scale,o){
  const y=unit(sub(wrist,elbow)),x=unit(cross(y,[0,0,1])),z=cross(x,y);
  return q=>wrist.map((v,i)=>v+scale*(x[i]*(q[0]-o[0])+y[i]*(q[1]-o[1])+z[i]*(q[2]-o[2])));
}
