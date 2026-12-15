import assert from 'node:assert/strict';
import {segment,normalise,iou,localGain} from '../concept/image-import.js';
const w=64,h=80,rgba=new Uint8ClampedArray(w*h*4);
for(let y=10;y<70;y++)for(let x=20;x<44;x++){
  const i=(y*w+x)*4;rgba.set([128,96,64,255],i);
}
const mask=segment(rgba,w,h,30);
assert.equal(mask.reduce((a,b)=>a+b,0),24*60);
const n=normalise(rgba,mask,w,h);
assert.ok(n);
assert.equal(iou(n,n),1);
assert.equal(localGain(n,n,n),0);
const empty={m:new Uint8Array(n.m.length),rgb:new Uint8ClampedArray(n.rgb.length)};
assert.equal(iou(n,empty),0);
assert.ok(localGain(n,empty,n)>0);
assert.equal(normalise(rgba,new Uint8Array(w*h),w,h),null);
console.log('S6.2 reference segmentation and comparison: PASS');
