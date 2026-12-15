import assert from 'node:assert/strict';
import {createRecipe,normalizeRecipe,PARAMS} from '../studio/recipe.js';
import {generateAnatomy,toOBJ,sweep} from '../studio/anatomy.js';
const base=createRecipe();
assert.deepEqual(normalizeRecipe(JSON.parse(JSON.stringify(base))),base);
assert.throws(()=>normalizeRecipe({...base,version:2}));
assert.throws(()=>normalizeRecipe({...base,anatomy:{...base.anatomy,height:Infinity}}));
assert.throws(()=>normalizeRecipe({...base,material:{...base.material,color:'bad'}}));
assert.throws(()=>sweep('bad',[0,0,0],[0,0,0],[[0,1,1],[1,1,1]]));
function validate(m){
 assert.equal(m.segments.length,15);assert.equal(Object.keys(m.anchors).length,16);
 assert.equal(m.rigged,false);
 for(const s of m.segments){
  const n=s.positions.length/3,edges=new Map();
  assert(s.positions.every(Number.isFinite));assert.equal(s.uv.length,2*n);
  let vol=0;
  for(let i=0;i<s.indices.length;i+=3){
   const f=s.indices.slice(i,i+3);assert(f.every(k=>Number.isInteger(k)&&k>=0&&k<n));assert.equal(new Set(f).size,3);
   const [a,b,c]=f.map(k=>s.positions.slice(k*3,k*3+3));
   const u=b.map((v,k)=>v-a[k]),v=c.map((z,k)=>z-a[k]);
   const cr=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
   assert(Math.hypot(...cr)>1e-10,s.name+' degenerate');
   vol+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
   for(let j=0;j<3;j++){const x=f[j],y=f[(j+1)%3],k=Math.min(x,y)+':'+Math.max(x,y);const e=edges.get(k)||[0,0];e[0]++;e[1]+=x<y?1:-1;edges.set(k,e);}
  }
  assert(vol>0,s.name+' winding');
  assert([...edges.values()].every(([n,d])=>n===2&&d===0),s.name+' closed and oriented');
 }
}
let cases=0;
for(const [k,[lo,hi]] of Object.entries(PARAMS))for(const value of [lo,hi]){const r=createRecipe();r.anatomy[k]=value;validate(generateAnatomy(r,16));cases++;}
let seed=1307;
for(let i=0;i<64;i++){const r=createRecipe();for(const [k,[lo,hi]] of Object.entries(PARAMS)){seed=(Math.imul(seed,1664525)+1013904223)>>>0;r.anatomy[k]=lo+(hi-lo)*seed/4294967296;}validate(generateAnatomy(r,16));cases++;}
const m=generateAnatomy(base);validate(m);assert.deepEqual(m,generateAnatomy(base));
const tall=createRecipe();tall.anatomy.height=2.2;
const yMax=m=>Math.max(...m.segments.flatMap(s=>s.positions.filter((_,i)=>i%3===1)));
assert(Math.abs(yMax(m)-1.8)<1e-8);assert(Math.abs(yMax(generateAnatomy(tall))-2.2)<1e-8);
const slim=createRecipe();slim.anatomy.armBulk=.6;
const arm=m=>m.segments.find(s=>s.name==='L_upper_arm').positions;
assert.notDeepEqual(arm(m),arm(generateAnatomy(slim)));
const obj=toOBJ(m);assert.equal(obj.match(/^o /gm).length,15);assert.equal(obj.match(/^v /gm).length,m.segments.reduce((a,s)=>a+s.positions.length/3,0));assert.equal(obj.match(/^f /gm).length,m.segments.reduce((a,s)=>a+s.indices.length/3,0));
console.log('STUDIO_A1_UNIT '+JSON.stringify({cases:cases+1,segments:m.segments.length,anchors:Object.keys(m.anchors).length,vertices:m.segments.reduce((a,s)=>a+s.positions.length/3,0),triangles:m.segments.reduce((a,s)=>a+s.indices.length/3,0),closedSegments:true,deterministic:true}));
