// Real GLTFLoader + SkinnedMesh.getVertexPosition + optional driver.
// Compare each vertex against independently calculated two-bone LBS/DQ.
// This checks runtime CPU deformation, not GPU pixels or full clothing fit.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3,Quaternion,AnimationMixer,LoopOnce} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {correctiveDriver} from '../src/correctives.js';
async function load(path) {
  const b=await readFile(path);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
}
const dir=process.argv[2];
const spec=JSON.parse(await readFile(dir+'/report.json','utf8'));
const {scene}=await load(dir+'/model.glb');
const skin=scene.getObjectByName(spec.part),bone=scene.getObjectByName(spec.joint);
const driver=correctiveDriver(scene);
const axis=new Vector3().fromArray(spec.driver.axis),pos=skin.geometry.attributes.position;
const skinIndex=skin.geometry.attributes.skinIndex,skinWeight=skin.geometry.attributes.skinWeight;
const pivot=bone.getWorldPosition(new Vector3());
const descendants=new Set();bone.traverse(b=>descendants.add(b));
const delta=skin.geometry.morphAttributes.position[0];
assert(skin.geometry.morphTargetsRelative);
const v=new Vector3(),p=new Vector3(),linear=new Vector3(),goal=new Vector3(),q=new Quaternion();
let worst=0,seam=0;const rows=[];
for(const frac of [0,.25,.5,.75,1,1.15]) {
  const beta=spec.driver.angle*frac;
  bone.quaternion.setFromAxisAngle(axis,beta);
  driver();scene.updateMatrixWorld(true);skin.skeleton.update();
  const amount=Math.min(1,frac)**2;
  assert(Math.abs(skin.morphTargetInfluences[0]-amount)<1e-8);
  let e0=0,e1=0,count=0;
  const seen=new Map();
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i);
    let mix=0;
    for(let k=0;k<4;k++)if(descendants.has(skin.skeleton.bones[skinIndex.array[i*4+k]]))mix+=skinWeight.array[i*4+k];
    const x=p.clone().sub(pivot);
    linear.copy(x).applyAxisAngle(axis,beta).lerp(x,1-mix).add(pivot);
    q.set(axis.x*Math.sin(beta/2)*mix,axis.y*Math.sin(beta/2)*mix,axis.z*Math.sin(beta/2)*mix,1-mix+mix*Math.cos(beta/2)).normalize();
    goal.copy(x).applyQuaternion(q).add(pivot);
    const de=new Vector3().fromBufferAttribute(delta,i).multiplyScalar(amount);
    const expected=linear.clone().add(de.clone().applyAxisAngle(axis,beta).lerp(de,1-mix));
    skin.getVertexPosition(i,v);
    worst=Math.max(worst,v.distanceTo(expected));
    const key=p.toArray().join(',');
    if(seen.has(key)) seam=Math.max(seam,v.distanceTo(seen.get(key)));
    else seen.set(key,v.clone());
    if(delta.getX(i)||delta.getY(i)||delta.getZ(i)){e0+=linear.distanceToSquared(goal);e1+=v.distanceToSquared(goal);count++;}
  }
  rows.push({fraction:frac,baseRmsMm:Math.sqrt(e0/count)*1000,correctedRmsMm:Math.sqrt(e1/count)*1000});
}
assert(worst<2e-6,'runtime CPU parity');
assert(seam<1e-6,'morph seam');
assert(rows[4].correctedRmsMm<rows[4].baseRmsMm*.9);
bone.quaternion.setFromAxisAngle(axis,-spec.driver.angle);driver();assert.equal(skin.morphTargetInfluences[0],0);
bone.quaternion.identity();driver();assert.equal(skin.morphTargetInfluences[0],0);
let sampled=0,maxWeight=0;
if(process.argv[3]){
  const {animations}=await load(process.argv[3]);const mixer=new AnimationMixer(scene);
  for(const clip of animations){
    const action=mixer.clipAction(clip).setLoop(LoopOnce,1).play();action.paused=true;action.clampWhenFinished=true;
    for(let k=0;k<=20;k++){
      action.time=clip.duration*k/20;mixer.update(0);driver();scene.updateMatrixWorld(true);
      const w=skin.morphTargetInfluences[0];assert(Number.isFinite(w)&&w>=0&&w<=1);maxWeight=Math.max(maxWeight,w);sampled++;
    }
    action.stop();
  }
}
console.log('S3_RUNTIME '+JSON.stringify({joint:spec.joint,worstMm:worst*1000,seamMm:seam*1000,rows,animationSamples:sampled,maxWeight}));
