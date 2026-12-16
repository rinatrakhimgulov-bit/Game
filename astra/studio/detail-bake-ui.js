import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {readCharacterGLB,disposeCharacter} from './character-assembly.js';
import {projectDetailNormals} from './detail-projection.js';
import {stageBakedDetail} from './detail-bake-handoff.js';

const $=id=>document.getElementById(id);
const scene=new T.Scene();scene.background=new T.Color('#17222d');
const camera=new T.PerspectiveCamera(36,1,.002,100);
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));$('view').append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
scene.add(new T.HemisphereLight(0xf1f6ff,0x535f70,1.7));
for(const [x,y,z,p] of [[-2,3,4,2.4],[2,1,-1,.9]]){const l=new T.DirectionalLight(0xffffff,p);l.position.set(x,y,z);scene.add(l);}
let current=null,busy=false;
const msg=s=>$('status').textContent=s;
function resize(){const view=$('view'),w=Math.max(1,view.clientWidth),h=Math.max(1,view.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe($('view'));resize();renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
function onlyMesh(asset){
 const meshes=[];let invalid=false;asset.scene.traverse(o=>{if(o.isMesh)meshes.push(o);if(o.isSkinnedMesh||o.isCamera||o.isLight||o.isBone)invalid=true;});
 if(meshes.length!==1||invalid||asset.animations.length||meshes[0].morphTargetInfluences?.length||Array.isArray(meshes[0].material))throw Error('Нужны одиночная статическая сетка и один материал');
 asset.scene.updateMatrixWorld(true);
 const m=meshes[0].matrixWorld,scale=new T.Vector3().setFromMatrixScale(m);
 if(m.determinant()<1e-8||Math.max(scale.x,scale.y,scale.z)-Math.min(scale.x,scale.y,scale.z)>1e-5)throw Error('Примените масштаб модели: нужен равномерный положительный масштаб.');
 return meshes[0];
}
function release(){
 if(!current)return;
 scene.remove(current.asset.scene);disposeCharacter(current.asset.scene);
 current.original.dispose();current.normalMap?.dispose();current.originalMap?.dispose();current=null;
}
function buttons(on,exp=on){for(const id of ['bake-before','bake-after','bake-png'])$(id).disabled=!on;for(const id of ['bake-glb','bake-transfer'])$(id).disabled=!exp;}
function show(after){if(!current)return;current.mesh.material.normalMap=after?current.normalMap:current.originalMap;current.mesh.material.needsUpdate=true;}
function download(blob,name){const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);}
$('bake-run').onclick=async()=>{
 if(busy)return;
 const lowFile=$('bake-low').files[0],highFile=$('bake-high').files[0];if(!lowFile||!highFile){msg('Выберите два GLB.');return;}
 if(lowFile.size>25*1024**2||highFile.size>25*1024**2){msg('Размер каждого GLB не более 25 МиБ.');return;}
 busy=true;$('bake-run').disabled=true;release();buttons(false);$('bake-stats').textContent='';$('bake-progress').value=0;
 let low=null,high=null,lg=null,hg=null;
 try{
  msg('Читаю GLB и строю лучи…');
  low=await readCharacterGLB(await lowFile.arrayBuffer());
  high=await readCharacterGLB(await highFile.arrayBuffer());
  const m=onlyMesh(low),source=onlyMesh(high);
  lg=m.geometry.clone().applyMatrix4(m.matrixWorld);hg=source.geometry.clone().applyMatrix4(source.matrixWorld);
  const baked=await projectDetailNormals(lg,hg,{resolution:+$('bake-size').value,cage:+$('bake-cage').value,progress:v=>$('bake-progress').value=v,yieldWork:()=>new Promise(r=>requestAnimationFrame(r))});
  const canvas=document.createElement('canvas');canvas.width=canvas.height=baked.size;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(baked.pixels),baked.size,baked.size),0,0);
  const normalMap=new T.CanvasTexture(canvas);normalMap.flipY=false;normalMap.colorSpace=T.NoColorSpace;
  const original=m.geometry,old=m.material.normalMap;
  m.geometry=baked.geometry.applyMatrix4(m.matrixWorld.clone().invert());
  current={asset:low,mesh:m,original,originalMap:old,normalMap,canvas,canExport:baked.stats.coverage>=.95};
  scene.add(low.scene);low=null;show(true);
  const b=new T.Box3().setFromObject(current.asset.scene),center=b.getCenter(new T.Vector3()),d=Math.max(.001,b.getSize(new T.Vector3()).length());
  camera.near=d/1000;camera.far=d*30;camera.updateProjectionMatrix();
  controls.target.copy(center);camera.position.copy(center).addScaledVector(new T.Vector3(.6,.65,1.8),d);controls.update();
  const s=baked.stats;$('bake-stats').textContent=s.highTriangles.toLocaleString('ru-RU')+' → '+s.lowTriangles.toLocaleString('ru-RU')+' треугольников · попадания '+(100*s.coverage).toFixed(1)+'%';
  msg(current.canExport?'Готово. Сравните рельеф при том же свете.':'Покрытие ниже 95%. Сверьте положение моделей или измените расстояние. Экспорт GLB отключён.');
  buttons(true,current.canExport);
 }catch(e){msg(e.message);}finally{lg?.dispose();hg?.dispose();if(low)disposeCharacter(low.scene);if(high)disposeCharacter(high.scene);busy=false;$('bake-run').disabled=false;}
};
$('bake-before').onclick=()=>show(false);$('bake-after').onclick=()=>show(true);
$('bake-png').onclick=()=>current?.canvas.toBlob(b=>{if(b)download(b,'neo-normal.png');},'image/png');
async function exportBaked(accept,failed){
 if(!current?.canExport||busy)return;
 busy=true;$('bake-run').disabled=true;
 for(const id of ['bake-before','bake-after','bake-glb','bake-transfer'])$(id).disabled=true;
 const prior=current.mesh.material.normalMap;
 try{show(true);const glb=await new GLTFExporter().parseAsync(current.asset.scene,{binary:true});await accept(glb);}
 catch(e){msg(failed+e.message);}
 finally{current.mesh.material.normalMap=prior;current.mesh.material.needsUpdate=true;busy=false;$('bake-run').disabled=false;buttons(true);}
}
$('bake-glb').onclick=()=>exportBaked(glb=>download(new Blob([glb],{type:'model/gltf-binary'}),'neo-baked-detail.glb'),'');
$('bake-transfer').onclick=()=>exportBaked(async glb=>{
 const token=await stageBakedDetail(glb),head=new URL('./head.html',location.href);
 head.searchParams.set('baked',token);head.hash='character-assembly';location.assign(head);
},'Не удалось передать деталь. Сохраните «Игровой GLB» и откройте его в сборке. ');
