// NEO H2: procedural skull construction in the H1 metric head frame.
// Original simplified game anatomy, not scanned or medically validated.
// Anatomical regions are independently authored; upper skull is fused for display.
import {ellipsoidVolume,taperedCapsule} from './appendages.js';
import {unionVolumes,subtractVolumes} from './volume-csg.js';
import {fuseVolumes,auditSurface} from './volume-fusion.js';
import {normalizeFace,buildCranioface,loft} from './cranioface.js';
export const SKULL_RANGES={archWidth:[.85,1.15,1],archDepth:[.85,1.15,1],orbitSize:[.9,1.12,1],ramusWidth:[.85,1.2,1],jawOpen:[0,32,0],fang:[0,1,0]};
export const SKULL_LABELS={archWidth:'Ширина зубной дуги',archDepth:'Глубина зубной дуги',orbitSize:'Размер костных глазниц',ramusWidth:'Ширина ветви челюсти',jawOpen:'Открытие челюсти, °',fang:'Удлинение клыков'};
export function normalizeSkull(input={}){
 if(!input||Array.isArray(input)||typeof input!=='object')throw Error('Invalid skull recipe');
 for(const k of Object.keys(input))if(!Object.hasOwn(SKULL_RANGES,k))throw Error('Unknown skull parameter '+k);
 return Object.fromEntries(Object.entries(SKULL_RANGES).map(([k,[lo,hi,def]])=>{const v=input[k]??def;if(!Number.isFinite(v)||v<lo||v>hi)throw Error('Invalid skull parameter '+k);return [k,v];}));
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
const norm=a=>Math.hypot(...a);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
// Elliptical sweep along an anatomical path, with vertical and horizontal radii.
// End caps are rounded. Used by arches and jaw body instead of spherical beads.
function rail(name,points,widths,heights){
 const pad=Math.max(...widths,...heights),min=[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))-pad),max=[0,1,2].map(k=>Math.max(...points.map(p=>p[k]))+pad);
 const links=points.slice(1).map((b,i)=>{const a=points[i],d=sub(b,a),l2=d.reduce((s,v)=>s+v*v,0),h=Math.hypot(d[0],d[2])||1;return {a,d,l2,n:[-d[2]/h,0,d[0]/h],w0:widths[i],w1:widths[i+1],h0:heights[i],h1:heights[i+1]};});
 return {name,min,max,distance(x,y,z){let best=Infinity;
  for(const l of links){const a=x-l.a[0],b=y-l.a[1],c=z-l.a[2],t=clamp((a*l.d[0]+b*l.d[1]+c*l.d[2])/l.l2,0,1),u=a-l.d[0]*t,v=b-l.d[1]*t,w=c-l.d[2]*t;
   const rx=lerp(l.w0,l.w1,t),ry=lerp(l.h0,l.h1,t);const side=u*l.n[0]+w*l.n[2],along=Math.sqrt(Math.max(0,u*u+w*w-side*side));
   best=Math.min(best,(Math.hypot(side/rx,v/ry,along/rx)-1)*Math.min(rx,ry));
  }return best;}};
}
// Rotated crown: tangent width, buccolingual depth and height are independent.
function crown(name,c,tan,radii,power){
 const n=[-tan[1],tan[0]],pad=Math.max(...radii);
 return {name,min:c.map(v=>v-pad),max:c.map(v=>v+pad),distance(x,y,z){x-=c[0];y-=c[1];z-=c[2];const u=Math.abs((x*tan[0]+z*tan[1])/radii[0]),v=Math.abs(y/radii[1]),w=Math.abs((x*n[0]+z*n[1])/radii[2]);return ((u**power+v**power+w**power)**(1/power)-1)*Math.min(...radii);}};
}
export function buildSkull(r,input=r.skull){
 const p=r.parameters,q=normalizeFace(r.face),s=normalizeSkull(input),S=r.scale,Y=p.height,W=p.craniumWidth,D=p.craniumDepth,J=p.jawWidth*q.jawAngle;
 const frame=buildCranioface(r,q),pt=a=>[a[0]*S,a[1]*S*Y,a[2]*S],ell=(n,c,rad)=>ellipsoidVolume(pt(c),pt(rad),n);
 const arch=(t,lower=false)=>[(.031*s.archWidth*(lower?.94:1))*Math.sin(t),0,.020+.039*s.archDepth*Math.cos(t)-(lower?.0015:0)];
 const ring=(name,y,lower,w,h)=>{const W=.031*s.archWidth*(lower?.94:1),D=.039*s.archDepth,Z=.020-(lower?.0015:0),pad=Math.max(w,h)*1.4;
  return {name,min:pt([-W-pad,y-pad,Z-D*.38-pad]),max:pt([W+pad,y+pad,Z+D+pad]),distance(x,yy,z){
   x/=S;yy/=S*Y;z/=S;const t=clamp(Math.atan2(x/W,(z-Z)/D),-1.95,1.95),a=arch(t,lower),ch=Math.max(0,Math.cos(t));
   const cy=y-(lower?.002*ch:0),height=h*(lower?1+.24*ch:1);
   return (Math.hypot((x-a[0])/w,(z-a[2])/w,(yy-cy)/height)-1)*Math.min(w*S,height*S*Y);
  }};
 };
 const regions=[],cutters=[],mand=[],teeth=[],anchors={...frame.anchors};
 const add=(n,c,rad)=>regions.push(ell(n,c,rad)),cut=(n,c,rad)=>cutters.push(ell(n,c,rad));
 const vaultY=y=>y>.16?.16+(y-.16)*q.vault:y;
 const cranialRows=[[.081,.002,-.046,-.040],[.087,.024,-.065,-.010],[.099,.044,-.078,.009],[.117,.051,-.085,.035],[.133,.059,-.089,.051],[.151,.066,-.092,.058],[.170,.067,-.091,.058],[.190,.062,-.083,.055],[.209,.051,-.070,.045],[.227,.030,-.050,.024],[.239,.0008,-.021,-.019]];
 regions.push(loft(cranialRows.map(([y,w,b,f])=>[vaultY(y)*S*Y,w*W*q.temple*S,b*D*S,f*q.forehead*S]),q.planes*.22,'cranial_vault_frontal_occipital'));
 add('sphenoid_base',[0,.120,-.012],[.047*W,.021,.037]);
 add('occipital_base',[0,.100,-.052*D],[.040*W,.022,.035*D]);
 cut('foramen_magnum',[0,.080,-.045*D],[.014,.016,.018]);
 add('nasal_bridge',[0,.142,.046],[.009,.014,.013]);
 const faceRows=[[.068,.022,.005,.044],[.076,.034,-.003,.061],[.090,.038,-.006,.061],[.105,.046,-.007,.056],[.119,.043,-.004,.048],[.132,.025,.005,.049],[.142,.012,.014,.050],[.150,.005,.030,.041]];
 regions.push(loft(faceRows.map(([y,w,b,f])=>[y*S*Y,w*W*S,b*S,f*S]),.32,'maxillary_plate'));
 regions.push(ring('upper_alveolar_arch',.076,false,.0068,.0075));
 add('hard_palate',[0,.078,.024],[.030*s.archWidth,.007,.036*s.archDepth]);
 mand.push(ring('mandibular_body',.041,true,.0078,.010));
 mand.push(ell('chin_symphysis',[0,.031,.020+.035*s.archDepth],[.020*p.chin,.010,.010]));
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R',x=v=>sign*v;
  const eye=frame.anchors[side+'_eye_center'].map((v,i)=>v/(i===1?S*Y:S));
  const c=[x(.049*J),.101,-.029],g=[x(.049*J),.048,-.022];
  anchors[side+'_tmj']=pt(c);anchors[side+'_jaw_angle']=pt(g);
  add(side+'_temporal',[x(.047*W),.132,-.034],[.015,.019,.027]);
  add(side+'_articular_eminence',[x(.049*J),.116,-.024],[.012,.013,.018]);
  cut(side+'_mandibular_fossa',[x(.049*J),.101,-.029],[.011,.010,.009]);
  add(side+'_supraorbital',[x(.033),.157,.041],[.026,.010*q.browRidge,.019]);
  add(side+'_zygomatic',[x(.046*W*q.zygoma),.122,.027],[.016,.016,.023]);
  const ap=[pt([x(.045*W*q.zygoma),.121,.035]),pt([x(.060*W*q.zygoma),.125,.012]),pt([x(.061*W),.125,-.018]),pt([x(.054*W),.128,-.043])];
  regions.push(rail(side+'_zygomatic_arch',ap,[.007,.005,.0045,.007].map(v=>v*S),[.010,.006,.005,.008].map(v=>v*S*Y)));
  cut(side+'_orbit',[eye[0],eye[1]+.001,eye[2]+.014],[.022*s.orbitSize,.0215*s.orbitSize,.040]);
  cut(side+'_temporal_fossa',[x(.058*W),.100,-.005],[.016,.016,.025]);
  const tail=arch(sign*1.95,true);tail[1]=.040;
  mand.push(rail(side+'_body_to_angle',[pt(tail),pt([x(.041*J),.041,-.005]),pt(g)],[.008,.0075,.008].map(v=>v*S),[.010,.011,.011].map(v=>v*S*Y)));
  // Broad thin ramus plate, posterior condyle and anterior coronoid process.
  mand.push(ell(side+'_ramus',[x(.048*J),.072,-.021],[.0065*s.ramusWidth,.028,.015*s.ramusWidth]));
  mand.push(ell(side+'_condyle',c,[.010,.008,.008]),ell(side+'_coronoid',[x(.048*J),.097,-.006],[.006,.013,.008]));
 }
 const nasalRows=[[.093,.001,.039,.084],[.099,.010,.024,.094],[.108,.014,.018,.100],[.119,.012,.021,.100],[.130,.008,.027,.095],[.139,.004,.040,.085],[.143,.001,.052,.074]];
 cutters.push(loft(nasalRows.map(([y,w,b,f])=>[y*S*Y,w*S,b*S,f*S]),.3,'piriform_aperture'));
 const upper=subtractVolumes(unionVolumes(regions,.005*S,'upper_skull'),cutters,.0007*S,'upper_skull');
 const lower=unionVolumes(mand,.0045*S,'mandible');
 const angles=[.125,.365,.60,.84,1.08,1.34,1.64],types=['central','lateral','canine','premolar1','premolar2','molar1','molar2'];
 for(const isLower of [false,true])for(const sign of [-1,1]){
  for(let i=0;i<angles.length;i++){
   const t=angles[i]*sign,c=arch(t,isLower),a=arch(t-.001,isLower),b=arch(t+.001,isLower),v=sub(b,a),l=Math.hypot(v[0],v[2]);
   const tangent=[v[0]/l,v[2]/l];
   const gap=Math.min(...[i>0?angles[i-1]:-angles[0],i<6?angles[i+1]:1.94].map(t2=>norm(sub(c,arch(t2*sign,isLower)))));
   const half=gap*.43,depth=i<2?.0033:i===2?.0038:i<5?.0042:.005;
   const fang=i===2?.006*s.fang:0,y=isLower?.0555:.0655,vertical=.0048+fang*.5;
   c[1]=y+(isLower?1:-1)*fang*.5;
   const name=(isLower?'lower':'upper')+'_'+(sign<0?'L':'R')+'_'+types[i];
   const center=pt(c);const root=ell(name+'_root',[c[0],isLower?.046:.076,c[2]],[half*.62,.007,depth*.7]);
   const tooth=crown(name,center,tangent,[half*S,vertical*S*Y,depth*S],i===2?2:3.1);
   // Connect the visible crown and root through an intermediate neck.
   const neck=ell(name+'_neck',[c[0],isLower?.051:.071,c[2]],[half*.80,.0045,depth*.82]);
   teeth.push({name,lower:isLower,center,radius:half*S,volume:unionVolumes([tooth,neck,root],.0006*S,name)});anchors[name+'_center']=center;
  }
 }
 const pivot=pt([0,.101,-.029]);anchors.skull_jaw_pivot=pivot;
 return {recipe:{...r,skull:s},regions,mandibleRegions:mand,upper,lower,teeth,anchors,pivot,units:'metres'};
}
export function generateSkull(r,input=r.skull){
 const b=buildSkull(r,input),s=b.recipe.skull,segments=[];
 function make(v,resolution){const m=fuseVolumes([v],{resolution,blend:0});m.name=v.name;return m;}
 segments.push(make(b.upper,Math.max(112,r.resolution)),make(b.lower,Math.max(84,r.resolution)));
 for(const t of b.teeth)segments.push(make(t.volume,32));
 const angle=s.jawOpen*Math.PI/180,co=Math.cos(angle),si=Math.sin(angle),p=b.pivot;
 const rotate=q=>{const y=q[1]-p[1],z=q[2]-p[2];return [q[0],p[1]+co*y-si*z,p[2]+si*y+co*z];};
 if(angle){for(const m of segments.filter(m=>m.name==='mandible'||m.name.startsWith('lower_')))for(let i=0;i<m.positions.length;i+=3){const q=rotate(m.positions.slice(i,i+3));m.positions[i]=q[0];m.positions[i+1]=q[1];m.positions[i+2]=q[2];}for(const k of Object.keys(b.anchors))if(k.startsWith('lower_')||k.endsWith('_jaw_angle'))b.anchors[k]=rotate(b.anchors[k]);}
 const audits=segments.map(m=>({name:m.name,...auditSurface(m)}));
 return {recipe:b.recipe,segments,audits,anchors:b.anchors,units:'metres',regions:b.regions.map(v=>v.name),mandibleRegions:b.mandibleRegions.map(v=>v.name),diagnosticOnly:true,rigged:false};
}
