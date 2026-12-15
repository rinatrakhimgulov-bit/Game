// A10: authored world-space props. The photographic backdrop remains separate.
// Bounded primitives are deliberately reusable proxies, not reconstructed buildings.
import * as T from 'three';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const surfaces={
 concrete:{color:0x55595a,roughness:.91,metalness:.02},
 darkConcrete:{color:0x30383b,roughness:.96,metalness:.01},
 steel:{color:0x444c4e,roughness:.73,metalness:.65},
 rust:{color:0x61463a,roughness:.87,metalness:.25}
};
export const clinicLayout=Object.freeze([
 {id:'left-base',type:'box',surface:'darkConcrete',position:[-2.15,.16,-1.25],size:[.72,.32,.78],yaw:.08},
 {id:'left-pillar',type:'box',surface:'concrete',position:[-2.16,.85,-1.25],size:[.48,1.08,.54],yaw:.08},
 {id:'right-base',type:'box',surface:'darkConcrete',position:[2.15,.14,-1.5],size:[.85,.28,.66],yaw:-.12},
 {id:'right-block',type:'box',surface:'concrete',position:[2.12,.47,-1.5],size:[.68,.46,.54],yaw:-.12},
 {id:'right-pipe',type:'cylinder',surface:'rust',position:[2.14,.91,-1.5],size:[.055,.66,.055],yaw:0},
 {id:'rear-pipe',type:'cylinder',surface:'steel',position:[-2.48,.85,-1.55],size:[.045,1.6,.045],yaw:0},
 {id:'near-rubble-1',type:'box',surface:'concrete',position:[-2.20,.10,1.5],size:[.42,.20,.30],yaw:.42},
 {id:'near-rubble-2',type:'box',surface:'darkConcrete',position:[2.25,.075,1.6],size:[.36,.15,.25],yaw:-.36}
]);
export function validateLayout(input){
 if(!Array.isArray(input)||input.length>48)throw Error('Максимум 48 объектов');
 const ids=new Set();
 return input.map(o=>{
  if(!o||typeof o.id!=='string'||!/^[-a-zA-Z0-9_]{1,48}$/.test(o.id)||ids.has(o.id))throw Error('Некорректный ID объекта');
  ids.add(o.id);
  if(!['box','cylinder'].includes(o.type)||!Object.hasOwn(surfaces,o.surface))throw Error('Неизвестный тип или поверхность');
  if(!Array.isArray(o.position)||o.position.length!==3||!finite(o.position[0],-8,8)||!finite(o.position[1],0,5)||!finite(o.position[2],-6,5))throw Error('Некорректная позиция');
  if(!Array.isArray(o.size)||o.size.length!==3||!o.size.every(v=>finite(v,.025,4))||!finite(o.yaw,-Math.PI,Math.PI))throw Error('Некорректный размер или поворот');
  if(o.position[1]-o.size[1]/2<-.015)throw Error('Объект проходит сквозь пол');
  return {id:o.id,type:o.type,surface:o.surface,position:[...o.position],size:[...o.size],yaw:o.yaw};
 });
}
export function createArenaGeometry(scene){
 const root=new T.Group();root.name='A10 authored environment props';root.visible=false;scene.add(root);
 const materials=Object.fromEntries(Object.entries(surfaces).map(([k,v])=>[k,new T.MeshStandardMaterial(v)]));
 const original=Object.fromEntries(Object.entries(materials).map(([k,m])=>[k,{color:m.color.clone(),roughness:m.roughness}]));
 let wetness=0;
 function setWetness(value){
  if(value===wetness)return;wetness=value;
  for(const [k,m] of Object.entries(materials)){const b=original[k];m.color.copy(b.color).multiplyScalar(1-.24*value);m.roughness=T.MathUtils.lerp(b.roughness,k==='steel'?.22:.38,value);}
 }
 const box=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(.5,.5,1,12);
 const probe=new T.Mesh(box,materials.concrete);probe.name='occlusion-test';probe.castShadow=true;probe.receiveShadow=true;
 probe.scale.set(.72,1.15,.28);probe.position.set(-.91,.575,.8);root.add(probe);
 const group=new T.Group(),customGroup=new T.Group();root.add(group,customGroup);
 let layout=[];
 function build(target,items){
  target.clear();
  for(const item of items){
   const mesh=new T.Mesh(item.type==='box'?box:cylinder,materials[item.surface]);
   mesh.name=item.id;mesh.position.fromArray(item.position);mesh.scale.fromArray(item.size);mesh.rotation.y=item.yaw;
   mesh.castShadow=true;mesh.receiveShadow=true;target.add(mesh);
  }
 }
 build(group,validateLayout(clinicLayout));
 let mode='off';
 function setLayout(items){layout=validateLayout(items);build(customGroup,layout);return layout.map(o=>({...o,position:[...o.position],size:[...o.size]}));}
 function configure(o){
  mode=o?.enabled===true&&['clinic','custom','probe'].includes(o.geometryMode)?o.geometryMode:'off';
  root.visible=mode!=='off';group.visible=mode==='clinic';customGroup.visible=mode==='custom';probe.visible=mode==='probe';
  if(mode==='probe'){
   probe.position.x=Number.isFinite(o.propX)?clamp(o.propX,-2.5,2.5):-.91;
   probe.position.z=Number.isFinite(o.propZ)?clamp(o.propZ,-2.5,2.5):.8;
  }
 }
 function obstacles(){
  const meshes=mode==='probe'?[probe]:mode==='clinic'?group.children:mode==='custom'?customGroup.children:[];
  return meshes.map(m=>{const c=Math.cos(m.rotation.y),s=Math.sin(m.rotation.y);return {x:m.position.x,z:m.position.z,hx:m.scale.x*.5,hz:m.scale.z*.5,top:m.position.y+m.scale.y*.5,c,s,cylinder:m.geometry===cylinder};});
 }
 function stats(){return {wetness,roughness:materials.concrete.roughness,mode,objects:mode==='probe'?1:mode==='clinic'?group.children.length:mode==='custom'?customGroup.children.length:0,probe:probe.position.toArray()};}
 return {root,configure,setWetness,obstacles,setLayout,stats,getLayout:()=>layout.map(o=>({...o,position:[...o.position],size:[...o.size]}))};
}
