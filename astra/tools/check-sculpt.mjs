import assert from 'node:assert/strict';
import * as T from 'three';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fields,sculpt } from '../concept/sculpt.js';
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
  console.log(name,{...report,seams});
}
