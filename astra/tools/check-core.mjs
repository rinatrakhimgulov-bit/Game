import {strict as assert} from 'node:assert';
import {generate,recipe,frame,buildLayers,length,stages,muscleNames} from '../studio/core/body.js';

for(const invalid of [{stage:'publish'},{anatomy:{mass:3}},{resolution:10000},{muscles:{calf:null}},
                       {anatomy:[]},{bias:{oops:.2}},{mutations:{arms:-1}},{schema:'astra.a6.input.v1'}]){
  assert.throws(()=>recipe(invalid));
}
const normal=frame({}),other=frame({stage:'mutant'});
assert.equal(normal.bones.length,63);
assert.deepEqual(normal.anchors,frame({mutations:{spine:.16,arms:.4}}).anchors);
assert.deepEqual(normal.anchors,frame({stage:'volume',muscles:{calf:.4}}).anchors);
assert(other.anchors.neck[2]>normal.anchors.neck[2]);
assert(other.guides[1].arm>other.guides[0].arm);
assert.deepEqual(recipe(recipe()),recipe());
assert.equal(buildLayers(frame({stage:'volume'})).muscles.length,0);
const zero=Object.fromEntries(muscleNames.map(k=>[k,0]));
assert(!buildLayers(frame({muscles:zero})).muscles.length);
const layers=buildLayers(normal);
assert.deepEqual(new Set(layers.muscles.map(m=>m.group)),new Set(muscleNames));
for(const g of muscleNames){
  const modified=buildLayers(frame({breadth:{[g]:1.21},bias:{[g]:.095}}));
  const affected=layers.muscles.filter((m,i)=>modified.muscles[i].radii[0]!==m.radii[0]);
  assert(affected.length>=2&&affected.every(m=>m.group===g));
}
for(const stage of stages){
  const model=generate({stage});
  for(const g of model.guides)assert(Math.abs(g.upper+g.lower-g.arm)<1e-8);
  assert(model.segments.every(s=>s.positions.every(Number.isFinite)));
  if(stage==='skeleton')continue;
  assert.deepEqual(model.warnings,[]);
  assert(Math.abs(model.bounds.min[1])<.00001);
  assert(model.attachments.every(a=>a.error<1e-8));
  for(const side of ['L','R']){
    const a=model.anchors;
    assert(length(a[side+'_index_3'],a[side+'_hand_index_joint_3'])<1e-8);
    assert.equal(!!a[side+'_hand_index_tip'],stage==='mutant');
  }
  console.log(stage,model.audits[0].triangles,model.support.margin);
}
const extreme=generate({anatomy:{armSpread:0,waist:.2},posture:{lean:-.045}});
assert(extreme.warnings.length);
console.log('Anatomy Core · contracts, hierarchy, attachments, layers, balance and source topology passed');
