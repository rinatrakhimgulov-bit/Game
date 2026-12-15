import assert from 'node:assert/strict';
import {validateLayers,rasterizeLayers,contains} from '../labs/environment-layers.js';
const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
const layers=[{kind:'middle',depth:.3,points:rect(.1,.1,.7,.7)},{kind:'foreground',depth:.9,points:rect(.4,.4,.9,.9)}];
for(const [w,h] of [[100,60],[60,100],[64,64]]){
 const base=new Uint8ClampedArray(w*h*4).fill(17);
 const p=rasterizeLayers(w,h,layers,base);
 const at=(x,y)=>Math.floor(y*h)*w+Math.floor(x*w);
 assert.equal(p.depth[at(.03,.03)*4],17);
 assert.equal(p.depth[at(.2,.2)*4],77);
 assert.equal(p.depth[at(.5,.5)*4],230);
 assert.equal(p.labels[at(.5,.5)],2);
 assert.equal(p.masks[0][at(.5,.5)],255);
 assert.equal(p.masks[1][at(.5,.5)],255);
 assert.equal(p.masks[1][at(.2,.2)],0);
 assert.equal(rasterizeLayers(w,h,[...layers].reverse(),base).depth[at(.5,.5)*4],77);
 assert.deepEqual(rasterizeLayers(w,h,[],base).depth,base);
 assert.equal(base[at(.5,.5)*4],17);
}
assert.equal(contains([[0,0],[1,0],[0,1]],.2,.2),true);
assert.equal(contains([[0,0],[1,0],[0,1]],.8,.8),false);
assert.throws(()=>validateLayers([{kind:'bad',depth:.5,points:rect(0,0,1,1)}]));
assert.throws(()=>validateLayers([{kind:'ground',depth:1.1,points:rect(0,0,1,1)}]));
assert.throws(()=>validateLayers([{kind:'ground',depth:.5,points:[[0,0],[.1,.1],[.2,.2]]}]));
assert.throws(()=>validateLayers([{kind:'ground',depth:.5,points:rect(-.1,0,1,1)}]));
assert.deepEqual(validateLayers(JSON.parse(JSON.stringify(layers))),layers);
console.log('I3: polygon validation, ordered overlap, masks and 3 raster aspect ratios passed');
