import assert from 'node:assert/strict';
import * as T from 'three';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fields,sculpt,dimensions } from '../concept/sculpt.js';
import { preset } from '../concept/character.js';
import { validate } from '../concept/project.js';

for(const name of ['male','female','scavenger']){
  const cfg=preset(name),beast=name==='scavenger';
  const base=beast?'concept/scavenger/model.glb':'assets/characters/'+name+'.glb';
  const bytes=await readFile(new URL('../'+base,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'');
  const meshes=scene.children.filter(m=>m.isSkinnedMesh);
  const body=scene.getObjectByName(beast?'Organic':'Body');
  const raw=body.geometry.attributes.position.array.slice(),weights=body.geometry.attributes.skinWeight.array.slice();
  assert.deepEqual(validate(cfg),cfg);
  assert.throws(()=>validate({...cfg,shape:{jaw:4}}));
  assert.throws(()=>validate({...cfg,stamps:[[{c:[0,0,0],r:[0,0,0],d:[1,0,0]}]]}));
  const active=fields(body.skeleton,beast,cfg.shape,[]);
  const report=sculpt(meshes,active);
  const next=body.geometry.attributes.position.array.slice();
  assert(report.maxMm>5&&report.minDet>.16);
  let seams=0;
  const seen=new Map();
  for(let i=0;i<raw.length;i+=3){
    const key=raw.subarray(i,i+3).join();
    if(seen.has(key)){
      const j=seen.get(key);
      assert.deepEqual(next.subarray(i,i+3),next.subarray(j,j+3));
      seams++;
    }
    seen.set(key,i);
  }
  assert(seams>=1000);
  assert.deepEqual(body.geometry.attributes.skinWeight.array,weights);
  assert.throws(()=>sculpt(meshes,[{c:[raw[0]-.01,raw[1],raw[2]],r:[.02,.02,.02],d:[.04,0,0]}]));
  assert.deepEqual(body.geometry.attributes.position.array,next);
  sculpt(meshes,[]);
  assert.deepEqual(body.geometry.attributes.position.array,raw);
  // S6.1: test every control from neutral at both ends independently.
  const controls=dimensions[beast?'beast':'human'];
  const results={};
  for(const name of Object.keys(controls).filter(k=>!(k in cfg.shape))){
    const mm=[];
    for(const value of [-1,1]){
      const project=validate({...cfg,shape:{[name]:value}});
      const report=sculpt(meshes,fields(body.skeleton,beast,project.shape,[]));
      assert(report.minDet>.16,name+' folds');
      assert(report.maxMm>.05,name+' has no effect');
      for(const v of body.geometry.attributes.position.array)assert(Number.isFinite(v));
      assert.deepEqual(body.geometry.attributes.skinWeight.array,weights);
      mm.push(+report.maxMm.toFixed(3));
    }
    results[name]=mm;
  }
  sculpt(meshes,[]);
  assert.deepEqual(body.geometry.attributes.position.array,raw);
  console.log('S6.1 controls',name,results);
  console.log(name,{...report,seams});
}

// Analytic tangent test: orientation, unit length, handedness and exact reset.
const g=new T.BufferGeometry();
g.setAttribute('position',new T.Float32BufferAttribute([.01,.01,0],3));
g.setAttribute('normal',new T.Float32BufferAttribute([0,0,1],3));
g.setAttribute('tangent',new T.Float32BufferAttribute([1,0,0,-1],4));
const fake={isSkinnedMesh:true,geometry:g};
sculpt([fake],[{c:[0,0,0],r:[.06,.06,.06],d:[0,.01,.015]}]);
const t=g.attributes.tangent.array,n=g.attributes.normal.array;
assert(Math.abs(Math.hypot(t[0],t[1],t[2])-1)<1e-6);
assert(Math.abs(t[0]*n[0]+t[1]*n[1]+t[2]*n[2])<1e-6);
assert.equal(t[3],-1);
assert(Math.abs(t[1])+Math.abs(t[2])>.01);
sculpt([fake],[]);
assert.deepEqual(Array.from(t),[1,0,0,-1]);
console.log('S6.1 tangent transport passed');
