// NEO Skull Builder H2. Original procedural anatomy study, metric +Y up, +Z front.
// Not a scan or medical model. Bone regions are individually editable envelopes;
// no sutures, internal trabecular detail or simulated occlusion.
import {ellipsoidVolume,taperedCapsule} from './appendages.js';
import {unionVolumes,subtractVolumes} from './volume-csg.js';
import {fuseVolumes,auditSurface} from './volume-fusion.js';
export const SKULL_RANGES={vaultWidth:[.85,1.15,1],vaultDepth:[.85,1.15,1],archWidth:[.85,1.15,1],jawWidth:[.85,1.15,1],ramusHeight:[.85,1.15,1],chinProjection:[.8,1.2,1],orbitSize:[.85,1.15,1],nasalWidth:[.8,1.2,1],dentalWidth:[.85,1.15,1],dentalDepth:[.85,1.15,1],jawOpen:[0,.48,0]};
export const SKULL_LABELS={vaultWidth:'Ширина черепной коробки',vaultDepth:'Глубина черепной коробки',archWidth:'Ширина скуловой дуги',jawWidth:'Ширина нижней челюсти',ramusHeight:'Высота ветви челюсти',chinProjection:'Выступ подбородка',orbitSize:'Размер костных глазниц',nasalWidth:'Ширина носового отверстия',dentalWidth:'Ширина зубной дуги',dentalDepth:'Глубина зубной дуги',jawOpen:'Раскрытие челюсти, рад'};
export function normalizeSkull(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid skull recipe');
 for(const k of Object.keys(input))if(!Object.hasOwn(SKULL_RANGES,k))throw Error('Unknown skull parameter '+k);
 return Object.fromEntries(Object.entries(SKULL_RANGES).map(([k,[lo,hi,def]])=>{
  const v=input[k]??def;if(!Number.isFinite(v)||v<lo||v>hi)throw Error('Invalid skull parameter '+k);return [k,v];
 }));
}
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const norm=a=>Math.hypot(...a);
const unit=a=>a.map(v=>v/norm(a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Oriented elliptical swept bone section, with a round cap and independent
// thickness in the two transverse axes. Segment union produces curved arches.
function segment(name,a,b,rx,rz){
 const d=unit(sub(b,a)),L=norm(sub(b,a)),ref=Math.abs(d[1])>.9?[0,0,1]:[0,1,0];
 const u=unit(cross(d,ref)),v=cross(d,u),r=Math.max(rx,rz);
 return {name,min:a.map((x,i)=>Math.min(x,b[i])-r),max:a.map((x,i)=>Math.max(x,b[i])+r),distance(x,y,z){
  const q=[x-a[0],y-a[1],z-a[2]],t=dot(q,d),c=Math.max(0,Math.min(L,t));
  return (Math.hypot(dot(q,u)/rx,dot(q,v)/rz,(t-c)/Math.min(rx,rz))-1)*Math.min(rx,rz);
 }};
}
export function skullFields(r,input={},face={}){
 const q=normalizeSkull(input),p=r.parameters,S=r.scale,Y=p.height;
 const sx=x=>x*S,pt=a=>[sx(a[0]),sx(a[1])*Y,sx(a[2])];
 const e=(name,c,v)=>ellipsoidVolume(pt(c),pt(v),name);
 const beam=(name,a,b,w,h)=>segment(name,pt(a),pt(b),sx(w),sx(h));
 const join=(v,name,k=.002)=>unionVolumes(v,k*S,name);
 const cut=(v,cs,name)=>subtractVolumes(v,cs,.00065*S,name);
 const path=(name,pts,w,h)=>join(pts.slice(1).map((b,i)=>beam(name+i,pts[i],b,w,h)),name,.0015);
 const W=p.craniumWidth*q.vaultWidth,D=p.craniumDepth*q.vaultDepth,V=face.vault??1;
 const A=q.archWidth*(face.zygoma??1)*p.craniumWidth,J=q.jawWidth*p.jawWidth*(face.jawAngle??1);
 const O=q.orbitSize*p.eyeSize,N=q.nasalWidth*p.noseWidth;
 const neck=[0,0,-.015],axisY=.103,axisZ=-.025*D;
 const condyleY=.103+(q.ramusHeight-1)*.025;
 // Upper arch independent of lower jaw width: 14 teeth per arch; no wisdom teeth.
 const upperW=.037*q.dentalWidth,upperD=.069*q.dentalDepth;
 const upperArch=t=>[upperW*Math.sin(t),.046, -.008+upperD*Math.cos(t)];
 const lowerArch=t=>[upperW*.91*Math.sin(t),.033, -.008+upperD*.94*Math.cos(t)];
 const parts=[],teeth=[],anchors={neck_attachment:pt(neck)};
 const bone=(name,v,group='upper')=>parts.push({name,volume:v,group});
 const mark=(n,v)=>anchors[n]=pt(v);
 // Vault and frontal plate; separate named regions. The vault is solid, not
 // a hollow cranial cavity. Major external openings are carved in the face.
 const vault=e('cranial_vault',[0,.151,-.025*D],[.069*W,.087*V,.091*D]);
 const facePlate=e('frontal_plate',[0,.163,.025],[.061*W,.054,.045]);
 const frontal=join([vault,facePlate],'neurocranium',.007);
 const orbitCuts=[],nasalCuts=[];
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R',x=v=>sign*v,ex=.033*p.eyeSpacing;
  const orbital=[x(ex),.133,.054];
  orbitCuts.push(e(side+'_orbit',orbital,[.023*O,.021*O,.047]));
  mark(side+'_orbit',orbital);
  const zy=[x(.049*A),.108,.039],root=[x(.060*W),.116,-.037*D],archMid=[x(.071*A),.113,-.002];
  const cheek=join([e(side+'_zygomatic_body',zy,[.020,.016,.026]),beam(side+'_lateral_rim',[x(.048*A),.119,.043],[x(.050*W),.156,.027],.010,.012),path(side+'_arch',[zy,[x(.065*A),.112,.021],archMid,root],.006,.008)],side+'_zygomatic',.003);
  bone(side+'_zygomatic',cut(cheek,[orbitCuts.at(-1)],side+'_zygomatic'));
  mark(side+'_zygomatic',zy);mark(side+'_arch',archMid);
  const maxilla=join([e(side+'_maxillary_body',[x(.022),.080,.031],[.025,.031,.035]),e(side+'_infraorbital',[x(.032),.110,.031],[.023,.012,.029]),beam(side+'_frontal_process',[x(.012*N),.092,.044],[x(.015*N),.145,.044],.009,.012)],side+'_maxilla',.004);
  const aperture=e('nasal_aperture',[0,.101,.063],[.014*N,.027,.039]);
  nasalCuts.push(aperture);
  bone(side+'_maxilla',cut(maxilla,[aperture,orbitCuts.at(-1)],side+'_maxilla'));
  bone(side+'_nasal',beam(side+'_nasal',[x(.006*N),.142,.050],[x(.007*N),.119,.062],.005,.006));
  // Temporal articular surface and mastoid process join the vault.
  bone(side+'_temporal',join([e(side+'_temporal',[x(.051*W),.114,-.042*D],[.019,.032,.030]),e(side+'_mastoid',[x(.047*W),.089,-.052*D],[.010,.017,.013])],side+'_temporal',.003));
  mark(side+'_condyle',[x(.048*J),condyleY,axisZ]);
 }
 bone('neurocranium',cut(frontal,orbitCuts,'neurocranium'));
 // Hard palate and upper alveolar ridge. The curve is open posteriorly,
 // and the tooth centers are generated on the same curve.
 const curve=fn=>Array.from({length:25},(_,i)=>fn(-1.48+2.96*i/24));
 bone('upper_alveolar',path('upper_alveolar',curve(upperArch),.007,.008));
 bone('hard_palate',e('hard_palate',[0,.054,.024],[.032*q.dentalWidth,.006,.035*q.dentalDepth]));
 const lower=[path('mandibular_body',curve(t=>{const a=lowerArch(t);return [a[0]*J,.016,a[2]+.003*(q.chinProjection-1)];}),.010,.011)];
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R',x=v=>sign*v;
  const posterior=[x(.034*J),.016,-.002],gonion=[x(.044*J),.024,-.027*D],condyle=[x(.048*J),condyleY,axisZ];
  const ramus=join([beam(side+'_ramus',gonion,condyle,.010,.015),e(side+'_condylar_head',condyle,[.011,.008,.007]),beam(side+'_coronoid',[x(.043*J),.053,-.017],[x(.044*J),condyleY-.008,-.004],.007,.010)],side+'_ramus',.003);
  lower.push(beam(side+'_body',posterior,gonion,.010,.011),ramus);mark(side+'_gonion',gonion);
 }
 lower.push(e('symphysis',[0,.018,.052*q.chinProjection],[.021,.015,.013]));
 // Lower alveolar support shares the mandibular body and carries lower teeth.
 lower.push(path('lower_alveolar',curve(t=>{const a=lowerArch(t);return [a[0]*J,a[1]-.006,a[2]];}),.006,.008));
 bone('mandible',join(lower,'mandible',.003),'lower');
 // Crowns are four size families. Separate smooth crown + short root meshes,
 // arranged along the arch tangent. These are stylized dental models.
 for(const lowerRow of [false,true])for(const sign of [-1,1])for(let i=0;i<7;i++){
  const t=sign*(.09+i*.215),fn=lowerRow?lowerArch:upperArch;
  const c=fn(t);if(lowerRow)c[0]*=J;
  const dx=(lowerRow?.91*J:1)*upperW*Math.cos(t),dz=-(lowerRow?.94:1)*upperD*Math.sin(t);
  const tangent=unit([dx,0,dz]),normal=[-tangent[2],0,tangent[0]];
  const family=i<2?'incisor':i===2?'canine':i<5?'premolar':'molar';
  const w=[.0031,.0030,.0036,.0039,.0040,.0045,.0045][i]*q.dentalWidth;
  const depth=family==='incisor'?.0028:family==='canine'?.0034:family==='premolar'?.0042:.0048;
  const h=family==='canine'?.0060:family==='incisor'?.0052:.0044;
  const dir=lowerRow?1:-1,center=[c[0],c[1]+dir*h*.62,c[2]];
  const toothName=(lowerRow?'lower':'upper')+'_'+(sign<0?'L':'R')+'_'+i+'_'+family;
  // Superelliptic crown with blunted incisal edges, cusp bias and root.
  const a=pt(center),rad=[sx(w),sx(h)*Y,sx(depth)],pad=Math.max(...rad)*1.5;
  const crown={name:toothName,min:a.map(v=>v-pad),max:a.map(v=>v+pad),distance(x,y,z){
    const u=((x-a[0])*tangent[0]+(z-a[2])*tangent[2])/rad[0],v=((x-a[0])*normal[0]+(z-a[2])*normal[2])/rad[2],yy=(y-a[1])/rad[1];
    const power=family==='incisor'?3.3:family==='canine'?2:2.7;
    const k=1-.15*Math.max(0,dir*yy);
    return ((Math.abs(u/k)**power+Math.abs(v/k)**power+Math.abs(yy)**power)**(1/power)-1)*Math.min(...rad);
  }};
  const root=e(toothName+'_root',[c[0],c[1]-dir*.0035,c[2]],[w*.67,.006,depth*.7]);
  teeth.push({name:toothName,volume:join([crown,root],toothName,.0006),group:lowerRow?'lower':'upper',family,center:a});
 }
 return {parts,teeth,anchors,pivot:pt([0,condyleY,axisZ]),recipe:q};
}
function rotateLower(p,axis,theta){
 if(!theta)return p;
 const c=Math.cos(theta),s=Math.sin(theta),out=p.slice();
 for(let i=0;i<out.length;i+=3){const y=p[i+1]-axis[1],z=p[i+2]-axis[2];out[i+1]=axis[1]+c*y-s*z;out[i+2]=axis[2]+s*y+c*z;}
 return out;
}
export function generateSkull(r,input={},face={}){
 const f=skullFields(r,input,face),segments=[],audits=[];
 for(const part of [...f.parts,...f.teeth]){
  const res=part.family?30:part.name==='neurocranium'?112:part.name==='mandible'?100:64;
  let m=fuseVolumes([part.volume],{resolution:res<32?32:res,blend:0});
  m.name=part.name;m.boneGroup=part.group;
  if(part.group==='lower')m.positions=rotateLower(m.positions,f.pivot,f.recipe.jawOpen);
  const a=auditSurface(m);audits.push({name:m.name,...a});segments.push(m);
 }
 return {segments,audits,anchors:f.anchors,pivot:f.pivot,recipe:f.recipe,teeth:f.teeth.map(({name,group,family,center})=>({name,group,family,center})),diagnosticOnly:true,units:'metres'};
}
