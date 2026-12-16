import assert from 'node:assert/strict';
import {createHeadRecipe,generateHead,buildHeadVolumes,generateFaceLayers,normalizeFace,FACE_RANGES} from '../studio/head.js';
import {generate,frame} from '../studio/core/body.js';
import {writeFileSync,mkdirSync} from 'node:fs';
const r=createHeadRecipe();r.resolution=84;
const base=generateHead(r),disabled=generateHead({...r,face:{enabled:0}});
assert.deepEqual(base.segments,disabled.segments);
assert.throws(()=>normalizeFace({enabled:.5}));
const presets=[{enabled:1},{enabled:1,zygoma:1.13,jawAngle:.87,cheekFat:.8,browRidge:1.18,orbitalDepth:1.12,planes:.75},{enabled:1,vault:.9,muzzle:1.12,chinDepth:1.18,masseter:1.12,earProjection:1.1}];
const valid=a=>a.components===1&&!a.boundary&&!a.nonManifold&&!a.orientationErrors&&!a.degenerate&&a.volume>0;
for(const [i,face] of presets.entries()){
 const m=generateHead({...r,face});
 assert(m.audits.every(valid),JSON.stringify(m.audits));
 assert.equal(m.segments.length,3);assert(Object.keys(m.anchors).length>=25);
 assert.deepEqual(m.anchors.neck_attachment,base.anchors.neck_attachment);
 assert.notDeepEqual(m.segments[0].positions,base.segments[0].positions);
 console.log('NEO_H1_FACE_PASS',i,JSON.stringify(m.audits));
 if(process.argv[2]){mkdirSync(process.argv[2],{recursive:true});writeFileSync(process.argv[2]+'/face'+i+'.json',JSON.stringify(m));}
}
const h=generateFaceLayers(r,presets[0]);
assert(h.audits.every(valid),JSON.stringify(h.audits));
if(process.argv[2])writeFileSync(process.argv[2]+'/layers.json',JSON.stringify(h));
for(const [key,[lo,hi]] of Object.entries(FACE_RANGES))if(key!=='enabled'){
 const a=buildHeadVolumes({...r,face:{enabled:1,[key]:lo}}),b=buildHeadVolumes({...r,face:{enabled:1,[key]:hi}});
 assert(Object.values(a.anchors).flat().every(Number.isFinite)&&Object.values(b.anchors).flat().every(Number.isFinite));
}
const input={stage:'anatomy',resolution:88,face:presets[1]};
const m=generate(input),old=generate({stage:'anatomy',resolution:88});
assert.deepEqual(frame(input).bones,frame({stage:'anatomy'}).bones);
assert.deepEqual(m.bones,old.bones);assert(m.audits.every(valid),JSON.stringify(m.audits));
assert.deepEqual(m.segments.filter(x=>!['head_skin','L_eye','R_eye'].includes(x.name)),old.segments.filter(x=>!['head_skin','L_eye','R_eye'].includes(x.name)));
console.log('NEO_H1_INTEGRATION_PASS',JSON.stringify({joints:m.bones.length,segments:m.audits.length,warnings:m.warnings}));
