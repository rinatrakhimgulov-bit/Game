import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { geometryInfo } from './character.js';

// GLB contains the selected meshes only. Freeze coverage on the clone and
// strip lab-only metadata rather than exporting the hidden body index tail.
export async function makeGLB(engine,cfg){
  const copy=clone(engine.model);
  copy.rotation.set(0,0,0);
  copy.position.set(0,0,0);
  const scene=new T.Scene();
  scene.add(copy);
  const skin=copy.getObjectByProperty('isSkinnedMesh',true).skeleton;
  skin.pose();
  const materials=new Map();
  copy.traverseVisible(m=>{
    if(!m.isMesh)return;
    const g=m.geometry;
    if(g.index&&g.drawRange.count<g.index.count){
      const {start,count}=g.drawRange;
      m.geometry=g.clone();
      m.geometry.setIndex(new T.BufferAttribute(g.index.array.slice(start,start+count),1));
      m.geometry.setDrawRange(0,Infinity);
      delete m.userData.regions;
    }
    const original=m.material;
    if(!materials.has(original)){
      const mat=original.clone();
      mat.userData={};
      materials.set(original,mat);
    }
    m.material=materials.get(original);
  });
  scene.userData.astra={version:1,source:cfg.who,title:cfg.title,kind:'studio-review'};
  scene.updateMatrixWorld(true);
  return new GLTFExporter().parseAsync(scene,{
    binary:true,trs:true,onlyVisible:true,animations:engine.animations,maxTextureSize:2048
  });
}

export async function checkGLB(data,engine){
  const {scene,animations}=await new GLTFLoader().parseAsync(data,'');
  const meshes=[],textures=new Set(),bones=new Set();
  let bad=0,maxWeightError=0;
  scene.traverseVisible(m=>{
    if(!m.isMesh)return;
    meshes.push(m);
    for(const tex of Object.values(m.material))if(tex?.isTexture)textures.add(tex);
    const g=m.geometry,{position,skinWeight,skinIndex}=g.attributes;
    if(!position.array.every(Number.isFinite)||!g.attributes.normal.array.every(Number.isFinite))bad++;
    if(!m.isSkinnedMesh)return;
    for(const bone of m.skeleton.bones)bones.add(bone.name);
    for(let i=0;i<position.count;i++){
      let total=0;
      for(let j=0;j<4;j++){
        const w=skinWeight.getComponent(i,j);
        if(!Number.isFinite(w)||w<0||skinIndex.getComponent(i,j)>=m.skeleton.bones.length)bad++;
        total+=w;
      }
      maxWeightError=Math.max(maxWeightError,Math.abs(1-total));
    }
  });
  const result=geometryInfo(meshes),expected=geometryInfo(engine.meshes);
  const mixer=new T.AnimationMixer(scene);
  let samples=0;
  for(const clip of animations){
    const original=engine.animations.find(c=>c.name===clip.name);
    if(!original||original.tracks.length!==clip.tracks.length)bad++;
    const action=mixer.clipAction(clip).play();
    for(const phase of [.05,.46,.9]){
      action.time=phase*clip.duration;
      mixer.update(0);scene.updateMatrixWorld(true);
      for(const m of meshes.filter(m=>m.isSkinnedMesh)){
        const n=m.geometry.attributes.position.count;
        for(let i=0;i<n;i+=Math.max(1,Math.floor(n/32))){
          const p=m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld);
          if(!Number.isFinite(p.lengthSq())||p.lengthSq()>36)bad++;
          samples++;
        }
      }
    }
    action.stop();
  }
  mixer.uncacheRoot(scene);
  for(const m of meshes){m.geometry.dispose();m.material.dispose();m.skeleton?.dispose();}
  for(const t of textures)t.dispose();
  if(bad||maxWeightError>.002||result.triangles!==expected.triangles||
    result.vertices!==expected.vertices||result.bones!==expected.bones||animations.length!==engine.clips.length)
    throw Error('GLB не прошёл проверку '+JSON.stringify({result,expected,bad,maxWeightError}));
  return {...result,clips:animations.length,samples,maxWeightError,bytes:data.byteLength,textures:textures.size};
}
