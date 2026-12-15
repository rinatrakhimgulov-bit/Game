import assert from 'node:assert/strict';
import * as T from 'three';
import {materialFactors,materialClass,createMaterialCalibration} from '../src/material-calibration.js';
const base={roughness:.7,metalness:.2,colorScale:1};
for(const name of ['male','fabric','hide','steel','Skull']){
 assert(materialClass(name));
 const dry=materialFactors(name,base,{enabled:true,wet:0,dirt:0});
 const wet=materialFactors(name,base,{enabled:true,wet:1,dirt:0});
 assert(wet.roughness<dry.roughness);
 assert(wet.colorScale<dry.colorScale);
 assert.equal(wet.metalness,base.metalness);
 assert.equal(materialFactors(name,base,{enabled:false}).roughness,base.roughness);
 assert.equal(materialFactors(name,base,{enabled:true,strength:0}).roughness,base.roughness);
}
assert.equal(materialClass('Eyes'),null);
const root=new T.Group(),m=new T.MeshStandardMaterial({color:0x9d8c7b,roughness:.8,metalness:.3});
m.name='fabric';const g=new T.BoxGeometry();root.add(new T.Mesh(g,m),new T.Mesh(g,m));
const unknown=new T.MeshStandardMaterial();unknown.name='Eyes';root.add(new T.Mesh(g,unknown));
const before=m.color.clone(),cal=createMaterialCalibration();cal.attach([root]);
assert.equal(cal.stats().length,1);cal.configure({enabled:true,wet:1,dirt:1});
assert(m.roughness<.8&&!m.color.equals(before));assert.equal(m.metalness,.3);
cal.configure({enabled:false});assert.equal(m.roughness,.8);assert(m.color.equals(before));
cal.configure({enabled:true,wet:1});cal.restore();assert(m.color.equals(before));assert.equal(cal.stats().length,0);
assert.equal(unknown.roughness,1);
console.log('M1 calibration unit tests passed');
