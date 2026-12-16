import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {readCharacterGLB,disposeCharacter} from './character-assembly.js';
import {staticLodMesh,createStaticLod} from './static-lod.js';

const $=id=>document.getElementById(id);
const scene=new T.Scene();scene.background=new T.Color('#17222d');
const camera=new T.PerspectiveCamera(36,1,.002,100);
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));$('view').append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
scene.add(new T.HemisphereLight(0xf1f6ff,0x535f70,1.7));
for(const [x,y,z,p] of [[-2,3,4,2.4],[2,1,-1,.9]]){const l=new T.DirectionalLight(0xffffff,p);l.position.set(x,y,z);scene.add(l);}
function resize(){const view=$('view'),w=Math.max(1,view.clientWidth),h=Math.max(1,view.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe($('view'));resize();renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
let current,busy=false;
const msg=s=>$('status').textContent=s;
function show(lod){
 if(!current)return;
 current.active=lod;
 current.mesh.geometry=lod?current.reduced:current.original;
 current.mesh.material=lod?current.lodMaterial:current.material;
 $('lod-original').setAttribute('aria-pressed',String(!lod));$('lod-preview').setAttribute('aria-pressed',String(lod));
}
function release(){
 if(!current)return;
 show(false);scene.remove(current.asset.scene);disposeCharacter(current.asset.scene);
 current.reduced.dispose();current.lodMaterial.dispose();current=null;
}
function buttons(){
 for(const id of ['lod-run','lod-file','lod-ratio'])$(id).disabled=busy;
 for(const id of ['lod-original','lod-preview','lod-save'])$(id).disabled=busy||!current;
}
$('lod-file').onchange=()=>{
 release();buttons();$('lod-stats').textContent='';msg('Нажмите «Построить LOD».');
};
$('lod-original').onclick=()=>show(false);$('lod-preview').onclick=()=>show(true);
$('lod-run').onclick=async()=>{
 if(busy)return;
 const file=$('lod-file').files[0];
 if(!file||file.size>25*1024**2){msg('Выберите GLB до 25 МиБ.');return;}
 busy=true;buttons();msg('Упрощаю сетку…');
 let asset;
 try{
  asset=await readCharacterGLB(await file.arrayBuffer());const mesh=staticLodMesh(asset.scene,asset.animations);
  const lod=await createStaticLod(mesh.geometry,+$('lod-ratio').value);
  release();
  const lodMaterial=mesh.material.clone();lodMaterial.normalMap=null;lodMaterial.needsUpdate=true;
  current={asset,mesh,original:mesh.geometry,material:mesh.material,reduced:lod.geometry,lodMaterial,active:false};
  scene.add(asset.scene);asset=null;show(true);
  const box=new T.Box3().setFromObject(current.asset.scene),center=box.getCenter(new T.Vector3()),d=Math.max(.001,box.getSize(new T.Vector3()).length());
  camera.near=d/1000;camera.far=d*30;camera.updateProjectionMatrix();
  controls.target.copy(center);camera.position.copy(center).addScaledVector(new T.Vector3(.6,.65,1.8),d);controls.update();
  $('lod-stats').textContent=lod.before+' → '+lod.after+' треугольников · цель '+lod.target+' · ошибка упрощения '+(100*lod.error).toFixed(2)+'%';
  msg(lod.after>lod.target?'Готово. Для сохранения формы и границ остановились выше цели.':'Готово. Можно сравнить оригинал и LOD при том же свете.');
 }catch(e){if(asset)disposeCharacter(asset.scene);msg(e.message);}finally{busy=false;buttons();}
};
$('lod-save').onclick=async()=>{
 if(!current||busy)return;
 busy=true;buttons();const before=current.active;
 try{
  show(true);
  const glb=await new GLTFExporter().parseAsync(current.asset.scene,{binary:true});
  const a=document.createElement('a'),u=URL.createObjectURL(new Blob([glb],{type:'model/gltf-binary'}));
  a.href=u;a.download='neo-static-lod.glb';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);
 }catch(e){msg(e.message);}finally{show(before);busy=false;buttons();}
};
