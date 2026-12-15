import assert from 'node:assert/strict';
import {analyzeScene,normalizeRecipe,depthPixels} from '../labs/environment-ingest.js';
const w=160,h=100,p=new Uint8ClampedArray(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const i=(y*w+x)*4,v=y<62?38:115;
 p[i]=v;p[i+1]=v;p[i+2]=v;p[i+3]=255;
 if(x>=12&&x<28&&y>=10&&y<24){p[i]=245;p[i+1]=220;p[i+2]=190;}
}
const a=analyzeScene(p,w,h,1600,1000),b=analyzeScene(p,w,h,1600,1000);
assert.deepEqual(a,b);assert(Math.abs(a.groundStart-.62)<.03);assert(a.fighterFloor>a.groundStart);
assert(a.highlights.length);assert.equal(normalizeRecipe(a,a.source).confirmed,false);
assert.throws(()=>normalizeRecipe(a,{...a.source,sampleFingerprint:'different'}));
assert.throws(()=>normalizeRecipe({...a,fighterFloor:.43},a.source));
assert.throws(()=>normalizeRecipe({...a,depthStrength:1},a.source));
const d=depthPixels(w,h,a.groundStart);
assert.equal(d.length,w*h*4);assert(d[0]<d[(h-1)*w*4]);assert.equal(d[(h-1)*w*4],255);
for(let y=1;y<h;y++)assert(d[y*w*4]>=d[(y-1)*w*4]);
p[0]++;assert.notEqual(analyzeScene(p,w,h).source.sampleFingerprint,a.source.sampleFingerprint);
console.log('I1_ANALYSIS',JSON.stringify({groundStart:a.groundStart,fighterFloor:a.fighterFloor,confidence:a.confidence,source:a.source,highlights:a.highlights}));
