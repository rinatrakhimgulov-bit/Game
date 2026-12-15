import assert from 'node:assert/strict';
import {createRecipe} from '../studio/recipe.js';
import {sphereVolume,fuseVolumes,auditSurface} from '../studio/volume-fusion.js';
import {generateSurface} from '../studio/anatomy-surface.js';
const check=(a,label)=>{console.log(label,JSON.stringify(a));assert.equal(a.components,1,label+' connected');assert.equal(a.boundary,0,label+' closed');assert.equal(a.nonManifold,0,label+' manifold edges');assert.equal(a.orientationErrors,0,label+' oriented');assert.equal(a.degenerate,0,label+' nondegenerate');assert(a.volume>0);};
check(auditSurface(fuseVolumes([sphereVolume([-.3,0,0],.5),sphereVolume([.3,0,0],.5)],{resolution:56,blend:.04})),'generic overlapping volumes');
const separated=auditSurface(fuseVolumes([sphereVolume([-1,0,0],.3),sphereVolume([1,0,0],.3)],{resolution:56,blend:0}));
assert.equal(separated.components,2);assert.equal(separated.boundary,0);
const presets=[{}, {mass:.70,shoulder:.21,pelvis:.15,waist:.105,armBulk:.65,legBulk:.65},{mass:1.35,shoulder:.285,pelvis:.205,waist:.19,armBulk:1.4,legBulk:1.4}];
for(const [i,p] of presets.entries()){
 const r=createRecipe();Object.assign(r.anatomy,p);const m=generateSurface(r,{resolution:84,blend:.008});
 check(m.audit,'body '+i);assert.equal(m.segments.length,1);assert.equal(m.rigged,false);assert.equal(Object.keys(m.anchors).length,16);
}
const r=createRecipe(),a=generateSurface(r,{resolution:56}),b=generateSurface(r,{resolution:56});
assert.deepEqual(a.segments,b.segments);
assert.throws(()=>generateSurface(r,{resolution:500}));
console.log('STUDIO_A2_UNIT_PASS');
