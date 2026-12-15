import assert from 'node:assert/strict';
import * as T from 'three';
import {skinDiffuse,patchSkinChunk,setSkinScatter} from '../labs/skin-light.js';
assert.deepEqual(skinDiffuse(.5,0),[.5,.5,.5]);
assert(skinDiffuse(-.1,1)[0]>skinDiffuse(-.1,1)[1]);
assert.equal(skinDiffuse(-1,1)[0],0);
for(const s of [0,.5,1]){
 const sum=[0,0,0];for(let i=0;i<20000;i++){const q=skinDiffuse(-1+(i+.5)/10000,s);q.forEach((v,k)=>sum[k]+=v/10000);}
 sum.forEach(v=>assert(Math.abs(v-.5)<1e-6));
}
const chunk=T.ShaderChunk.lights_physical_pars_fragment;
assert(patchSkinChunk(chunk).includes('neoSkinScatter'));
const mat=new T.MeshStandardMaterial();
assert.equal(setSkinScatter(mat,0,chunk),false);
assert(setSkinScatter(mat,.8,chunk));
const key=mat.customProgramCacheKey(),shader={uniforms:{},fragmentShader:'#include <lights_physical_pars_fragment>'};
mat.onBeforeCompile(shader,null);
assert.equal(shader.uniforms.neoSkinScatter.value,.8);
setSkinScatter(mat,0,chunk);
assert.equal(shader.uniforms.neoSkinScatter.value,0);
assert.equal(mat.customProgramCacheKey(),key);
console.log('NEO_SKIN_DIFFUSE_PASS: energy, dark side, uniform and Three r175 hook');
