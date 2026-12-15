import assert from 'node:assert/strict';
import {sphereVolume} from '../studio/volume-fusion.js';
import {unionVolumes,subtractVolumes} from '../studio/volume-csg.js';
import {createHeadRecipe,normalizeHeadRecipe,buildHeadVolumes,generateHead,HEAD_PARAMS} from '../studio/head.js';
const a=sphereVolume([0,0,0],.1),b=sphereVolume([.05,0,0],.03);
assert(unionVolumes([a,b]).distance(0,0,0)<0);
assert(subtractVolumes(a,[b]).distance(.05,0,0)>0);
assert(subtractVolumes(a,[b]).distance(-.05,0,0)<0);
const r=createHeadRecipe();assert.deepEqual(normalizeHeadRecipe(JSON.parse(JSON.stringify(r))),r);
for(const [k,[lo,hi]] of Object.entries(HEAD_PARAMS))for(const value of [lo,hi]){const n=createHeadRecipe();n.parameters[k]=value;const v=buildHeadVolumes(n);assert(Object.values(v.anchors).flat().every(Number.isFinite));assert.equal(v.eyes.length,2);}
for(const p of [{},{jawWidth:.76,craniumWidth:.87,noseProjection:1.28},{jawWidth:1.25,cheek:1.25,eyeSpacing:1.1,noseWidth:1.3}]){
 const n=createHeadRecipe();Object.assign(n.parameters,p);const m=generateHead(n);
 assert.equal(m.segments.length,3);assert.equal(m.rigged,false);
 for(const q of m.audits){console.log('HEAD',JSON.stringify(q));assert.equal(q.components,1);assert.equal(q.boundary,0);assert.equal(q.nonManifold,0);assert.equal(q.orientationErrors,0);assert.equal(q.degenerate,0);assert(q.volume>0);}
}
console.log('STUDIO_A4_UNIT_PASS');
