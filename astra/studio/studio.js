import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {PARAMS,LABELS,createRecipe,normalizeRecipe} from './recipe.js';
import {generateAnatomy,toOBJ} from './anatomy.js';
import {generateSurface,normalizeSurfaceSettings} from './anatomy-surface.js';
import {generateAssembly,createAssemblyDetails,normalizeAssemblyDetails} from './assembly.js';
import {readFusedAnatomy} from './anatomy-solid.js';
const $=id=>document.getElementById(id);
let recipe=createRecipe(),model=null,referenceURL=null,refSerial=0,dirty=false;
let surfaceMode='segments',surfaceSettings=normalizeSurfaceSettings(),details=createAssemblyDetails();
const buildModel=()=>surfaceMode==='assembled'?generateAssembly(recipe,surfaceSettings,details):surfaceMode==='fused'?generateSurface(recipe,surfaceSettings):generateAnatomy(recipe);
function assertCurrent(){if(dirty&&surfaceMode!=='segments')throw Error('Сначала перестройте поверхность');}
const scene=new T.Scene();scene.background=new T.Color('#111b23');
const camera=new T.PerspectiveCamera(33,1,.02,30);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0x111b23);
$('viewport').append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.target.set(0,.9,0);controls.minDistance=.5;controls.maxDistance=12;
scene.add(new T.HemisphereLight(0xe4efff,0x43505c,2.1));
for(const [x,y,z,intensity] of [[3,5,4,3],[-3,3,1,1.3],[1,3,-4,2]]){const l=new T.DirectionalLight(0xffffff,intensity);l.position.set(x,y,z);scene.add(l);}
const grid=new T.GridHelper(4,20,0x44616a,0x263942);scene.add(grid);
const body=new T.Group(),joints=new T.Group();scene.add(body,joints);
function clear(g){for(const o of [...g.children]){g.remove(o);o.geometry.dispose();o.material.dispose();}}
function setView(which){
 const H=recipe.anatomy.height,dist=H*2.35;controls.target.set(0,H*.50,0);
 camera.position.set(which==='side'?dist:0,H*.52,which==='front'?dist:which==='back'?-dist:0);
 controls.update();
}
function resize(){const v=$('viewport');const w=Math.max(1,v.clientWidth),h=Math.max(1,v.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe($('viewport'));
function makeMesh(s){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(s.positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(s.uv,2));g.setIndex(s.indices);g.computeVertexNormals();g.computeBoundingSphere();
 const m=new T.MeshStandardMaterial({...recipe.material,...(s.name.endsWith('_eye')?{color:'#e1e7eb',roughness:.4,metalness:0}:{}),wireframe:$('wire').checked});const mesh=new T.Mesh(g,m);mesh.name=s.name;return mesh;
}
function rebuild(){showModel(buildModel());}
function showModel(next){
 model=next;dirty=false;clear(body);clear(joints);
 for(const s of model.segments)body.add(makeMesh(s));
 for(const [name,p] of Object.entries(model.anchors)){const o=new T.Mesh(new T.SphereGeometry(recipe.anatomy.height*.008,12,8),new T.MeshBasicMaterial({color:0x7ecbc3,depthTest:false}));o.position.set(...p);o.name=name;o.renderOrder=10;joints.add(o);}
 joints.visible=$('joints').checked;
 const verts=model.segments.reduce((s,p)=>s+p.positions.length/3,0),tris=model.segments.reduce((s,p)=>s+p.indices.length/3,0);
 $('stats').textContent=model.segments.length+' сегментов · '+verts.toLocaleString('ru')+' вершин · '+tris.toLocaleString('ru')+' треугольников · '+Object.keys(model.anchors).length+' ориентиров суставов';
 $('status').textContent='Геометрия пересоздана из recipe · без использования игровых моделей';const a=model.audit;$('surface-audit').textContent=model.welded?'A6 · единая кожа, 2 глаза отдельно · '+a.triangles+' треугольников · риг отсутствует':a?'Компонентов: '+a.components+' · открытых рёбер: '+a.boundary+' · неманифолдных: '+a.nonManifold+' · ошибки ориентации: '+a.orientationErrors+' · вырожденных граней: '+a.degenerate:model.attachments?'A5: '+model.attachments.length+' привязок · '+model.segments.length+' отдельных сеток · швы не сварены, риг отсутствует':'Исходные сегменты';
}
function sync(){for(const k of Object.keys(PARAMS)){const v=recipe.anatomy[k];$('p-'+k).value=v;$('v-'+k).textContent=v.toFixed(3).replace(/0$/,'');}
 for(const k of ['color','roughness','metalness'])$(k).value=recipe.material[k];$('rough-value').textContent=recipe.material.roughness.toFixed(2);$('metal-value').textContent=recipe.material.metalness.toFixed(2);}
function apply(r,resetView=false){const next=normalizeRecipe(r),mode=r.surface?.mode??'segments';if(!['segments','fused','assembled'].includes(mode))throw Error('Неверный режим');const settings=normalizeSurfaceSettings(r.surface??{});recipe=next;details=normalizeAssemblyDetails(r.details);surfaceMode=mode;surfaceSettings=settings;$('surface-mode').value=mode;$('surface-resolution').value=settings.resolution;$('surface-blend').value=settings.blend;sync();rebuild();if(resetView)setView('front');}
for(const [k,[min,max,def]] of Object.entries(PARAMS)){
 const label=document.createElement('label');label.className='param';const caption=document.createElement('span');caption.textContent=LABELS[k];
 const value=document.createElement('output');value.id='v-'+k;
 const input=document.createElement('input');Object.assign(input,{id:'p-'+k,type:'range',min:String(min),max:String(max),step:k==='height'?'.01':'.005',value:String(def)});input.setAttribute('aria-label',LABELS[k]);
 label.append(caption,value,input);$('parameters').append(label);
 input.oninput=()=>{recipe.anatomy[k]=Number(input.value);value.textContent=Number(input.value).toFixed(3);dirty=true;};
}
for(const k of ['color','roughness','metalness'])$(k).oninput=()=>{recipe.material[k]=k==='color'?$(k).value:Number($(k).value);sync();dirty=true;};
for(const name of ['front','side','back'])$(name).onclick=()=>setView(name);
$('wire').onchange=()=>{for(const m of body.children)m.material.wireframe=$('wire').checked;};
$('joints').onchange=()=>{joints.visible=$('joints').checked;};
const presets={neutral:{},slim:{mass:.70,shoulder:.21,pelvis:.15,waist:.105,armBulk:.65,legBulk:.65},heavy:{mass:1.35,shoulder:.285,pelvis:.205,waist:.19,armBulk:1.4,legBulk:1.4}};
for(const name of Object.keys(presets))$('preset-'+name).onclick=()=>{const r=createRecipe();Object.assign(r.anatomy,presets[name]);apply(r,true);};
function download(b,name){const url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function current(){return {...normalizeRecipe(recipe),surface:{mode:surfaceMode,...surfaceSettings},...(surfaceMode==='assembled'?{details}: {})};}
$('surface-build').onclick=()=>{try{surfaceMode=$('surface-mode').value;surfaceSettings=normalizeSurfaceSettings({resolution:+$('surface-resolution').value,blend:+$('surface-blend').value});rebuild();}catch(e){dirty=true;$('status').textContent=e.message;}};
for(const k of ['surface-mode','surface-resolution','surface-blend'])$(k).onchange=()=>{$('status').textContent='Новые настройки поверхности: нажмите «Построить поверхность»';};
for(const key of ['head','hand','foot'])$('detail-'+key).onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>65536)throw Error('Рецепт больше 64 КиБ');details=normalizeAssemblyDetails({...details,[key]:JSON.parse(await f.text())});dirty=true;$('surface-mode').value='assembled';$('status').textContent='Рецепт '+key+' принят. Постройте сборку A5.';}catch(err){$('status').textContent=err.message;}finally{e.target.value='';}};
$('import-a6').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>100*1024*1024)throw Error('Результат больше 100 МиБ');const result=readFusedAnatomy(JSON.parse(await f.text()));recipe=normalizeRecipe(result.recipe);details=result.recipe.details;surfaceSettings=normalizeSurfaceSettings(result.recipe.surface);surfaceMode='assembled';$('surface-mode').value='assembled';$('surface-resolution').value=surfaceSettings.resolution;$('surface-blend').value=surfaceSettings.blend;sync();showModel(result.model);setView('front');$('status').textContent='A6: импортирована единая статическая кожа. Изменение параметров требует повторного нативного соединения.';}catch(err){$('status').textContent=err.message;}finally{e.target.value='';}};
$('save-recipe').onclick=()=>download(new Blob([JSON.stringify(current(),null,2)],{type:'application/json'}),'astra_character_recipe.json');
$('save-obj').onclick=()=>{try{assertCurrent();download(new Blob([toOBJ(surfaceMode==='segments'?buildModel():model)],{type:'text/plain'}),'astra_anatomy.obj');}catch(e){$('status').textContent=e.message;}};
$('save-glb').onclick=async()=>{const button=$('save-glb');button.disabled=true;const snapshot=new T.Group();try{assertCurrent();const r=current();for(const s of (surfaceMode==='segments'?buildModel():model).segments){const m=makeMesh(s);m.material.wireframe=false;snapshot.add(m);}snapshot.userData={schema:r.schema,version:r.version,rigged:false,welded:!dirty&&model?.welded===true,recipe:r};const glb=await new GLTFExporter().parseAsync(snapshot,{binary:true});download(new Blob([glb],{type:'model/gltf-binary'}),'astra_anatomy.glb');$('status').textContent='GLB: статическая геометрия, без анимационного рига';}catch(e){$('status').textContent='Экспорт: '+e.message;}finally{clear(snapshot);button.disabled=false;}};
$('load-recipe').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>65536)throw Error('Рецепт больше 64 КиБ');apply(JSON.parse(await f.text()),true);}catch(err){$('status').textContent=err.message;}finally{e.target.value='';}};
$('ref-file').onchange=async e=>{const f=e.target.files[0];if(!f)return;const serial=++refSerial;let url;try{
 if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>16*1024*1024)throw Error('PNG/JPEG/WebP до 16 МиБ');
 url=URL.createObjectURL(f);const img=new Image();img.src=url;await img.decode();
 if(serial!==refSerial)return;if(img.naturalWidth*img.naturalHeight>16000000)throw Error('До 16 Мп');
 if(referenceURL)URL.revokeObjectURL(referenceURL);referenceURL=url;url=null;$('reference').src=referenceURL;$('reference').hidden=false;$('ref-empty').hidden=true;$('ref-info').textContent=f.name+' · '+img.naturalWidth+' × '+img.naturalHeight+' · визуальный эталон';
 }catch(err){if(serial===refSerial)$('ref-info').textContent=err.message;}finally{if(url)URL.revokeObjectURL(url);e.target.value='';}};
apply(recipe,true);resize();
renderer.setAnimationLoop(()=>{if(dirty&&surfaceMode==='segments'){rebuild();}else if(dirty){$('status').textContent='Параметры изменены: перестройте поверхность';}controls.update();renderer.render(scene,camera);});
window.astraStudio={get recipe(){return current();},get model(){return model;},apply,renderer,body};
