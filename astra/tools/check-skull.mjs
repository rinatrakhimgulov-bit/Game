import assert from 'node:assert/strict';
import {createHeadRecipe,generateHead} from '../studio/head.js';
import {buildSkull,generateSkull,normalizeSkull} from '../studio/skull.js';
import {writeFileSync,mkdirSync} from 'node:fs';
const r={...createHeadRecipe(),resolution:112,face:{enabled:1}};
const valid=a=>a.components===1&&!a.boundary&&!a.nonManifold&&!a.orientationErrors&&!a.degenerate&&a.volume>0;
const m=generateSkull(r),open=generateSkull({...r,skull:{jawOpen:24}});
assert.equal(m.segments.length,30);assert(m.audits.every(valid),JSON.stringify(m.audits.filter(a=>!valid(a))));assert(open.audits.every(valid));
assert.deepEqual(m.segments.filter(s=>s.name==='upper_skull'||s.name.startsWith('upper_')),open.segments.filter(s=>s.name==='upper_skull'||s.name.startsWith('upper_')));
assert(open.anchors.lower_R_central_center[1]<m.anchors.lower_R_central_center[1]);
assert.deepEqual(open.anchors.skull_jaw_pivot,m.anchors.skull_jaw_pivot);
assert.throws(()=>normalizeSkull({jawOpen:100}));
const variant=generateSkull({...r,face:{enabled:1,zygoma:1.10,jawAngle:1.08},skull:{archWidth:1.06,fang:.6,jawOpen:20}});assert(variant.audits.every(valid),JSON.stringify(variant.audits.filter(a=>!valid(a))));
assert.deepEqual(generateHead(r).segments,generateHead({...r,skull:m.recipe.skull}).segments);
console.log('NEO_H2_SKULL_PASS',JSON.stringify({parts:m.segments.length,teeth:28,triangles:m.audits.reduce((a,b)=>a+b.triangles,0),regions:m.regions.length,jawRegions:m.mandibleRegions.length,variants:3}));
if(process.argv[2]){mkdirSync(process.argv[2],{recursive:true});for(const [n,v] of [['neutral',m],['open',open],['variant',variant]])writeFileSync(process.argv[2]+'/'+n+'.json',JSON.stringify(v));}
