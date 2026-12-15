import assert from 'node:assert/strict';
import {bloomSettings,bloomPixels} from '../labs/cinematic-bloom.js';
const w=61,h=61,raw=new Uint8ClampedArray(w*h*4);
for(let i=0;i<raw.length;i+=4){raw[i]=20;raw[i+1]=20;raw[i+2]=20;raw[i+3]=255;}
for(let y=27;y<=33;y++)for(let x=27;x<=33;x++)raw[(y*w+x)*4]=255;
const p=bloomSettings({enabled:true,threshold:.62,strength:.4,radius:6},1000);
const b=bloomPixels(raw.slice(),w,h,p);
const pos=(x,y)=>(y*w+x)*4;
assert(b[pos(25,30)]>raw[pos(25,30)]);
assert.equal(b[pos(25,30)+1],20);assert.equal(b[pos(0,0)],20);
assert.equal(b[pos(25,30)+3],255);
assert.deepEqual(bloomPixels(raw.slice(),w,h,{...p,enabled:false}),raw);
const dark=raw.slice();for(let i=0;i<dark.length;i+=4)dark[i]=20;
assert.deepEqual(bloomPixels(dark.slice(),w,h,p),dark);
assert.equal(bloomSettings({enabled:true,strength:99},1000).strength,.55);
console.log('C2 selective halo, dark rejection, color and reset passed');
