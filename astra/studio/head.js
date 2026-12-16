// A4 standalone metric craniofacial generator, +Y up, +Z front.
// Volumes are authored procedurally; eyes are separate components. No face rig.
import {ellipsoidVolume} from './appendages.js';
import {unionVolumes,subtractVolumes} from './volume-csg.js';
import {fuseVolumes,auditSurface} from './volume-fusion.js';
import {normalizeFace,buildCranioface} from './cranioface.js';
import {normalizeSkull} from './skull.js';
export {normalizeSkull,generateSkull,SKULL_RANGES,SKULL_LABELS} from './skull.js';
import {normalizeTissue} from './face-muscles.js';
import {normalizeFit,normalizePose,buildFittedHead,poseHead} from './head-fit.js';
export {normalizeFit,normalizePose,FIT_RANGES,FIT_LABELS,POSE_RANGES,POSE_LABELS,faceMorphTargets} from './head-fit.js';
export {normalizeTissue,generateFacialTissue,TISSUE_RANGES,TISSUE_LABELS} from './face-muscles.js';
export {FACE_RANGES,FACE_LABELS,normalizeFace,generateFaceLayers} from './cranioface.js';
export const HEAD_PARAMS=Object.freeze({
 height:[.85,1.2,1],craniumWidth:[.8,1.22,1],craniumDepth:[.85,1.2,1],
 jawWidth:[.7,1.3,1],chin:[.7,1.3,1],cheek:[.75,1.3,1],
 eyeSpacing:[.85,1.15,1],eyeSize:[.85,1.15,1],brow:[.6,1.4,1],
 noseLength:[.75,1.3,1],noseWidth:[.7,1.4,1],noseProjection:[.7,1.4,1],
 mouthWidth:[.75,1.25,1],lipVolume:[.65,1.4,1],earSize:[.75,1.25,1]
});
export const HEAD_LABELS={height:'Высота головы',craniumWidth:'Ширина черепа',craniumDepth:'Глубина черепа',jawWidth:'Ширина челюсти',chin:'Подбородок',cheek:'Скулы',eyeSpacing:'Расстояние между глазами',eyeSize:'Размер глаз',brow:'Надбровные дуги',noseLength:'Длина носа',noseWidth:'Ширина носа',noseProjection:'Выступ носа',mouthWidth:'Ширина рта',lipVolume:'Объём губ',earSize:'Размер ушей'};
export function createHeadRecipe(){return normalizeHeadRecipe({schema:'astra.studio.head',version:1,scale:1,resolution:112,parameters:Object.fromEntries(Object.entries(HEAD_PARAMS).map(([k,v])=>[k,v[2]]))});}
export function normalizeHeadRecipe(r){
 if(r?.schema!=='astra.studio.head'||r.version!==1||!Number.isFinite(r.scale)||r.scale<.6||r.scale>1.5||![84,112,144].includes(r.resolution))throw Error('Invalid head recipe');
 const parameters=Object.fromEntries(Object.entries(HEAD_PARAMS).map(([k,[lo,hi]])=>{const v=r.parameters?.[k];if(!Number.isFinite(v)||v<lo||v>hi)throw Error('Invalid parameter '+k);return [k,v];}));
 return {schema:r.schema,version:1,scale:r.scale,resolution:r.resolution,parameters,...(r.face!==undefined?{face:normalizeFace(r.face)}:{}),...(r.skull!==undefined?{skull:normalizeSkull(r.skull)}:{}),...(r.tissue!==undefined?{tissue:normalizeTissue(r.tissue)}:{}),...(r.fit!==undefined?{fit:normalizeFit(r.fit)}:{}),...(r.pose!==undefined?{pose:normalizePose(r.pose)}:{})};
}
export function buildHeadVolumes(input,form=0){
 if(!Number.isFinite(form)||form<0||form>1)throw Error('Invalid head form');
 const morph=(a,b)=>a+(b-a)*form;
 const r=normalizeHeadRecipe(input),p=r.parameters,S=r.scale,Y=p.height,positive=[],cutters=[],eyes=[],anchors={};
 if(r.fit?.enabled)return buildFittedHead(r);
 if(r.face?.enabled)return buildCranioface(r,r.face);
 const pos=a=>[a[0]*S,a[1]*S*Y,a[2]*S],rad=a=>[a[0]*S,a[1]*S*Y,a[2]*S];
 const ell=(name,c,v)=>ellipsoidVolume(pos(c),rad(v),name);
 const add=(name,c,v)=>positive.push(ell(name,c,v)),cut=(name,c,v)=>cutters.push(ell(name,c,v)),anchor=(name,c)=>anchors[name]=pos(c);
 add('cranium',[0,.142,-.010],[.073*p.craniumWidth,.094,.084*p.craniumDepth]);
 add('midface',[0,morph(.102,.112),morph(.030,.015)],[morph(.062,.060)*p.craniumWidth,morph(.064,.061),morph(.052,.061)]);
 add('mandible',[0,morph(.053,.057),morph(.019,.006)],[morph(.056,.050)*p.jawWidth,.047,.060]);
 add('chin',[0,morph(.026,.029),morph(.057,.044)],[morph(.035,.032)*p.chin,morph(.025,.022),morph(.025,.021)]);
 add('neck_attachment',[0,.012,-.015],[.039,.028,.039]);
 anchor('neck_attachment',[0,0,-.015]);anchor('chin',[0,.024,morph(.078,.064)]);
 const nx=.035*p.eyeSpacing,ey=.139,ez=morph(.075,.061),er=.012*p.eyeSize;
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R';
  add(side+'_cheek',[sign*morph(.046,.039),morph(.110,.114),morph(.041,.023)],[morph(.027,.025)*p.cheek,.030,morph(.037,.045)]);
  add(side+'_brow',[sign*nx,morph(.160,.155),morph(.057,.039)],[morph(.027,.030),morph(.013,.010)*p.brow,morph(.028,.036)]);
  const c=[sign*nx,ey,ez];
  cut(side+'_orbit',[sign*nx,ey,ez+morph(.009,.013)],[er*morph(1.52,1.65),er*morph(1.24,1.15),er*morph(2,1.8)]);
  if(form>0)cut(side+'_buccal',[sign*.047,.079,.080],[.018,.020,.019*form]);
  eyes.push({name:side+'_eye',volume:ell(side+'_eye',c,[er,er,er])});
  anchor(side+'_eye_center',c);
  add(side+'_ear',[sign*.069*p.craniumWidth,.112,-.010],[.013*p.earSize,.032*p.earSize,.021*p.earSize]);
  cut(side+'_ear_concha',[sign*.077*p.craniumWidth,.113,.002],[.006*p.earSize,.017*p.earSize,.012*p.earSize]);
  anchor(side+'_ear',[sign*.069*p.craniumWidth,.112,-.010]);
  add(side+'_nose_wing',[sign*.010*p.noseWidth,.094,morph(.081,.071)],[morph(.012,.009)*p.noseWidth,morph(.010,.008),morph(.012,.010)]);
 }
 add('nose_bridge',[0,morph(.130,.122),morph(.074,.064)],[.010*p.noseWidth,.029*p.noseLength,.014*p.noseProjection]);
 add('nose_tip',[0,.099,morph(.085,.074)+.009*p.noseProjection],[morph(.013,.011)*p.noseWidth,.013*p.noseLength,.016*p.noseProjection]);
 anchor('nose_tip',[0,.099,morph(.085,.074)+.025*p.noseProjection]);
 const mw=.027*p.mouthWidth,lv=p.lipVolume;
 add('upper_lip',[0,.067,morph(.074,.060)],[mw,morph(.007,.005)*lv,morph(.011,.009)*lv]);
 add('lower_lip',[0,.054,morph(.074,.060)],[mw*.94,morph(.008,.006)*lv,morph(.011,.009)*lv]);
 cut('mouth_groove',[0,.061,morph(.084,.069)],[mw*.91,.0025,.010]);
 anchor('mouth_L',[-mw,.061,morph(.077,.063)]);anchor('mouth_R',[mw,.061,morph(.077,.063)]);
 const skin=subtractVolumes(unionVolumes(positive,morph(.003,.007)*S,'head_union'),cutters,.0008*S,'head_skin');
 return {recipe:r,skin,eyes,anchors,units:'metres'};
}
export function generateHead(input,form=0){
 const h=buildHeadVolumes(input,form);let mesh=fuseVolumes([h.skin],{resolution:h.recipe.resolution,blend:0});mesh.name='head_skin';
 if(h.recipe.fit?.enabled)mesh=poseHead(mesh,h.recipe,h.anchors);
 const eyes=h.eyes.map(e=>{const m=fuseVolumes([e.volume],{resolution:32,blend:0});m.name=e.name;return m;});
 const audits=[mesh,...eyes].map(m=>({name:m.name,...auditSurface(m)}));
 return {segments:[mesh,...eyes],anchors:h.anchors,recipe:h.recipe,units:'metres',topology:'implicit-head-plus-eyes',rigged:false,audits,...(h.fitReport?{fitReport:h.fitReport}:{})};
}
