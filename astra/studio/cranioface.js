// NEO Head & Face Studio H1: metric craniofacial form, original procedural geometry.
// Anatomical landmarks are approximate. Diagnostic bones are solid envelopes,
// not a medically complete skull. No facial animation or teeth in H1.
import {ellipsoidVolume,taperedCapsule} from './appendages.js';
import {unionVolumes,subtractVolumes} from './volume-csg.js';
import {fuseVolumes,auditSurface} from './volume-fusion.js';
import {generateSkull} from './skull.js';
export const FACE_RANGES={
 enabled:[0,1,0],vault:[.85,1.15,1],forehead:[.8,1.2,1],temple:[.8,1.15,1],
 zygoma:[.8,1.2,1],jawAngle:[.8,1.2,1],chinDepth:[.7,1.25,1],
 orbitalDepth:[.8,1.2,1],lidOpening:[.75,1.15,1],browRidge:[.7,1.3,1],
 bridge:[.75,1.25,1],nasalTip:[.75,1.25,1],ala:[.8,1.2,1],
 muzzle:[.8,1.15,1],lipShape:[.75,1.25,1],cheekFat:[.7,1.25,1],
 masseter:[.75,1.2,1],earProjection:[.8,1.2,1],planes:[0,1,.45]
};
export const FACE_LABELS={enabled:'Новый анатомический профиль (1 = вкл.)',vault:'Высота свода черепа',forehead:'Наклон и выступ лба',temple:'Ширина висков',zygoma:'Скуловые дуги',jawAngle:'Угол и ширина челюсти',chinDepth:'Выступ подбородка',orbitalDepth:'Глубина глазниц',lidOpening:'Раскрытие век',browRidge:'Надбровные дуги',bridge:'Переносица',nasalTip:'Кончик носа',ala:'Крылья носа',muzzle:'Объём вокруг рта',lipShape:'Форма губ',cheekFat:'Мягкие ткани щёк',masseter:'Жевательная мышца',earProjection:'Выступ ушей',planes:'Художественная плоскостность'};
export function normalizeFace(input={}){
 if(!input||Array.isArray(input)||typeof input!=='object')throw Error('Invalid cranioface profile');
 for(const k of Object.keys(input))if(!Object.hasOwn(FACE_RANGES,k))throw Error('Unknown cranioface parameter '+k);
 return Object.fromEntries(Object.entries(FACE_RANGES).map(([k,[lo,hi,def]])=>{
  const v=input[k]??def;if(!Number.isFinite(v)||v<lo||v>hi||(k==='enabled'&&![0,1].includes(v)))throw Error('Invalid cranioface parameter '+k);
  return [k,v];
 }));
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
// Shape-preserving cubic Hermite derivatives. A continuous first derivative
// removes the artificial horizontal terraces of independent smoothsteps.
function slopes(xs,ys){
 const h=xs.slice(1).map((x,i)=>x-xs[i]),d=h.map((x,i)=>(ys[i+1]-ys[i])/x);
 const m=[d[0]];
 for(let i=1;i<ys.length-1;i++){
  const a=d[i-1],b=d[i];
  m.push(a*b<=0?0:3*(h[i]+h[i-1])/((2*h[i]+h[i-1])/a+(h[i]+2*h[i-1])/b));
 }
 m.push(d.at(-1));return m;
}
function curve(xs,ys){
 const m=slopes(xs,ys);
 return (i,t)=>{const h=xs[i+1]-xs[i],t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*m[i+1];};
}
// Continuous cross-section field: each row [height, halfwidth, rear, front].
// Smooth interpolation avoids disconnected ellipsoid lobes at jaw and forehead.
// Signed field is approximate, not an exact signed distance.
function loft(rows,planes,name){
 const min=[-Math.max(...rows.map(r=>r[1])),rows[0][0],Math.min(...rows.map(r=>r[2]))];
 const max=[-min[0],rows.at(-1)[0],Math.max(...rows.map(r=>r[3]))];
 const xs=rows.map(r=>r[0]),width=curve(xs,rows.map(r=>r[1]**2)),center=curve(xs,rows.map(r=>(r[2]+r[3])*.5)),depth2=curve(xs,rows.map(r=>((r[3]-r[2])*.5)**2));
 return {name,min,max,distance(x,y,z){
  const yy=clamp(y,min[1],max[1]);let i=0;
  while(i<rows.length-2&&yy>rows[i+1][0])i++;
  const t=(yy-xs[i])/(xs[i+1]-xs[i]);
  const w=Math.sqrt(Math.max(1e-10,width(i,t))),mid=center(i,t),depth=Math.sqrt(Math.max(1e-10,depth2(i,t))),exponent=2+planes*.65;
  const u=Math.abs(x/w),v=Math.abs((z-mid)/depth);
  const radial=((u**exponent+v**exponent)**(1/exponent)-1)*Math.min(w,depth);
  const cap=Math.max(min[1]-y,y-max[1]);
  return Math.hypot(Math.max(radial,0),Math.max(cap,0))+Math.min(Math.max(radial,cap),0);
 }};
}
export function buildCranioface(r,input){
 const q=normalizeFace(input),p=r.parameters,S=r.scale,Y=p.height;
 const sx=x=>x*S,sy=y=>y*S*Y,pt=a=>[sx(a[0]),sy(a[1]),sx(a[2])];
 const vol=(n,c,rad)=>ellipsoidVolume(pt(c),pt(rad),n);
 const beam=(n,a,b,x,y)=>taperedCapsule(pt(a),pt(b),sx(x),sx(y),n);
 const W=p.craniumWidth,D=p.craniumDepth,J=p.jawWidth*q.jawAngle;
 const vault=y=>y>.16?.16+(y-.16)*q.vault:y;
 const row=(y,w,b,f)=>[sy(vault(y)),sx(w),sx(b),sx(f)];
 // The reference frame is shared by the external skull envelope, skin,
 // facial muscle guides and orbital/mouth landmarks.
 const rows=[
 [-.018,.027,-.045,.012],[.002,.039,-.055,.033],
 [.023,.039*p.chin,-.062,.056*q.chinDepth],
 [.043,.052*J,-.069,.063*q.chinDepth],
 [.064,.058*J,-.077,.067*q.muzzle],
 [.087,.063*W,-.080*D,.070*q.muzzle],
 [.111,.070*W*q.zygoma,-.084*D,.068],
 [.139,.070*W*q.temple,-.086*D,.064],
 [.160,.069*W*q.temple,-.086*D,.067*q.forehead],
 [.182,.067*W,-.082*D,.066*q.forehead],
 [.204,.056*W,-.070*D,.055*q.forehead],
 [.225,.035*W,-.050*D,.036],
 [.244,.0008*W,-.006,-.004]
 ];
 const skinCore=loft(rows.map(x=>row(...x)),q.planes,'facial_envelope');
 const skullRows=rows.slice(4).map(([y,w,b,f])=>row(y,w*.88,b*.90,f*.85));
 const cranial=loft(skullRows,q.planes*.6,'cranial_vault');
 const skullPositive=[cranial],skullCuts=[],jaw=[],positive=[skinCore],cutters=[],eyes=[],anchors={},muscleVolumes=[];
 const add=(n,c,rad)=>positive.push(vol(n,c,rad));
 const cut=(n,c,rad)=>cutters.push(vol(n,c,rad));
 const mark=(n,v)=>anchors[n]=pt(v);
 const nx=.035*p.eyeSpacing,ey=.139,ez=.050+(1-q.orbitalDepth)*.018,er=.012*p.eyeSize;
 mark('neck_attachment',[0,0,-.015]);mark('chin',[0,.023,.056*q.chinDepth]);mark('vertex',[0,vault(.244),-.005]);
 mark('jaw_pivot',[0,.092,-.018]);mark('nasion',[0,.148,.064]);mark('subnasale',[0,.088,.083]);
 const mw=.029*p.mouthWidth,lipZ=.065*q.muzzle;
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R',x=v=>sign*v;
  const eye=[x(nx),ey,ez];
  const zyg=[x(.052*q.zygoma*W),.115,.037];
  const gon=[x(.044*J),.058,-.009],condyle=[x(.047*J),.094,-.017];
  mark(side+'_eye_center',eye);mark(side+'_zygoma',zyg);mark(side+'_gonion',gon);mark(side+'_condyle',condyle);
  mark(side+'_inner_canthus',[x(nx-er*.93),ey,ez+.009]);mark(side+'_outer_canthus',[x(nx+er*.93),ey,ez+.008]);
  mark(side+'_brow',[x(nx),.156,.064]);
  skullPositive.push(vol(side+'_zygomatic_bone',[zyg[0]*.91,zyg[1],zyg[2]-.009],[.014,.014,.025]));
  skullCuts.push(vol(side+'_bony_orbit',[x(nx),ey,ez+.010],[er*1.65,er*1.45,.035]));
  jaw.push(beam(side+'_ramus',condyle,gon,.012,.014),beam(side+'_mandible',gon,[x(.015*p.chin),.030,.038*q.chinDepth],.014,.012));
  // Broad muscle envelopes under the continuous surface, rather than exposed balls.
  const mass=vol(side+'_masseter',[x(.045*J),.079,.006],[.014*q.masseter,.030,.028]);
  const cheek=vol(side+'_buccal',[x(.039*W),.104,.031],[.022*q.cheekFat,.028,.031]);
  muscleVolumes.push(mass,cheek);
  positive.push(mass,cheek);
  add(side+'_malar',[zyg[0]*.90,zyg[1],zyg[2]-.006],[.019,.020,.030]);
  add(side+'_supraorbital',[x(nx),.157,.041],[.027,.011*q.browRidge,.034*p.brow]);
  // Socket opening starts within the orbital volume and extends through the
  // external surface; globe remains a separate mesh. No eyelid rig yet.
  cut(side+'_orbit',[x(nx),ey,ez+.018],[er*1.09,er*.69*q.lidOpening,.025]);
  eyes.push({name:side+'_eye',volume:vol(side+'_eye',eye,[er,er,er])});
  const ear=[x(.069*W*q.earProjection),.111,-.013];
  add(side+'_ear',ear,[.013*p.earSize,.030*p.earSize,.020*p.earSize]);
  cut(side+'_concha',[ear[0]+x(.006),.112,-.001],[.007*p.earSize,.016*p.earSize,.012*p.earSize]);mark(side+'_ear',ear);
  add(side+'_ala',[x(.010*p.noseWidth),.094,.074],[.010*p.noseWidth*q.ala,.009,.012]);
  mark(side+'_mouth_corner',[x(mw),.062,lipZ]);
  mark('mouth_'+side,[x(mw),.062,lipZ]);
 }
 add('nasal_bridge',[0,.124,.065],[.010*p.noseWidth,.028*p.noseLength,.014*p.noseProjection*q.bridge]);
 const tip=.073+.010*p.noseProjection*q.nasalTip;
 add('nasal_tip',[0,.099,tip],[.010*p.noseWidth,.011,.013*p.noseProjection*q.nasalTip]);mark('nose_tip',[0,.099,tip+.015*p.noseProjection*q.nasalTip]);
 add('orbicularis_muzzle',[0,.061,lipZ-.008],[mw*1.12,.021,.015]);
 add('upper_lip',[0,.067,lipZ+.004],[mw,.006*p.lipVolume*q.lipShape,.011]);
 add('lower_lip',[0,.056,lipZ+.004],[mw*.94,.007*p.lipVolume*q.lipShape,.010]);
 cut('mouth_line',[0,.0615,lipZ+.016],[mw*.91,.0024,.019]);
 const skin=subtractVolumes(unionVolumes(positive,.006*S,'face_skin'),cutters,.0007*S,'head_skin');
 const skull=subtractVolumes(unionVolumes(skullPositive,.003*S,'cranium'),skullCuts,.0005*S,'skull_envelope');
 jaw.push(beam('mandibular_symphysis',[-.015*p.chin,.030,.038*q.chinDepth],[.015*p.chin,.030,.038*q.chinDepth],.012,.012));
 const mandible=unionVolumes(jaw,.004*S,'mandible_envelope');
 return {recipe:r,skin,eyes,anchors,units:'metres',diagnostic:{skull,mandible,muscleVolumes}};
}
export function generateFaceLayers(r,input){
 const h=buildCranioface(r,input),layers=[];
 if(r.skull!==undefined){const skull=generateSkull(r,r.skull,input);for(const m of skull.segments)layers.push(m);for(const v of h.diagnostic.muscleVolumes){const mesh=fuseVolumes([v],{resolution:48,blend:0});mesh.name=v.name;layers.push(mesh);}return {segments:layers,audits:layers.map(m=>({name:m.name,...auditSurface(m)})),anchors:{...h.anchors,...skull.anchors},diagnosticOnly:true};}
 for(const v of [h.diagnostic.skull,h.diagnostic.mandible,...h.diagnostic.muscleVolumes]){
  const mesh=fuseVolumes([v],{resolution:v.name.endsWith('envelope')?84:48,blend:0});mesh.name=v.name;layers.push(mesh);
 }
 return {segments:layers,audits:layers.map(m=>({name:m.name,...auditSurface(m)})),anchors:h.anchors,diagnosticOnly:true};
}
