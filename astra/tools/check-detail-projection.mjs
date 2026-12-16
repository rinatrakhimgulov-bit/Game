import assert from 'node:assert/strict';
import * as T from 'three';
import {projectDetailNormals} from '../studio/detail-projection.js';

function plane(n,tilt,offset=0){
 const g=new T.PlaneGeometry(1,1,n,n),a=g.attributes.position;
 for(let i=0;i<a.count;i++)a.setZ(i,a.getX(i)*tilt+offset);
 g.computeVertexNormals();
 return g;
}
const low=plane(1,0),high=plane(18,.30,.02);
const result=await projectDetailNormals(low,high,{resolution:64,cage:.22,pad:0});
assert.equal(result.stats.hits,4096);assert.equal(result.stats.coverage,1);
const normal=materialPixel(result,31,31);
assert(normal[0]>=88&&normal[0]<=95,normal.toString());
assert.equal(normal[1],128);assert(normal[2]>=246);
assert.equal(result.geometry.getIndex().count,6);
assert(result.geometry.getAttribute('tangent'));
assert.notEqual(low, result.geometry);
assert(!low.getAttribute('tangent'));
const miss=await projectDetailNormals(low,plane(2,0,1),{resolution:32,cage:.10,pad:0});
assert.equal(miss.stats.hits,0);
assert.deepEqual(materialPixel(miss,15,15),[128,128,255,255]);
const overlapping=low.clone();overlapping.setIndex([...low.index.array,...low.index.array]);
await assert.rejects(projectDetailNormals(overlapping,high,{resolution:32,cage:.22}),/UV.*перекрыт/);
console.log('NEO_DETAIL_PROJECTION_PASS',result.stats,normal);
function materialPixel(r,x,y){return Array.from(r.pixels.slice((y*r.size+x)*4,(y*r.size+x)*4+4));}
