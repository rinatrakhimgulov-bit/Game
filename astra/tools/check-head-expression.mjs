import assert from 'node:assert/strict';
import {generateHead,generateSkull,normalizeHeadRecipe} from '../studio/head.js';
import {poseHead} from '../studio/head-fit.js';
import {headPreset,expressionPose,expressionSample,prepareExpression,expressionWeight,jawSample} from '../studio/head-expression.js';

const human=headPreset('human',84), creature=headPreset('creature',84);
assert.deepEqual(normalizeHeadRecipe(human),human);
assert.deepEqual(normalizeHeadRecipe(creature),creature);
assert.notDeepEqual(human.parameters,creature.parameters);
assert.throws(()=>headPreset('unknown'));
assert.throws(()=>expressionPose('unknown'));
const neutral=expressionPose('neutral'), smile=expressionPose('smile');
assert.deepEqual(expressionSample('smile',0),neutral);
assert.deepEqual(expressionSample('smile',.5),smile);
assert.deepEqual(expressionSample('smile',1),neutral);
assert.deepEqual(expressionSample('smile',.25),expressionSample('smile',.75));
assert.throws(()=>expressionSample('smile',NaN));
for(const [kind,r] of [['human',human],['creature',creature],['human',headPreset('human')],['creature',headPreset('creature')]]){
 const h=generateHead(r),sk=generateSkull(r),mesh=h.segments[0];
 for(const a of [...h.audits,...sk.audits]) assert(a.components===1&&!a.boundary&&!a.nonManifold&&!a.orientationErrors&&!a.degenerate,JSON.stringify({kind,a}));
 assert.equal(jawSample(0),0);assert(Math.abs(jawSample(.5)-22*Math.PI/180)<1e-10);
 for(const label of ['smile','anger','surprise','sneer']){
  const {pose,target,strength}=prepareExpression(h,label);
  assert(strength>0);
  assert.equal(target.positions.length,mesh.positions.length);
  assert.deepEqual(target.indices,mesh.indices);
  assert(target.positions.some((x,i)=>Math.abs(x-mesh.positions[i])>1e-5));
  const result=poseHead(mesh,{...h.recipe,pose:Object.fromEntries(Object.entries(pose).map(([k,v])=>[k,v*expressionWeight(.25)]))},h.anchors);
  for(let i=0;i<mesh.positions.length;i++){
   const blended=mesh.positions[i]+(target.positions[i]-mesh.positions[i])*expressionWeight(.25);
   assert(Math.abs(blended-result.positions[i])<1e-7);
  }
  console.log(kind,r.resolution,label,strength);
 }

}
console.log('NEO_HEAD_EXPRESSION_PASS: human and creature skulls, 16 expression cases and stable topology');
