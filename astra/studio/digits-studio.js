import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {DIGIT_PARAMS,DIGIT_LABELS,createDigitRecipe,normalizeDigitRecipe,generateAppendage} from './appendages.js';
import {toOBJ} from './anatomy.js';
const $=id=>document.getElementById(id);
let recipe=createDigitRecipe(),model=null,dirty=false;
const scene=new T.Scene();scene.background=new T.Color('#111b23');
const camera=new T.PerspectiveCamera(36,1,.001,5),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=T.SRGBColorSpace;$('viewport').append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=.035;controls.maxDistance=2;
scene.add(new T.HemisphereLight(0xe4efff,0x43505c,2.1));
for(const [x,y,z,i] of [[.3,.5,.4,3],[-.3,.3,.1,1.3],[.1,.3,-.4,2]]){const l=new T.DirectionalLight(0xffffff,i);l.position.set(x,y,z);scene.add(l);}
const body=new T.Group(),joints=new T.Group();scene.add(body,joints);
function clear(g){for(const o of [...g.children]){g.remove(o);o.geometry.dispose();o.material.dispose();}}
function mesh(s,wire=false){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(s.positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(s.uv,2));g.setIndex(s.indices);g.computeVertexNormals();const m=new T.Mesh(g,new T.MeshStandardMaterial({color:0xb8a194,roughness:.7,wireframe:wire}));m.name=s.name;return m;}
function setView(which){if(!model)return;const b=new T.Box3().setFromObject(body),c=b.getCenter(new T.Vector3()),d=b.getSize(new T.Vector3()).length()*1.75;controls.target.copy(c);const v=which==='side'?new T.Vector3(1,.1,.05):which==='top'||(which==='front'&&recipe.kind==='foot')?new T.Vector3(0,1,.001):new T.Vector3(0,0,1);camera.position.copy(c).addScaledVector(v,d);controls.update();}
function sync(){for(const k of ['kind','resolution','scale'])$(k).value=recipe[k];$('side-select').value=recipe.side;$('scale-value').textContent=recipe.scale.toFixed(2);for(const k of Object.keys(DIGIT_PARAMS)){$('p-'+k).value=recipe.parameters[k];$('v-'+k).textContent=recipe.parameters[k].toFixed(2);}}
function read(){return normalizeDigitRecipe({...recipe,kind:$('kind').value,side:$('side-select').value,resolution:+$('resolution').value,scale:+$('scale').value,parameters:Object.fromEntries(Object.keys(DIGIT_PARAMS).map(k=>[k,+$('p-'+k).value]))});}
function apply(next){const r=normalizeDigitRecipe(next),m=generateAppendage(r);recipe=r;model=m;clear(body);clear(joints);body.add(mesh(m.segments[0],$('wire').checked));for(const [name,p] of Object.entries(m.anchors)){const o=new T.Mesh(new T.SphereGeometry(.0017*r.scale,10,6),new T.MeshBasicMaterial({color:0x7ecbc3,depthTest:false}));o.name=name;o.position.set(...p);o.renderOrder=10;joints.add(o);}joints.visible=$('joints').checked;dirty=false;sync();setView('front');const a=m.audit;$('stats').textContent=a.vertices+' вершин · '+a.triangles+' треугольников · '+m.digits.length+' пальцев · '+Object.keys(m.anchors).length+' ориентиров';$('status').textContent='Компонентов: '+a.components+' · открытых рёбер: '+a.boundary+' · неманифолдных: '+a.nonManifold+' · ошибки ориентации: '+a.orientationErrors+' · вырожденных граней: '+a.degenerate;}
function changed(){dirty=true;$('status').textContent='Параметры изменены. Постройте геометрию перед экспортом.';}
for(const [k,[min,max,def]] of Object.entries(DIGIT_PARAMS)){const l=document.createElement('label');l.className='param';const caption=document.createElement('span');caption.textContent=DIGIT_LABELS[k];const out=document.createElement('output');out.id='v-'+k;const input=document.createElement('input');Object.assign(input,{id:'p-'+k,type:'range',min:String(min),max:String(max),step:'.01',value:String(def)});input.setAttribute('aria-label',DIGIT_LABELS[k]);input.oninput=()=>{out.textContent=(+input.value).toFixed(2);changed();};l.append(caption,out,input);$('parameters').append(l);}
for(const k of ['kind','side-select','resolution'])$(k).onchange=changed;$('scale').oninput=()=>{$('scale-value').textContent=(+$('scale').value).toFixed(2);changed();};
function safe(fn){return async()=>{try{await fn();}catch(e){$('status').textContent=e.message;}};}
$('build').onclick=safe(()=>apply(read()));$('reset').onclick=safe(()=>apply(createDigitRecipe($('kind').value,$('side-select').value)));
for(const name of ['front','side','top'])$(name).onclick=()=>setView(name);
$('wire').onchange=()=>{for(const m of body.children)m.material.wireframe=$('wire').checked;};$('joints').onchange=()=>joints.visible=$('joints').checked;
function current(){if(dirty||!model)throw Error('Сначала постройте геометрию');return model;}
function download(b,name){const url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function json(v,name){download(new Blob([JSON.stringify(v,null,2)],{type:'application/json'}),name);}
$('save-recipe').onclick=safe(()=>json(current().recipe,'appendage_recipe.json'));
$('save-anchors').onclick=safe(()=>{const m=current();json({schema:'astra.studio.appendage-landmarks',version:1,kind:m.recipe.kind,side:m.recipe.side,units:m.units,anchors:m.anchors,digits:m.digits},'appendage_landmarks.json');});
$('save-obj').onclick=safe(()=>download(new Blob([toOBJ(current())],{type:'text/plain'}),'appendage.obj'));
$('save-glb').onclick=safe(async()=>{const m=current(),b=$('save-glb');b.disabled=true;const g=new T.Group();try{g.add(mesh(m.segments[0]));g.userData={recipe:m.recipe,anchors:m.anchors,digits:m.digits,rigged:false};const glb=await new GLTFExporter().parseAsync(g,{binary:true});download(new Blob([glb],{type:'model/gltf-binary'}),'appendage.glb');}finally{clear(g);b.disabled=false;}});
$('load-recipe').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>65536)throw Error('Рецепт больше 64 КиБ');apply(JSON.parse(await f.text()));}catch(err){$('status').textContent=err.message;}finally{e.target.value='';}};
function resize(){const v=$('viewport');const w=Math.max(1,v.clientWidth),h=Math.max(1,v.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}new ResizeObserver(resize).observe($('viewport'));
apply(recipe);resize();renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
window.astraDigits={get model(){return model;},get recipe(){return recipe;},apply,renderer};
