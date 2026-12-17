import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {readCharacterGLB,disposeCharacter} from './character-assembly.js';
import {readGlbManifest,inspectGlbManifest} from './asset-inspector.mjs';

const $=id=>document.getElementById('asset-'+id),status=s=>$('status').textContent=s;
let report=null,asset=null,mode='material',mixer=null,action=null,helper=null,token=0,renderer=null,scene=null,camera=null,orbit=null;
const savedMaterials=new Map();
const clay=new T.MeshStandardMaterial({color:0xb1b5b8,roughness:.72,side:T.DoubleSide});
const wire=new T.MeshBasicMaterial({color:0x84e8dc,wireframe:true});
function initialize(){
 if(renderer)return;
 const view=$('view'),r=new T.WebGLRenderer({antialias:true});
 scene=new T.Scene();scene.background=new T.Color('#141e28');camera=new T.PerspectiveCamera(36,1,.003,100);
 r.setPixelRatio(Math.min(window.devicePixelRatio||1,2));view.append(r.domElement);
 orbit=new OrbitControls(camera,r.domElement);orbit.enableDamping=true;
 scene.add(new T.HemisphereLight(0xe4f0ff,0x535f70,2));
 const key=new T.DirectionalLight(0xffffff,2.4);key.position.set(3,4,5);scene.add(key);
 renderer=r;
 new ResizeObserver(()=>{
  const w=Math.max(view.clientWidth,1),h=Math.max(view.clientHeight,1);
  r.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();r.render(scene,camera);
 }).observe(view);
 r.setAnimationLoop(()=>{orbit.update();r.render(scene,camera);});
}
function style(){
 for(const [mesh,material] of savedMaterials)mesh.material=mode==='material'?material:mode==='clay'?clay:wire;
 if(helper)helper.visible=$('bones').checked;
}
function release(){
 if(!asset)return;
 mixer.stopAllAction();mixer.uncacheRoot(asset.scene);
 for(const [mesh,material] of savedMaterials)mesh.material=material;
 savedMaterials.clear();
 if(helper){scene.remove(helper);helper.dispose();helper=null;}
 scene.remove(asset.scene);disposeCharacter(asset.scene);asset=null;mixer=null;action=null;
}
function section(title,entries,open=false){
 const details=document.createElement('details'),head=document.createElement('summary'),list=document.createElement('ol');
 details.open=open;head.textContent=title+' ('+entries.length+')';
 for(const item of entries.slice(0,200)){const li=document.createElement('li');li.textContent=item;list.append(li);}
 if(entries.length>200){const li=document.createElement('li');li.textContent='Остальные строки доступны в JSON.';list.append(li);}
 details.append(head,list);$('sections').append(details);
}
function details(){
 const t=report.totals;const morphs=report.geometry.reduce((n,g)=>n+g.morphTargets,0);
 $('summary').value=t.triangles.toLocaleString('ru-RU')+' треуг. в файле · '+t.vertices.toLocaleString('ru-RU')+' вершин · '+t.jointNodes+' костей · '+report.materials.length+' материалов · '+report.animations.length+' клипов';
 if(t.sceneTriangles!==null)$('summary').value+=' · '+t.sceneTriangles.toLocaleString('ru-RU')+' треуг. в сцене по умолчанию';
 $('summary').value+=' · '+morphs+' морф-целей по секциям';
 $('sections').replaceChildren();
 section('Геометрия',report.geometry.map(g=>g.name+' / '+(g.primitive+1)+' · '+g.triangles+' треуг. · '+g.vertices+' вершин · UV: '+g.uvSets.length+' · наборов весов: '+g.skinWeightSets.length+' · морфов: '+g.morphTargets),true);
 section('Материалы',report.materials.map(m=>m.name+' · '+(m.maps.map(x=>x.slot).join(', ')||'без карт')));
 section('Изображения',report.images.map(i=>i.name+(i.mimeType?' · '+i.mimeType:'')+(i.encodedBytes!==null?' · '+i.encodedBytes+' байт в GLB':'')));
 section('Скелет',report.skeletons.map(s=>s.name+' · '+s.jointCount+' костей: '+s.joints.map(j=>j.name).join(', ')));
 section('Анимации',report.animations.map(a=>a.name+' · '+(a.duration===null?'длина не указана':a.duration.toFixed(3)+' с')+' · '+Object.entries(a.channels).map(([k,v])=>k+': '+v).join(', ')));
}
function setClip(){
 if(!asset)return;
 mixer.stopAllAction();action=null;
 const clip=asset.animations[Number($('clips').value)];
 $('time').disabled=!clip;
 if(clip){action=mixer.clipAction(clip).reset().play();action.paused=true;action.setLoop(T.LoopOnce,1);$('time').max=clip.duration;$('time').value=0;mixer.update(0);}
}
$('mode').onchange=()=>{mode=$('mode').value;style();};
$('bones').onchange=style;$('clips').onchange=setClip;
$('time').oninput=()=>{if(action){action.time=Number($('time').value);mixer.update(0);}};
async function loadFile(file){
 if(!file)return;
 if(file.size>25*1024**2){status('Файл больше 25 МиБ.');return;}
 const epoch=++token;let next=null;
 try{
  status('Читаю GLB…');
  const bytes=await file.arrayBuffer(),data=inspectGlbManifest(readGlbManifest(bytes),bytes.byteLength);
  if(epoch!==token)return;
  release();report={file:file.name,...data};details();$('save').disabled=false;
  for(const id of ['mode','bones','clips','time'])$(id).disabled=true;
  try{
   initialize();next=await readCharacterGLB(bytes);
   if(epoch!==token)return;
   asset=next;next=null;scene.add(asset.scene);mixer=new T.AnimationMixer(asset.scene);
   asset.scene.traverse(o=>{if(o.isMesh)savedMaterials.set(o,o.material);});
   const box=new T.Box3().setFromObject(asset.scene), center=box.isEmpty()?new T.Vector3():box.getCenter(new T.Vector3()),d=Math.max(.01,box.getSize(new T.Vector3()).length());
   camera.near=d/1000;camera.far=d*30;camera.updateProjectionMatrix();
   camera.position.copy(center).addScaledVector(new T.Vector3(.5,.4,1.8),d);orbit.target.copy(center);orbit.update();
   $('mode').value='material';mode='material';$('mode').disabled=false;$('bones').checked=false;
   if(report.totals.jointNodes){helper=new T.SkeletonHelper(asset.scene);scene.add(helper);$('bones').disabled=false;}
   $('clips').replaceChildren(...asset.animations.map((c,i)=>new Option(c.name||'Клип '+i,i)));$('clips').disabled=!asset.animations.length;
   style();setClip();status('Готово: '+file.name);
  }catch(e){if(epoch===token)status('Паспорт готов. Просмотр не запустился: '+e.message);}
 }catch(e){if(epoch===token)status(e.message);}
 finally{if(next)disposeCharacter(next.scene);}
}
$('file').onchange=()=>loadFile($('file').files[0]);
if(new URLSearchParams(location.search).get('generated')==='1'){(async()=>{try{const cache=await caches.open('neo-generated-v1');const key=new URL('./generated.glb',location.href);const response=await cache.match(key);if(!response)throw Error('Модель не найдена');await loadFile(new File([await response.blob()],'neo-generated.glb'));await cache.delete(key);}catch(e){status(e.message);}})();}
$('save').onclick=()=>{
 if(!report)return;
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
 a.href=url;a.download='neo-asset-passport.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
