import assert from 'node:assert/strict';
import {createDigitRecipe,normalizeDigitRecipe,buildAppendageVolumes,generateAppendage,DIGIT_PARAMS} from '../studio/appendages.js';
for(const kind of ['hand','foot']){
 const r=createDigitRecipe(kind,'R'),l=createDigitRecipe(kind,'L'),a=buildAppendageVolumes(r),b=buildAppendageVolumes(l);
 assert.equal(a.digits.length,5);assert.equal(a.digits.filter(d=>d.points.length===3).length,1);assert.equal(a.digits.filter(d=>d.points.length===4).length,4);
 for(const [k,p] of Object.entries(a.anchors)){assert(Math.abs(b.anchors[k][0]+p[0])<1e-12);assert.deepEqual(b.anchors[k].slice(1),p.slice(1));}
 assert.deepEqual(normalizeDigitRecipe(JSON.parse(JSON.stringify(r))),r);
 for(const [k,[lo,hi]] of Object.entries(DIGIT_PARAMS))for(const v of [lo,hi]){const n=createDigitRecipe(kind);n.parameters[k]=v;const t=buildAppendageVolumes(n);assert.equal(t.digits.length,5);assert(Object.values(t.anchors).flat().every(Number.isFinite));}
 const curved=createDigitRecipe(kind);curved.parameters.curl=.85;assert.notDeepEqual(buildAppendageVolumes(curved).digits,a.digits);
 for(const [side,curl] of [['R',.08],['L',.65]]){
  const n=createDigitRecipe(kind,side);n.parameters.curl=curl;const m=generateAppendage(n),q=m.audit;console.log('DIGITS',kind,side,JSON.stringify(q));assert.equal(q.components,1);assert.equal(q.boundary,0);assert.equal(q.nonManifold,0);assert.equal(q.orientationErrors,0);assert.equal(q.degenerate,0);assert(q.volume>0);assert.equal(m.segments.length,1);assert.equal(m.rigged,false);
 }
}
assert.throws(()=>normalizeDigitRecipe({...createDigitRecipe(),scale:9}));
console.log('A3 digit generation, mirrored landmarks, bounded parameter limits and topology passed');
