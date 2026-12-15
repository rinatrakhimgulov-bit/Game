import {generateAnatomy} from './anatomy.js';
import {normalizeRecipe} from './recipe.js';
import {compileSweep,sphereVolume,fuseVolumes,auditSurface} from './volume-fusion.js';
export function normalizeSurfaceSettings(s={}){
 const resolution=s.resolution??84,blend=s.blend??.008;
 if(![56,84,112].includes(resolution)||!Number.isFinite(blend)||blend<0||blend>.018)throw Error('Недопустимые параметры поверхности');
 return {resolution,blend};
}
export function buildBodyVolumes(recipe,{terminalDetails=false}={}){
 const r=normalizeRecipe(recipe),base=generateAnatomy(r),p=r.anatomy,H=p.height,a=base.anchors;
 const volumes=base.segments.filter(m=>!terminalDetails||!(/^(head|[LR]_(hand|foot))$/.test(m.name))).map(m=>compileSweep(m));
 // Explicit bridges solve gaps between authored primitive segments. Joint radii are
 // proportional to the generated anatomy, never to a particular character asset.
 for(const side of ['L','R']){
  const sh=a[side+'_shoulder'],el=a[side+'_elbow'],wr=a[side+'_wrist'],hp=a[side+'_hip'],kn=a[side+'_knee'],an=a[side+'_ankle'];
  volumes.push(sphereVolume(sh,H*.038*p.armBulk,side+'_shoulder'));
  const torsoEdge=H*p.shoulder*.47*p.mass;
  // Bridge from actual interior of the upper torso to the shoulder landmark.
  const inside=[Math.sign(sh[0])*Math.min(torsoEdge*.6,Math.abs(sh[0])*.65),sh[1]-H*.025,0];
  const distance=Math.hypot(...sh.map((v,k)=>v-inside[k])),radius=H*.029*Math.max(.7,p.armBulk),count=Math.max(2,Math.ceil(distance/radius));
  for(let i=0;i<=count;i++)volumes.push(sphereVolume(inside.map((v,k)=>v+(sh[k]-v)*i/count),radius,side+'_shoulder_bridge'));
  volumes.push(sphereVolume(el,H*.027*p.armBulk,side+'_elbow'),sphereVolume(wr,H*.018*p.hand,side+'_wrist'));
  volumes.push(sphereVolume(hp,H*.045*p.legBulk,side+'_hip'),sphereVolume(kn,H*.033*p.legBulk,side+'_knee'),sphereVolume(an,H*.026*Math.max(.75,p.foot),side+'_ankle'));
 }
 volumes.push(sphereVolume(a.neck,H*.028*p.neck,'neck_join'));
 return {base,volumes};
}
export function generateSurface(recipe,settings={}){
 const r=normalizeRecipe(recipe),s=normalizeSurfaceSettings(settings),{base,volumes}=buildBodyVolumes(r),H=r.anatomy.height;
 const surface=fuseVolumes(volumes,{resolution:s.resolution,blend:H*s.blend});
 const audit=auditSurface(surface);
 return {...base,segments:[surface],topology:'implicit-fused-surface',audit,surfaceSettings:s};
}
