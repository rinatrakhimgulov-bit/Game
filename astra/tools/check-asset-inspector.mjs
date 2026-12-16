import assert from 'node:assert/strict';
import {readGlbManifest,inspectGlbManifest} from '../studio/asset-inspector.mjs';
function glb(x){
 const b=Buffer.from(JSON.stringify(x));const n=Math.ceil(b.length/4)*4;const dst=Buffer.alloc(20+n,32);
 dst.write('glTF');dst.writeUInt32LE(2,4);dst.writeUInt32LE(dst.length,8);dst.writeUInt32LE(n,12);dst.write('JSON',16);b.copy(dst,20);return dst;
}
const sample={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,1]}],nodes:[{name:'body',mesh:0,skin:0,children:[2]},{mesh:0},{name:'joint'}],
 accessors:[{count:24},{count:36},{count:5,min:[0],max:[2.5]}],
 meshes:[{name:'shell',primitives:[{attributes:{POSITION:0,NORMAL:0,TEXCOORD_0:0,JOINTS_0:0,WEIGHTS_0:0},indices:1,material:0,targets:[{POSITION:0}]},{attributes:{POSITION:0},indices:1,mode:1}]}],
 materials:[{name:'cloth',normalTexture:{index:0},pbrMetallicRoughness:{baseColorTexture:{index:0}}}],
 textures:[{source:0}],images:[{name:'atlas',mimeType:'image/png',bufferView:0}],bufferViews:[{byteLength:256}],
 skins:[{joints:[2]}],animations:[{name:'Walk',samplers:[{input:2}],channels:[{sampler:0,target:{node:0,path:'translation'}},{sampler:0,target:{node:0,path:'weights'}}]}]};
const buf=glb(sample), report=inspectGlbManifest(readGlbManifest(buf),buf.length);
assert.equal(report.totals.triangles,12);
assert.equal(report.totals.sceneTriangles,24);
assert.equal(report.totals.vertices,24);
assert.equal(report.totals.jointNodes,1);
assert.equal(report.geometry[0].skinWeightSets.length,1);
assert.equal(report.geometry[0].morphTargets,1);
assert.equal(report.geometry[1].triangles,0);
assert.deepEqual(report.materials[0].maps.map(m=>m.slot),['baseColor','normal']);
assert.equal(report.images[0].encodedBytes,256);
assert.deepEqual(report.animations[0].channels,{translation:1,weights:1});
assert.equal(report.animations[0].duration,2.5);
assert.throws(()=>readGlbManifest(buf.subarray(0,-1)),/GLB/);
assert.throws(()=>readGlbManifest(glb({...sample,asset:{version:'1.0'}})),/glTF/);
assert.equal(inspectGlbManifest({...sample,scenes:[{nodes:[2]}]},0).totals.sceneTriangles,0);
assert.equal(inspectGlbManifest({...sample,accessors:[{count:24},{count:36},{count:5}]},0).animations[0].duration,null);
console.log('NEO_ASSET_INSPECTOR_CPU_PASS unique/instanced geometry, textures, rig, morphs, channels and malformed GLB');
