import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {poseJaw,JAW_MAX_DEG} from './head-jaw.js';

export function makeJawAsset(model,wireframe=false){
 const group=new T.Group();group.name='neo_head_jaw';
 const skin=model.segments[0],open=poseJaw(model,JAW_MAX_DEG);
 for(const s of model.segments){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(s.positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(s.uv,2));
  g.setIndex(s.indices);g.computeVertexNormals();
  const isSkin=s===skin;
  if(isSkin){
   const posed=new T.BufferGeometry();
   posed.setAttribute('position',new T.Float32BufferAttribute(open.positions,3));
   posed.setIndex(s.indices);posed.computeVertexNormals();
   g.morphTargetsRelative=true;
   const delta=new T.Float32BufferAttribute(open.positions.map((x,i)=>x-s.positions[i]),3);
   const norms=new T.Float32BufferAttribute(posed.attributes.normal.array.map((x,i)=>x-g.attributes.normal.array[i]),3);
   delta.name=norms.name='jaw_open';
   g.morphAttributes.position=[delta];g.morphAttributes.normal=[norms];
   posed.dispose();
  }
  const m=new T.Mesh(g,new T.MeshStandardMaterial({color:isSkin?0xb8a194:0xe1e7eb,roughness:.7,wireframe}));
  m.name=s.name;group.add(m);if(isSkin)m.frustumCulled=false;
 }
 const attachment=new T.Object3D();attachment.name='NEO_ATTACH';attachment.position.set(...model.anchors.neck_attachment);group.add(attachment);
 const times=[0,.18,.4,.65,.95,1.22,1.45,1.6],values=[0,.1,.5,.92,1,.6,.16,0];
 const clip=new T.AnimationClip('jaw_open_close',1.6,[new T.NumberKeyframeTrack('head_skin.morphTargetInfluences',times,values)]);
 group.userData={recipe:model.recipe,jawPivot:model.anchors.skull_jaw_pivot,previewMorph:true,rigged:false};
 return {group,clip,skin:group.children[0]};
}
export async function exportJawGLB(model){
 const asset=makeJawAsset(model);
 try{return await new GLTFExporter().parseAsync(asset.group,{binary:true,animations:[asset.clip]});}
 finally{for(const m of asset.group.children){m.geometry?.dispose();m.material?.dispose();}}
}
