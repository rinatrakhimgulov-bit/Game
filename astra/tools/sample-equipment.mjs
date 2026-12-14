// Sample a native model and its own motion using the actual game mixer.
import {readFile} from 'node:fs/promises';
import {AnimationMixer,LoopOnce} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import assert from 'node:assert/strict';
async function load(path) {
  const b=await readFile(path);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
}
const cfg=JSON.parse(await readFile(process.argv[2],'utf8'));
const [{scene},{animations}]=await Promise.all([load(cfg.model),load(cfg.motion)]);
const skin=scene.getObjectByName(cfg.body);
assert(skin?.isSkinnedMesh,'Missing native body');
assert(!skin.morphTargetInfluences?.length,'Corrective body requires a morph-aware fitter');
const names=skin.skeleton.bones.map(b=>b.name), mixer=new AnimationMixer(scene);
assert(JSON.stringify(names)===JSON.stringify(cfg.joints),'Joint order');
const frames=[];
function sample(clip,phase,training){
  scene.updateMatrixWorld(true);skin.skeleton.update();
  const matrices=Array.from(skin.skeleton.boneMatrices);
  assert(matrices.every(Number.isFinite));
  frames.push({clip,phase,training,matrices});
}
sample('Bind',0,true);
for(const name of cfg.clips){
  const clip=animations.find(a=>a.name===name);assert(clip,'Missing clip '+name);
  const a=mixer.clipAction(clip).setLoop(LoopOnce,1).play();a.paused=true;a.clampWhenFinished=true;
  const phases=clip.duration?Array.from({length:cfg.samples},(_,i)=>i/(cfg.samples-1)):[0];
  for(let i=0;i<phases.length;i++){
    a.time=clip.duration*phases[i];mixer.update(0);sample(name,phases[i],i%2===0);
  }
  a.stop();
}
process.stdout.write(JSON.stringify(frames));
