import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generate,recipe,frame} from '../studio/core/body.js';
import {neutralStyle,styleRanges} from '../studio/core/style.js';
const source=name=>JSON.parse(readFileSync(new URL('../../factory/examples/core/'+name+'.json',import.meta.url)));
assert.throws(()=>recipe({style:{planes:1.1}}));
assert.deepEqual(recipe({}).style,neutralStyle);
for(const [name,input] of [['human',source('human-stylized')],['scavenger',source('scavenger-stylized')]]){
 const base={...input,style:neutralStyle};
 assert.deepEqual(frame(input).bones,frame(base).bones);
 const previous=generate(base),next=generate(input);
 assert.equal(next.segments.length,previous.segments.length);
 assert.deepEqual(next.bones,previous.bones);
 assert.deepEqual(next.warnings,[]);
 assert(next.audits.every(a=>a.components===1&&!a.boundary&&!a.nonManifold&&!a.orientationErrors&&!a.degenerate&&a.volume>0));
 for(const part of ['body_core','head_skin'])assert.notDeepEqual(next.segments.find(x=>x.name===part).positions,previous.segments.find(x=>x.name===part).positions);
 for(const part of ['L_hand','R_hand','L_foot','R_foot'])assert.deepEqual(next.segments.find(x=>x.name===part).positions,previous.segments.find(x=>x.name===part).positions);
 assert.deepEqual(recipe(next.recipe),next.recipe);
 console.log('NEO_STYLE_PASS',name,JSON.stringify({bones:next.bones.length,segments:next.audits.length,triangles:next.audits.reduce((s,a)=>s+a.triangles,0),support:next.support.margin}));
}
