import assert from 'node:assert/strict';
import {createHeadRecipe,generateHead,normalizeHeadRecipe} from '../studio/head.js';
import {buildFittedHead,faceMorphTargets,poseHead} from '../studio/head-fit.js';
import {generateSkull} from '../studio/skull.js';
import {generateFacialTissue} from '../studio/face-muscles.js';
import {buildCranioface} from '../studio/cranioface.js';
import {generate} from '../studio/core/body.js';
import {writeFileSync,mkdirSync} from 'node:fs';
const r={...createHeadRecipe(),resolution:112,face:{enabled:1},fit:{enabled:1}};
const ok=a=>a.components===1&&!a.boundary&&!a.nonManifold&&!a.orientationErrors&&!a.degenerate&&a.volume>0;
const neutral=generateHead(r);assert(neutral.audits.every(ok),JSON.stringify(neutral.audits));assert(neutral.fitReport.adjusted>0);
const pose={browL:1,browR:-.8,cornerL:.8,cornerR:.8};
const posed=generateHead({...r,pose});assert(posed.audits.every(ok));assert.deepEqual(neutral.segments.map(m=>m.indices),posed.segments.map(m=>m.indices));assert.deepEqual(neutral.segments.slice(1),posed.segments.slice(1));assert.notDeepEqual(neutral.segments[0].positions,posed.segments[0].positions);
const targets=faceMorphTargets(neutral.segments[0],neutral.recipe,neutral.anchors);assert.equal(Object.keys(targets).length,8);for(const d of Object.values(targets)){assert.equal(d.length,neutral.segments[0].positions.length);assert(d.some(v=>Math.abs(v)>1e-5));assert(d.every(Number.isFinite));}
const variant=generateHead({...r,parameters:{...r.parameters,jawWidth:1.10,craniumWidth:.96},fit:{enabled:1,thickness:6,noseForm:.9,cheekPlane:.8}});assert(variant.audits.every(ok),JSON.stringify(variant.audits));assert(variant.fitReport.adjusted>0);assert.deepEqual(normalizeHeadRecipe(neutral.recipe),neutral.recipe);
const old=buildCranioface(r,r.face),newSkin=buildFittedHead(r),bone=generateSkull(r),muscle=generateFacialTissue(r,undefined,{includeSkull:false});
function coverage(meshes){let samples=0,before=0,after=0;for(const m of meshes)for(let i=0;i<m.positions.length;i+=9){const p=m.positions.slice(i,i+3);samples++;before+=+(old.skin.distance(...p)>0);after+=+(newSkin.skin.distance(...p)>0);}return {samples,before,after};}
const report={fit:neutral.fitReport,vertices:neutral.audits[0].vertices,triangles:neutral.audits[0].triangles,morphTargets:Object.keys(targets),sameTopology:true,bones:coverage(bone.segments.filter(m=>['upper_skull','mandible'].includes(m.name))),muscles:coverage(muscle.segments),fullContainment:false};
const full=generate({stage:'anatomy',resolution:88,face:{enabled:1},fit:{enabled:1}});assert.equal(full.bones.length,63);assert(full.audits.every(ok));assert.deepEqual(full.warnings,[]);
console.log('NEO_H4_FIT_PASS',JSON.stringify(report));
if(process.argv[2]){mkdirSync(process.argv[2],{recursive:true});for(const [n,v] of [['neutral',neutral],['posed',posed],['variant',variant],['report',report],['bone',bone],['muscle',muscle]])writeFileSync(process.argv[2]+'/'+n+'.json',JSON.stringify(v));}
