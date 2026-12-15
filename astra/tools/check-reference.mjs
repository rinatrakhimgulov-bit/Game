import assert from 'node:assert/strict';
import {silhouette,overlap} from '../concept/reference.js';
function sample(w,h,x0,y0,bw,bh,solid=false){
  const a=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x),inside=x>=x0&&x<x0+bw&&y>=y0&&y<y0+bh;
    a[i]=a[i+1]=a[i+2]=inside?120:240;a[i+3]=inside||solid?255:0;
  }
  return silhouette(a,w,h,solid);
}
const a=sample(100,120,30,20,40,80),b=sample(150,160,40,30,60,120);
assert.equal(overlap(a,b),1);
assert.equal(overlap(a,sample(100,120,30,20,40,80,true)),1);
assert(overlap(a,sample(100,120,20,20,60,80))<.8);
assert.throws(()=>sample(100,120,0,20,40,80));
assert.throws(()=>silhouette(new Uint8ClampedArray(100*100*4),100,100,true));
console.log('I1 silhouette tests passed');
