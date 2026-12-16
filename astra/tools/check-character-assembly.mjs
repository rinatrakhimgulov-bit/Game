import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {assembleCharacter,inspectCharacterGLB,listSockets,exportCharacterGLB} from '../studio/character-assembly.js';
import {readFile,writeFile,mkdir} from 'node:fs/promises';

if(!globalThis.self)globalThis.self=globalThis;
if(!globalThis.FileReader)globalThis.FileReader=class{async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.();}};
const material=new T.MeshStandardMaterial({color:0x696b63});
const make=async(group,animations=[])=>new GLTFExporter().parseAsync(group,{binary:true,animations});
const g=new T.Group();g.name='test_rig';
const rig=new T.Bone();rig.name='root';const chest=new T.Bone();chest.name='chest';chest.position.y=.9;rig.add(chest);
const head=new T.Object3D();head.name='socket_head';head.position.set(0,.55,0);chest.add(head);
const armor=new T.Object3D();armor.name='socket_armor';armor.position.set(-.21,.4,0);chest.add(armor);
const box=new T.BoxGeometry(.37,.68,.26);box.translate(0,1.08,0);
const weights=new Float32Array(box.attributes.position.count*4),indexes=new Uint16Array(weights.length);
for(let i=0;i<weights.length;i+=4){weights[i]=1;indexes[i]=1;}
box.setAttribute('skinWeight',new T.BufferAttribute(weights,4));box.setAttribute('skinIndex',new T.BufferAttribute(indexes,4));
const torso=new T.SkinnedMesh(box,material);torso.name='base_torso';g.add(rig,torso);g.updateMatrixWorld(true);torso.bind(new T.Skeleton([rig,chest]));
const sway=new T.AnimationClip('body_sway',1.2,[new T.QuaternionKeyframeTrack('chest.quaternion',[0,.6,1.2],[0,0,0,1,...new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),.23).toArray(),0,0,0,1])]);
const base=await make(g,[sway]);
assert(listSockets(await new GLTFLoader().parseAsync(base,'')).includes('socket_head'));

const accessory=new T.Group();accessory.name='shoulder_pad';
const ref=new T.Group();ref.name='NEO_ATTACH';ref.position.set(.13,-.04,.025);
const plate=new T.Mesh(new T.BoxGeometry(.16,.11,.21),material);plate.name='metal';plate.position.copy(ref.position);accessory.add(plate,ref);
function slice(b){return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);}
const part=process.env.NEO_BLENDER_PART?slice(await readFile(process.env.NEO_BLENDER_PART)):await make(accessory);
assert.throws(()=>inspectCharacterGLB(new Uint8Array(64).buffer),/GLB/);
await assert.rejects(assembleCharacter(base,[{id:'pad',socket:'absent',data:part}]),/absent/);
await assert.rejects(assembleCharacter(base,[{id:'pad',socket:'socket_head',data:part},{id:'pad',socket:'socket_armor',data:part}]),/pad/);
const headFiles=process.argv.slice(2,4);
for(const [i,file] of headFiles.entries()){
 const face=await readFile(file);
 const faceGLB=face.buffer.slice(face.byteOffset,face.byteOffset+face.byteLength);
 const parts=[{id:'pad',socket:'socket_armor',data:part},{id:'face',socket:'socket_head',data:faceGLB,anchor:process.env.NEO_FACE_ROOT?'ROOT':'NEO_ATTACH'}];
 const assembled=await assembleCharacter(base,parts);
 const result=await exportCharacterGLB(assembled);
 const reloaded=await new GLTFLoader().parseAsync(result,'');
 const a=reloaded.scene.getObjectByName('socket_armor'),m=reloaded.scene.getObjectByName('pad__metal'),f=reloaded.scene.getObjectByName('face__head_skin');
 assert(f&&m&&a);
 const fa=reloaded.scene.getObjectByName('face__NEO_ATTACH');
 if(fa)assert(fa.getWorldPosition(new T.Vector3()).distanceTo(reloaded.scene.getObjectByName('socket_head').getWorldPosition(new T.Vector3()))<1e-5);
 assert(reloaded.scene.getObjectByName('base_torso').isSkinnedMesh);
 const coords=n=>n.getWorldPosition(new T.Vector3());
 assert(coords(a).distanceTo(coords(m))<1e-5,'module reference must align with socket');
 const old=coords(m),mix=new T.AnimationMixer(reloaded.scene);
 mix.clipAction(reloaded.animations.find(c=>c.name==='body_sway')).play();
 mix.clipAction(reloaded.animations.find(c=>c.name==='face__jaw_open_close')).play();
 mix.setTime(.6);reloaded.scene.updateMatrixWorld(true);
 assert(old.distanceTo(coords(m))>.03,'socket follows the animated rig');
 assert(f.morphTargetInfluences[0]>.4,'facial motion survives export/reimport');
 assert(coords(a).distanceTo(coords(m))<1e-5);
 console.log('NEO_CHARACTER_ASSEMBLY_PASS',file,result.byteLength);
 if(process.argv[4]){await mkdir(process.argv[4],{recursive:true});await writeFile(process.argv[4]+'/'+['human','creature'][i]+'-assembled.glb',Buffer.from(result));}
}
if(process.argv[4]){await writeFile(process.argv[4]+'/rig.glb',Buffer.from(base));await writeFile(process.argv[4]+'/shoulder.glb',Buffer.from(part));}
