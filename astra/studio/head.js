// A4 standalone metric craniofacial generator, +Y up, +Z front.
// Volumes are authored procedurally; eyes are separate components. No face rig.
import {ellipsoidVolume} from './appendages.js';
import {unionVolumes,subtractVolumes} from './volume-csg.js';
import {fuseVolumes,auditSurface} from './volume-fusion.js';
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
 return {schema:r.schema,version:1,scale:r.scale,resolution:r.resolution,parameters};
}
export function buildHeadVolumes(input){
 const r=normalizeHeadRecipe(input),p=r.parameters,S=r.scale,Y=p.height,positive=[],cutters=[],eyes=[],anchors={};
 const pos=a=>[a[0]*S,a[1]*S*Y,a[2]*S],rad=a=>[a[0]*S,a[1]*S*Y,a[2]*S];
 const ell=(name,c,v)=>ellipsoidVolume(pos(c),rad(v),name);
 const add=(name,c,v)=>positive.push(ell(name,c,v)),cut=(name,c,v)=>cutters.push(ell(name,c,v)),anchor=(name,c)=>anchors[name]=pos(c);
 add('cranium',[0,.142,-.010],[.073*p.craniumWidth,.094,.084*p.craniumDepth]);
 add('midface',[0,.102,.030],[.062*p.craniumWidth,.064,.052]);
 add('mandible',[0,.053,.019],[.056*p.jawWidth,.047,.060]);
 add('chin',[0,.026,.057],[.035*p.chin,.025,.025]);
 add('neck_attachment',[0,.012,-.015],[.039,.028,.039]);
 anchor('neck_attachment',[0,0,-.015]);anchor('chin',[0,.024,.078]);
 const nx=.035*p.eyeSpacing,ey=.139,ez=.075,er=.012*p.eyeSize;
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R';
  add(side+'_cheek',[sign*.046,.110,.041],[.027*p.cheek,.030,.037]);
  add(side+'_brow',[sign*nx,.160,.057],[.027,.013*p.brow,.028]);
  const c=[sign*nx,ey,ez];
  cut(side+'_orbit',[sign*nx,ey,ez+.009],[er*1.52,er*1.24,er*2.00]);
  eyes.push({name:side+'_eye',volume:ell(side+'_eye',c,[er,er,er])});
  anchor(side+'_eye_center',c);
  add(side+'_ear',[sign*.069*p.craniumWidth,.112,-.010],[.013*p.earSize,.032*p.earSize,.021*p.earSize]);
  cut(side+'_ear_concha',[sign*.077*p.craniumWidth,.113,.002],[.006*p.earSize,.017*p.earSize,.012*p.earSize]);
  anchor(side+'_ear',[sign*.069*p.craniumWidth,.112,-.010]);
  add(side+'_nose_wing',[sign*.010*p.noseWidth,.094,.081],[.012*p.noseWidth,.010,.012]);
 }
 add('nose_bridge',[0,.130,.074],[.010*p.noseWidth,.029*p.noseLength,.014*p.noseProjection]);
 add('nose_tip',[0,.099,.085+.009*p.noseProjection],[.013*p.noseWidth,.013*p.noseLength,.016*p.noseProjection]);
 anchor('nose_tip',[0,.099,.085+.025*p.noseProjection]);
 const mw=.027*p.mouthWidth,lv=p.lipVolume;
 add('upper_lip',[0,.067,.074],[mw,.007*lv,.011*lv]);
 add('lower_lip',[0,.054,.074],[mw*.94,.008*lv,.011*lv]);
 cut('mouth_groove',[0,.061,.084],[mw*.91,.0025,.010]);
 anchor('mouth_L',[-mw,.061,.077]);anchor('mouth_R',[mw,.061,.077]);
 const skin=subtractVolumes(unionVolumes(positive,.003*S,'head_union'),cutters,.0008*S,'head_skin');
 return {recipe:r,skin,eyes,anchors,units:'metres'};
}
export function generateHead(input){
 const h=buildHeadVolumes(input),mesh=fuseVolumes([h.skin],{resolution:h.recipe.resolution,blend:0});mesh.name='head_skin';
 const eyes=h.eyes.map(e=>{const m=fuseVolumes([e.volume],{resolution:32,blend:0});m.name=e.name;return m;});
 const audits=[mesh,...eyes].map(m=>({name:m.name,...auditSurface(m)}));
 return {segments:[mesh,...eyes],anchors:h.anchors,recipe:h.recipe,units:'metres',topology:'implicit-head-plus-eyes',rigged:false,audits};
}
