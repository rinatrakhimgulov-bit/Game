// Native runtime grip pose export for independent geometry verification.
// Research-only: never modify model, motion, socket catalog or game assets.
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Vector3, Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import assert from 'node:assert/strict';
const cfg=JSON.parse(await readFile(process.argv[2],'utf8')),out=process.argv[3];
async function load(path,sha) {
  const b=await readFile(path);
  assert.equal(createHash('sha256').update(b).digest('hex'),sha,'Source bytes changed');
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
}
const {scene}=await load(cfg.model,cfg.sourceSha256);
const {animations}=await load(cfg.motion,cfg.motionSha256);
await load(cfg.prop,cfg.propSha256);
const mesh=scene.getObjectByName(cfg.body);
assert(mesh?.isSkinnedMesh&&!mesh.morphTargetInfluences?.length);
const hand=scene.getObjectByName(cfg.hand);assert(hand?.isBone);
const names=mesh.skeleton.bones.map(b=>b.name),bones=new Set();hand.traverse(b=>{if(b.isBone)bones.add(b.name)});
const ids=mesh.geometry.attributes.skinIndex,weights=mesh.geometry.attributes.skinWeight;
const active=Array.from({length:ids.count},(_,i)=>[0,1,2,3].reduce((s,k)=>s+(bones.has(names[ids.array[i*4+k]])?weights.array[i*4+k]:0),0)>.45);
const tris=mesh.geometry.index.array,used=new Set();
for(let i=0;i<tris.length;i+=3)if(active[tris[i]]||active[tris[i+1]]||active[tris[i+2]])for(let k=0;k<3;k++)used.add(tris[i+k]);
const vertexIds=[...used].sort((a,b)=>a-b);
assert(vertexIds.length>0&&cfg.controls.length===cfg.axes.length&&cfg.roots.length===cfg.spread.length);
const p=cfg.parameters,n=cfg.controls.length;
assert(p.length===6+n+cfg.roots.length&&p.every(Number.isFinite));
const center=new Vector3().fromArray(cfg.socket.position).addScaledVector(new Vector3().fromArray(p.slice(0,3)),cfg.maxShiftMm/1000);
function rotation(vec,angle){const v=new Vector3().fromArray(vec);return new Quaternion().setFromAxisAngle(v.clone().normalize(),v.length()*angle)}
const propRotation=rotation(p.slice(3,6),cfg.maxAngleDeg*Math.PI/180).multiply(new Quaternion().fromArray(cfg.socket.rotation)).invert();
const mixer=new AnimationMixer(scene),frames=[],positions=[],q=new Vector3();
for(const name of cfg.clips){
  const clip=animations.find(a=>a.name===name);assert(clip,name);
  const a=mixer.clipAction(clip).setLoop(LoopOnce,1).play();a.paused=true;a.clampWhenFinished=true;
  const phases=clip.duration?Array.from({length:cfg.samples},(_,i)=>i/(cfg.samples-1)):[0];
  for(const phase of phases){
    a.time=phase*clip.duration;mixer.update(0);
    for(let i=0;i<n;i++)scene.getObjectByName(cfg.controls[i]).quaternion.copy(rotation(cfg.axes[i],p[6+i]));
    for(let i=0;i<cfg.roots.length;i++)scene.getObjectByName(cfg.roots[i]).quaternion.premultiply(rotation(cfg.spread[i],p[6+n+i]));
    scene.updateMatrixWorld(true);mesh.skeleton.update();
    for(const i of vertexIds){mesh.getVertexPosition(i,q);mesh.localToWorld(q);hand.worldToLocal(q);q.sub(center).applyQuaternion(propRotation);positions.push(q.x,q.y,q.z);}
    frames.push({clip:name,phase});
  }
  a.stop();
}
assert(positions.every(Number.isFinite));
await mkdir(out,{recursive:true});
await writeFile(out+'/positions.f32',Buffer.from(new Float32Array(positions).buffer));
await writeFile(out+'/runtime.json',JSON.stringify({frames,vertexIds,sourceSha256:cfg.sourceSha256,motionSha256:cfg.motionSha256,propSha256:cfg.propSha256},null,2));
console.log('GRIP_RUNTIME',JSON.stringify({frames:frames.length,vertices:vertexIds.length,values:positions.length,installed:false}));
