import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {HEAD_PARAMS,HEAD_LABELS,createHeadRecipe,normalizeHeadRecipe,generateHead,FACE_RANGES,FACE_LABELS,normalizeFace,generateFaceLayers,normalizeSkull,generateSkull,SKULL_RANGES,SKULL_LABELS,normalizeTissue,generateFacialTissue,TISSUE_RANGES,TISSUE_LABELS,normalizeFit,normalizePose,FIT_RANGES,FIT_LABELS,POSE_RANGES,POSE_LABELS,faceMorphTargets} from './head.js';
import {headPreset,prepareExpression,expressionWeight,jawSample} from './head-expression.js';
import {createJawHead,JAW_MAX_DEG} from './head-jaw.js';
import {makeJawAsset,exportJawGLB} from './head-jaw-asset.js';
import {mountCharacterAssembly} from './character-assembly-ui.js';
import {toOBJ} from './anatomy.js';
const $=id=>document.getElementById(id);
let recipe=createHeadRecipe(),model=null,dirty=false,assembly=null,assemblyMixer=null,assemblyAt=null;
const scene=new T.Scene();scene.background=new T.Color('#111b23');
const camera=new T.PerspectiveCamera(36,1,.001,25),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=T.SRGBColorSpace;$('viewport').append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=.035;controls.maxDistance=12;
scene.add(new T.HemisphereLight(0xe4efff,0x43505c,2.1));
for(const [x,y,z,i] of [[.3,.5,.4,3],[-.3,.3,.1,1.3],[.1,.3,-.4,2]]){const l=new T.DirectionalLight(0xffffff,i);l.position.set(x,y,z);scene.add(l);}
const body=new T.Group(),joints=new T.Group();scene.add(body,joints);
function clear(g){for(const o of [...g.children]){g.remove(o);o.geometry.dispose();o.material.dispose();}}
function mesh(s,wire=false){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(s.positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(s.uv,2));g.setIndex(s.indices);g.computeVertexNormals();const m=new T.Mesh(g,new T.MeshStandardMaterial({color:s.tissueGroup?0xa35a4d:(s.name==='upper_skull'||s.name==='mandible'||s.name.startsWith('upper_')||s.name.startsWith('lower_'))?0xd9d3c3:s.name.endsWith('_eye')?0xe1e7eb:0xb8a194,roughness:.7,wireframe:wire}));m.name=s.name;return m;}
function setView(which){if(!model)return;const b=new T.Box3().setFromObject(assembly?.group??body),c=b.getCenter(new T.Vector3()),d=b.getSize(new T.Vector3()).length()*1.75;controls.target.copy(c);const v=which==='threequarter'?new T.Vector3(.75,.06,1):which==='bottom'?new T.Vector3(0,-1,.12):which==='side'?new T.Vector3(1,.1,.05):which==='top'?new T.Vector3(0,1,.001):new T.Vector3(0,0,1);camera.position.copy(c).addScaledVector(v,d);controls.update();}
function sync(){for(const [prefix,values] of [['fit',normalizeFit(recipe.fit)],['pose',normalizePose(recipe.pose)]])for(const [k,v] of Object.entries(values)){$(prefix+'-'+k).value=v;$(prefix+'v-'+k).textContent=v.toFixed(2);}const tissue=normalizeTissue(recipe.tissue);for(const k of Object.keys(TISSUE_RANGES)){$('t-'+k).value=tissue[k];$('tv-'+k).textContent=tissue[k].toFixed(2);}const skull=normalizeSkull(recipe.skull);for(const k of Object.keys(SKULL_RANGES)){$('s-'+k).value=skull[k];$('sv-'+k).textContent=skull[k].toFixed(2);}const face=normalizeFace(recipe.face);for(const k of Object.keys(FACE_RANGES)){$('f-'+k).value=face[k];$('fv-'+k).textContent=face[k].toFixed(2);}for(const k of ['resolution','scale'])$(k).value=recipe[k];$('scale-value').textContent=recipe.scale.toFixed(2);for(const k of Object.keys(HEAD_PARAMS)){$('p-'+k).value=recipe.parameters[k];$('v-'+k).textContent=recipe.parameters[k].toFixed(2);}}
function read(){return normalizeHeadRecipe({...recipe,resolution:+$('resolution').value,scale:+$('scale').value,parameters:Object.fromEntries(Object.keys(HEAD_PARAMS).map(k=>[k,+$('p-'+k).value])),face:Object.fromEntries(Object.keys(FACE_RANGES).map(k=>[k,+$('f-'+k).value])),skull:Object.fromEntries(Object.keys(SKULL_RANGES).map(k=>[k,+$('s-'+k).value])),tissue:Object.fromEntries(Object.keys(TISSUE_RANGES).map(k=>[k,+$('t-'+k).value])),fit:Object.fromEntries(Object.keys(FIT_RANGES).map(k=>[k,+$('fit-'+k).value])),pose:Object.fromEntries(Object.keys(POSE_RANGES).map(k=>[k,+$('pose-'+k).value]))});}
let skullCache=null,tissueCache=null,preview=null,previewHead=null,jawModel=null;
const facePreviewCache=new Map();
function stopPreview(){if(!preview)return;const p=preview;preview=null;p.restore();}
function addPreviewMorph(m,segment,target){
 const g=m.geometry,delta=target.positions.map((v,i)=>v-segment.positions[i]);
 g.morphTargetsRelative=true;
 g.morphAttributes.position=[new T.Float32BufferAttribute(delta,3)];
 const gPosed=g.clone();
 gPosed.setAttribute('position',new T.Float32BufferAttribute(target.positions,3));
 gPosed.computeVertexNormals();
 const original=g.attributes.normal.array, moved=gPosed.attributes.normal.array;
 g.morphAttributes.normal=[new T.Float32BufferAttribute(moved.map((x,i)=>x-original[i]),3)];
 gPosed.dispose();
 m.updateMorphTargets();
 m.frustumCulled=false;
}
function startFacePreview(){
 hideAssembly();current();if(!recipe.fit?.enabled)throw Error('Выберите профиль «Человек» или «Монстр» либо включите H4 и постройте голову.');
 stopPreview();
 previewHead??=Object.values(normalizePose(recipe.pose)).every(v=>v===0)?model:generateHead({...recipe,pose:{}});
 const neutral=previewHead,segment=neutral.segments.find(s=>s.name==='head_skin');
 const name=$('head-expression').value;
 if(!facePreviewCache.has(name))facePreviewCache.set(name,prepareExpression(neutral,name));
 const prepared=facePreviewCache.get(name);
 const skin=mesh(segment,$('wire').checked);
 try{addPreviewMorph(skin,segment,prepared.target);}catch(e){skin.geometry.dispose();skin.material.dispose();throw e;}
 const layer=$('layer-view').value,wasJoints=joints.visible;
 const old=[...body.children];
 body.remove(...old);body.add(skin,...neutral.segments.filter(s=>s!==segment).map(s=>mesh(s,$('wire').checked)));
 joints.visible=false;$('layer-view').value='skin';
 preview={start:null,duration:1600,tick(t){skin.morphTargetInfluences[0]=expressionWeight(t);},restore(){clear(body);body.add(...old);for(const m of old)m.material.wireframe=$('wire').checked;$('layer-view').value=layer;joints.visible=$('joints').checked&&wasJoints;}};
}
function currentJaw(){
 current();
 if(!recipe.fit?.enabled)throw Error('Выберите «Человек» или «Монстр» либо включите и постройте H4.');
 return jawModel??=createJawHead(recipe);
}
function startJawSkin(manual=false){
 hideAssembly();
 if(manual&&preview?.kind==='jaw-manual'){preview.tick(0);return;}
 stopPreview();
 const asset=makeJawAsset(currentJaw(),$('wire').checked);
 const old=[...body.children],layer=$('layer-view').value,wasJoints=joints.visible;
 const parts=asset.group.children.filter(o=>o.isMesh);
 body.remove(...old);body.add(...parts);joints.visible=false;$('layer-view').value='skin';
 const mixer=new T.AnimationMixer(body);
 if(!manual)mixer.clipAction(asset.clip).play();
 preview={kind:manual?'jaw-manual':'jaw-animated',start:null,duration:manual?Infinity:1600,tick(t){
   if(manual){const a=+$('jaw-weight').value;asset.skin.morphTargetInfluences[0]=a/JAW_MAX_DEG;}
   else mixer.setTime(Math.min(t*1.6,1.5999));
 },restore(){mixer.stopAllAction();clear(body);body.add(...old);for(const m of old)m.material.wireframe=$('wire').checked;
  $('layer-view').value=layer;joints.visible=$('joints').checked&&wasJoints;
  $('jaw-weight').value=0;$('jaw-readout').textContent='0°';}};
 preview.tick(0);
}
function startJawPreview(){
 hideAssembly();current();stopPreview();
 const skull=generateSkull(recipe,{...recipe.skull,jawOpen:0});
 const pivot=new T.Vector3(...skull.anchors.skull_jaw_pivot),layer=$('layer-view').value,wasJoints=joints.visible;
 const old=[...body.children],parts=skull.segments.map(s=>mesh(s,$('wire').checked)),lower=parts.filter(m=>m.name==='mandible'||m.name.startsWith('lower_'));
 body.remove(...old);body.add(...parts);joints.visible=false;$('layer-view').value='skull-h2';
 const rotated=new T.Vector3();
 preview={start:null,duration:1600,tick(t){const angle=jawSample(t);for(const m of lower){m.rotation.x=angle;rotated.copy(pivot).applyEuler(m.rotation);m.position.copy(pivot).sub(rotated);}},restore(){clear(body);body.add(...old);for(const m of old)m.material.wireframe=$('wire').checked;$('layer-view').value=layer;joints.visible=$('joints').checked&&wasJoints;}};
}
function showLayer(){if(!model)return;clear(body);const layer=$('layer-view').value;if(layer==='tissue-h3'){tissueCache??=generateFacialTissue(recipe);for(const s of tissueCache.segments)body.add(mesh(s,$('wire').checked));$('status').textContent='H3: '+tissueCache.report.muscles+' мышечных объёмов · '+tissueCache.report.attachments+' связей. Кожа пока не адаптирована.';setView('front');return;}if(layer==='skull-h2'){skullCache??=generateSkull(recipe,recipe.skull);for(const s of skullCache.segments)body.add(mesh(s,$('wire').checked));setView('front');return;}const m=layer==='skin'||!recipe.face?.enabled?model:generateFaceLayers(recipe,recipe.face);for(const s of m.segments.filter(s=>layer==='bones'&&!s.name.endsWith('envelope')?false:layer==='muscles'&&s.name.endsWith('envelope')?false:true))body.add(mesh(s,$('wire').checked));setView('front');}
function apply(next){hideAssembly();stopPreview();const r=normalizeHeadRecipe(next),m=generateHead(r);recipe=r;model=m;skullCache=null;tissueCache=null;previewHead=null;jawModel=null;facePreviewCache.clear();$('jaw-weight').value=0;$('jaw-readout').textContent='0°';$('layer-view').value='skin';$('layer-view').disabled=false;clear(body);clear(joints);for(const s of m.segments)body.add(mesh(s,$('wire').checked));for(const [name,p] of Object.entries(m.anchors)){const o=new T.Mesh(new T.SphereGeometry(.0017*r.scale,10,6),new T.MeshBasicMaterial({color:0x7ecbc3,depthTest:false}));o.name=name;o.position.set(...p);o.renderOrder=10;joints.add(o);}joints.visible=$('joints').checked;dirty=false;sync();setView('front');const a=m.audits[0];$('stats').textContent=a.vertices+' вершин кожи · '+a.triangles+' треугольников · 2 отдельные модели глаз · '+Object.keys(m.anchors).length+' ориентиров';$('status').textContent='Кожа: компонентов '+a.components+' · открытых рёбер '+a.boundary+' · неманифолдных '+a.nonManifold+' · ошибки ориентации '+a.orientationErrors+' · вырожденных граней '+a.degenerate;}
function changed(){stopPreview();dirty=true;$('status').textContent='Параметры изменены. Постройте геометрию перед экспортом.';}
for(const [k,[min,max,def]] of Object.entries(HEAD_PARAMS)){const l=document.createElement('label');l.className='param';const caption=document.createElement('span');caption.textContent=HEAD_LABELS[k];const out=document.createElement('output');out.id='v-'+k;const input=document.createElement('input');Object.assign(input,{id:'p-'+k,type:'range',min:String(min),max:String(max),step:'.01',value:String(def)});input.setAttribute('aria-label',HEAD_LABELS[k]);input.oninput=()=>{out.textContent=(+input.value).toFixed(2);changed();};l.append(caption,out,input);$('parameters').append(l);}
for(const [k,[min,max,def]] of Object.entries(FACE_RANGES)){const l=document.createElement('label');l.className='param';const caption=document.createElement('span');caption.textContent=FACE_LABELS[k];const out=document.createElement('output');out.id='fv-'+k;const input=document.createElement('input');Object.assign(input,{id:'f-'+k,type:'range',min:String(min),max:String(max),step:k==='enabled'?'1':'.01',value:String(def)});input.oninput=()=>{out.textContent=(+input.value).toFixed(2);changed();};l.append(caption,out,input);$('face-parameters').append(l);}
for(const [k,[min,max,def]] of Object.entries(SKULL_RANGES)){const l=document.createElement('label');l.className='param';const caption=document.createElement('span');caption.textContent=SKULL_LABELS[k];const out=document.createElement('output');out.id='sv-'+k;const input=document.createElement('input');Object.assign(input,{id:'s-'+k,type:'range',min:String(min),max:String(max),step:'.01',value:String(def)});input.oninput=()=>{out.textContent=(+input.value).toFixed(2);changed();};l.append(caption,out,input);$('skull-parameters').append(l);}
for(const [k,[min,max,def]] of Object.entries(TISSUE_RANGES)){const l=document.createElement('label');l.className='param';const caption=document.createElement('span');caption.textContent=TISSUE_LABELS[k];const out=document.createElement('output');out.id='tv-'+k;const input=document.createElement('input');Object.assign(input,{id:'t-'+k,type:'range',min:String(min),max:String(max),step:'.01',value:String(def)});input.oninput=()=>{out.textContent=(+input.value).toFixed(2);changed();};l.append(caption,out,input);$('tissue-parameters').append(l);}
for(const [prefix,ranges,labels] of [['fit',FIT_RANGES,FIT_LABELS],['pose',POSE_RANGES,POSE_LABELS]])for(const [k,[min,max,def]] of Object.entries(ranges)){const l=document.createElement('label');l.className='param';const caption=document.createElement('span');caption.textContent=labels[k];const out=document.createElement('output');out.id=prefix+'v-'+k;const input=document.createElement('input');Object.assign(input,{id:prefix+'-'+k,type:'range',min:String(min),max:String(max),step:k==='enabled'?'1':'.01',value:String(def)});input.oninput=()=>{out.textContent=(+input.value).toFixed(2);changed();};l.append(caption,out,input);$(prefix+'-parameters').append(l);}
$('save-morphs').onclick=safe(async()=>{current();if(!recipe.fit?.enabled)throw Error('Включите профиль H4 и постройте голову');const n=generateHead({...recipe,pose:{}}),group=new T.Group();try{for(const s of n.segments){const m=mesh(s);if(s.name==='head_skin'){const targets=faceMorphTargets(s,n.recipe,n.anchors);m.geometry.morphTargetsRelative=true;m.geometry.morphAttributes.position=Object.entries(targets).map(([name,d])=>{const a=new T.Float32BufferAttribute(d,3);a.name=name;return a;});m.updateMorphTargets();}group.add(m);}group.userData={recipe:n.recipe,rigged:false,morphTargets:true};const data=await new GLTFExporter().parseAsync(group,{binary:true});download(new Blob([data],{type:'model/gltf-binary'}),'neo-head-morphs.glb');}finally{clear(group);}});
$('layer-view').onchange=safe(()=>{hideAssembly();const v=$('layer-view').value;stopPreview();$('layer-view').value=v;showLayer();});
$('head-human').onclick=safe(()=>apply(headPreset('human',+$('resolution').value)));
$('head-creature').onclick=safe(()=>apply(headPreset('creature',+$('resolution').value)));
$('face-play').onclick=safe(startFacePreview);
$('jaw-play').onclick=safe(startJawPreview);
$('head-stop').onclick=stopPreview;
$('jaw-skin-play').onclick=safe(()=>startJawSkin(false));
$('jaw-weight').oninput=safe(()=>{const a=$('jaw-weight').value;startJawSkin(true);$('jaw-weight').value=a;preview.tick(0);$('jaw-readout').textContent=a+'°';});
$('save-jaw-glb').onclick=safe(async()=>{const m=currentJaw(),b=$('save-jaw-glb');b.disabled=true;try{const data=await exportJawGLB(m);download(new Blob([data],{type:'model/gltf-binary'}),'neo-head-jaw.glb');}finally{b.disabled=false;}});
$('save-tissue').onclick=safe(async()=>{current();const m=tissueCache??generateFacialTissue(recipe),g=new T.Group();try{for(const s of m.segments)g.add(mesh(s));g.userData={recipe,links:m.links,report:m.report};download(new Blob([await new GLTFExporter().parseAsync(g,{binary:true})],{type:'model/gltf-binary'}),'neo-face-tissue.glb');}finally{clear(g);}});
$('save-skull').onclick=safe(async()=>{current();const m=skullCache??generateSkull(recipe,recipe.skull),g=new T.Group();try{for(const s of m.segments)g.add(mesh(s));g.userData={recipe:m.recipe,pivot:m.anchors.skull_jaw_pivot,rigged:false};download(new Blob([await new GLTFExporter().parseAsync(g,{binary:true})],{type:'model/gltf-binary'}),'neo-skull.glb');}finally{clear(g);}});
for(const k of ['resolution'])$(k).onchange=changed;$('scale').oninput=()=>{$('scale-value').textContent=(+$('scale').value).toFixed(2);changed();};
function safe(fn){return async()=>{try{await fn();}catch(e){$('status').textContent=e.message;}};}
$('build').onclick=safe(()=>apply(read()));$('reset').onclick=safe(()=>apply(createHeadRecipe()));
for(const name of ['front','side','top','threequarter','bottom'])$(name).onclick=()=>setView(name);
$('wire').onchange=()=>{for(const m of body.children)m.material.wireframe=$('wire').checked;};$('joints').onchange=()=>joints.visible=!assembly&&$('joints').checked;
function current(){if(dirty||!model)throw Error('Сначала постройте геометрию');return model;}
function download(b,name){const url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function json(v,name){download(new Blob([JSON.stringify(v,null,2)],{type:'application/json'}),name);}
$('save-recipe').onclick=safe(()=>json(current().recipe,'head_recipe.json'));
$('save-anchors').onclick=safe(()=>{const m=current();json({schema:'astra.studio.head-landmarks',version:1,units:m.units,anchors:m.anchors},'head_landmarks.json');});
$('save-obj').onclick=safe(()=>download(new Blob([toOBJ(current())],{type:'text/plain'}),'head.obj'));
$('save-glb').onclick=safe(async()=>{const m=current(),b=$('save-glb');b.disabled=true;const g=new T.Group();try{for(const s of m.segments)g.add(mesh(s));g.userData={recipe:m.recipe,anchors:m.anchors,rigged:false};const glb=await new GLTFExporter().parseAsync(g,{binary:true});download(new Blob([glb],{type:'model/gltf-binary'}),'head.glb');}finally{clear(g);b.disabled=false;}});
$('load-recipe').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>65536)throw Error('Рецепт больше 64 КиБ');apply(JSON.parse(await f.text()));}catch(err){$('status').textContent=err.message;}finally{e.target.value='';}};
function resize(){const v=$('viewport');const w=Math.max(1,v.clientWidth),h=Math.max(1,v.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}new ResizeObserver(resize).observe($('viewport'));
function hideAssembly(){
 if(!assembly)return;
 assemblyMixer?.stopAllAction();assemblyMixer=null;assemblyAt=null;scene.remove(assembly.group);assembly=null;
 body.visible=true;joints.visible=$('joints').checked;setView('front');
}
mountCharacterAssembly({download,hide:hideAssembly,show(value){
 if(assembly===value)return;
 hideAssembly();stopPreview();assembly=value;scene.add(value.group);body.visible=false;joints.visible=false;setView('threequarter');
},play(name){
 if(!assembly)return;
 assemblyMixer?.stopAllAction();assemblyMixer=new T.AnimationMixer(assembly.group);assemblyAt=null;
 for(const c of assembly.animations)if(name==='*'||c.name===name)assemblyMixer.clipAction(c).play();
}});
apply(recipe);resize();renderer.setAnimationLoop(now=>{if(preview){preview.start??=now;const t=preview.duration===Infinity?0:Math.min(1,(now-preview.start)/preview.duration);preview.tick(t);if(t===1)stopPreview();}if(assemblyMixer){assemblyMixer.update(assemblyAt===null?0:Math.min(.1,(now-assemblyAt)/1000));assemblyAt=now;}controls.update();renderer.render(scene,camera);});
window.astraHead={get model(){return model;},get recipe(){return recipe;},apply,renderer};
