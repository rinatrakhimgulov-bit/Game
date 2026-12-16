import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {headPreset} from '../studio/head-expression.js';
import {createJawHead,mouthOpening,poseJaw} from '../studio/head-jaw.js';
import {exportJawGLB} from '../studio/head-jaw-asset.js';
import {auditSurface} from '../studio/volume-fusion.js';
import {writeFileSync} from 'node:fs';

if(!globalThis.self)globalThis.self=globalThis;
if(!globalThis.FileReader)globalThis.FileReader=class {
 async readAsArrayBuffer(blob){
  try{this.result=await blob.arrayBuffer();this.onloadend?.();}
  catch(e){this.onerror?.(e);}
 }
};
for(const kind of ['human','creature']){
 const model=createJawHead(headPreset(kind,112)),base=model.segments[0],open=poseJaw(model,24);
 for(const w of [0,.25,.5,.75,1]){
  const m={...base,positions:base.positions.map((x,i)=>x+(open.positions[i]-x)*w)},a=auditSurface(m);
  assert(a.components===1&&!a.boundary&&!a.nonManifold&&!a.degenerate&&!a.orientationErrors&&a.volume>0,JSON.stringify({kind,w,a}));
 }
 const binary=await exportJawGLB(model);
 assert.equal(new DataView(binary).getUint32(0,true),0x46546c67);
 const loaded=await new GLTFLoader().parseAsync(binary,'');
 assert.equal(loaded.animations.length,1);
 const skin=loaded.scene.getObjectByName('head_skin');
 assert.equal(skin.morphTargetInfluences.length,1);
 assert.equal(skin.geometry.attributes.position.count,base.positions.length/3);
 const m=new T.AnimationMixer(loaded.scene), clip=loaded.animations[0], action=m.clipAction(clip).setLoop(T.LoopOnce,1);
 action.clampWhenFinished=true;action.play();
 const dot=new T.Vector3(),lower=model.samples[1]/3,upper=model.samples[0]/3;
 const gap=()=>skin.getVertexPosition(upper,dot).y-skin.getVertexPosition(lower,dot).y;
 m.setTime(0);const initial=gap();m.setTime(.95);const peak=gap();m.setTime(1.59);const end=gap();
 assert(Math.abs(initial-mouthOpening(model,base))<.0001);
 assert(Math.abs(peak-mouthOpening(model,open))<.0001&&peak>initial+.007);
 assert(Math.abs(end-initial)<.0006);
 if(process.argv[2])writeFileSync(process.argv[2]+'/'+kind+'.glb',Buffer.from(binary));
 console.log('NEO_JAW_GLB_REOPEN',kind,binary.byteLength,{initial,peak,end});
}
