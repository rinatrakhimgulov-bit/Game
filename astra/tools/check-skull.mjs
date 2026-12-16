import assert from 'node:assert/strict';
import {createHeadRecipe,generateSkull,normalizeSkull,generateHead} from '../studio/head.js';
import {writeFileSync,mkdirSync} from 'node:fs';
const r=createHeadRecipe();r.resolution=84;
const base=generateSkull(r);
const valid=a=>a.components===1&&!a.boundary&&!a.nonManifold&&!a.orientationErrors&&!a.degenerate&&a.volume>0;
assert(base.audits.every(valid),JSON.stringify(base.audits.filter(a=>!valid(a))));
assert.equal(base.teeth.length,28);
assert.equal(base.teeth.filter(t=>t.group==='lower').length,14);
assert.equal(new Set(base.segments.map(m=>m.name)).size,base.segments.length);
assert.throws(()=>normalizeSkull({jawOpen:1}));
const open=generateSkull(r,{jawOpen:.30});
assert(open.audits.every(valid),JSON.stringify(open.audits.filter(a=>!valid(a))));
for(const s of base.segments){
 const t=open.segments.find(m=>m.name===s.name);
 assert.deepEqual(t.indices,s.indices);
 if(s.boneGroup==='lower')assert.notDeepEqual(t.positions,s.positions);
 else assert.deepEqual(t.positions,s.positions);
}
const other=generateSkull(r,{vaultWidth:1.04,archWidth:1.05,jawWidth:.95,dentalWidth:1.03,orbitSize:1.05});
assert(other.audits.every(valid),JSON.stringify(other.audits.filter(a=>!valid(a))));
assert.deepEqual(generateHead(r).segments,generateHead({...r,skull:base.recipe}).segments);
console.log('NEO_SKULL_H2_PASS',JSON.stringify({parts:base.segments.length,teeth:base.teeth.length,triangles:base.audits.reduce((n,a)=>n+a.triangles,0),lowerParts:base.segments.filter(m=>m.boneGroup==='lower').length}));
if(process.argv[2]){mkdirSync(process.argv[2],{recursive:true});for(const [n,m] of [['neutral',base],['open',open],['variant',other]])writeFileSync(process.argv[2]+'/'+n+'.json',JSON.stringify(m));}
