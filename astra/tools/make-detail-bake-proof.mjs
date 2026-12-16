import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {projectDetailNormals} from '../studio/detail-projection.js';
import {mkdir,writeFile} from 'node:fs/promises';

if(!globalThis.self)globalThis.self=globalThis;
if(!globalThis.FileReader)globalThis.FileReader=class{async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.();}};
const out=process.argv[2];if(!out)throw Error('Pass output directory');await mkdir(out,{recursive:true});
const b=(v,r)=>Math.exp(-((v/r)**2));
function plate(x,y,high){
 const base=.052-.023*(x*x+y*y), radius=Math.hypot(x,y*1.12);
 if(!high)return base;
 let z=.009*b(radius-.54,.020)-.004*b(radius-.61,.024);
 z+=.006*b(Math.abs(x)-.79,.035)*b(y,.55);
 for(const a of [-.47,-.28,-.09,.1,.29,.48])z+=.008*b(y-a-.13*x,.027)*b(x,.31);
 for(const a of [-.76,.76])for(const c of [-.67,.67])z+=.019*b(x-a,.055)*b(y-c,.069);
 z-=.010*b(y-.54+.35*x,.008)*b(x+.25,.065);
 return base+z;
}
function make(segments,high){
 const g=new T.PlaneGeometry(.31,.28,segments,segments),p=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<p.count;i++){
  const u=p.getX(i)/.155,v=p.getY(i)/.14;
  p.setXYZ(i,p.getX(i)*(1-.12*Math.abs(v)**5),p.getY(i)*(1-.13*Math.abs(u)**5),plate(u,v,high));
  uv.setXY(i,.035+.93*uv.getX(i),.035+.93*(1-uv.getY(i)));
 }
 g.computeVertexNormals();return g;
}
const hi=make(144,true),lo=make(16,false);
const r=await projectDetailNormals(lo,hi,{resolution:512,cage:.029,pad:5});
assert(r.stats.coverage>.95);
assert.equal(r.stats.lowTriangles,512);assert.equal(r.stats.highTriangles,41472);
const material=new T.MeshStandardMaterial({color:new T.Color(.26,.29,.31),metalness:.6,roughness:.43,side:T.DoubleSide});
for(const [id,g] of [['target',r.geometry],['source',hi]]){
 const mesh=new T.Mesh(g,material);mesh.name=id;
 const group=new T.Group();group.add(mesh);
 const anchor=new T.Object3D();anchor.name='NEO_ATTACH';group.add(anchor);
 const ab=await new GLTFExporter().parseAsync(group,{binary:true});
 await writeFile(out+'/'+id+'.glb',Buffer.from(ab));
}
await writeFile(out+'/normal.rgba',r.pixels);
await writeFile(out+'/report.json',JSON.stringify({size:r.size,...r.stats},null,2));
console.log('NEO_DETAIL_PROOF',r.stats);
