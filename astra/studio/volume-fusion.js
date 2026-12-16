// Reusable implicit volume fusion, independent of character assets.
// Ring sweeps become piecewise interpolated elliptical volumes.
// A tetrahedral grid extracts one indexed surface; shared edge vertices prevent cracks.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=a=>Math.hypot(...a);
const unit=a=>a.map(x=>x/norm(a));
export function compileSweep(s,sides=32){
 if(!s||!Array.isArray(s.positions)||!Number.isInteger(sides)||sides<8||(s.positions.length/3-2)%sides!==0)throw Error('Invalid sweep');
 const n=(s.positions.length/3-2)/sides;if(n<2)throw Error('Invalid ring count');
 const rings=[];
 for(let j=0;j<n;j++){
  const p=i=>s.positions.slice((j*sides+i)*3,(j*sides+i)*3+3);
  const a=p(0),b=p(sides/2),c=a.map((x,i)=>(x+b[i])/2),u=sub(a,c),v=sub(p(sides/4),c);
  if(norm(u)<1e-8||norm(v)<1e-8)throw Error('Degenerate ring');
  rings.push({c,u:unit(u),v:unit(v),rx:norm(u),rz:norm(v)});
 }
 const axis=unit(sub(rings[n-1].c,rings[0].c)),origin=rings[0].c;
 // Ring centre offsets are accounted for in the interpolation.
 const ts=rings.map(r=>dot(sub(r.c,origin),axis));
 if(ts.some((t,i)=>i&&t<=ts[i-1]))throw Error('Non-monotonic rings');
 const last=ts[n-1],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<s.positions.length;i++){const k=i%3;min[k]=Math.min(min[k],s.positions[i]);max[k]=Math.max(max[k],s.positions[i]);}
 return {name:s.name,min,max,distance(x,y,z){
  const px=x-origin[0],py=y-origin[1],pz=z-origin[2],t=px*axis[0]+py*axis[1]+pz*axis[2],tc=clamp(t,0,last);
  let j=0;while(j<n-2&&tc>ts[j+1])j++;
  const a=rings[j],b=rings[j+1],f=(tc-ts[j])/(ts[j+1]-ts[j]);
  const dx=x-(a.c[0]+(b.c[0]-a.c[0])*f),dy=y-(a.c[1]+(b.c[1]-a.c[1])*f),dz=z-(a.c[2]+(b.c[2]-a.c[2])*f);
  const rx=a.rx+(b.rx-a.rx)*f,rz=a.rz+(b.rz-a.rz)*f;
  const u=(dx*a.u[0]+dy*a.u[1]+dz*a.u[2])/rx,v=(dx*a.v[0]+dy*a.v[1]+dz*a.v[2])/rz;
  const radial=(Math.hypot(u,v)-1)*Math.min(rx,rz),cap=Math.max(-t,t-last);
  return Math.hypot(Math.max(radial,0),Math.max(cap,0))+Math.min(Math.max(radial,cap),0);
 }};
}
export function sphereVolume(center,radius,name='joint'){
 if(!Array.isArray(center)||center.length!==3||!center.every(Number.isFinite)||!Number.isFinite(radius)||radius<=0)throw Error('Invalid sphere');
 return {name,min:center.map(x=>x-radius),max:center.map(x=>x+radius),distance:(x,y,z)=>Math.hypot(x-center[0],y-center[1],z-center[2])-radius};
}
export function smoothMin(a,b,k){if(k<=0)return Math.min(a,b);const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25;}
export function fuseVolumes(volumes,{resolution=84,blend=.012}={}){
 if(!Array.isArray(volumes)||!volumes.length||volumes.length>100||!Number.isInteger(resolution)||resolution<32||resolution>144||!Number.isFinite(blend)||blend<0||blend>.08)throw Error('Invalid fusion settings');
 const low=[0,1,2].map(k=>Math.min(...volumes.map(v=>v.min[k]))),high=[0,1,2].map(k=>Math.max(...volumes.map(v=>v.max[k])));
 const step=Math.max(...high.map((v,k)=>v-low[k]))/resolution,pad=blend*2+step*3;
 const origin=low.map(v=>v-pad),size=high.map((v,k)=>Math.ceil((v+pad-origin[k])/step)+1);
 const [nx,ny,nz]=size,N=nx*ny*nz;if(!Number.isFinite(step)||step<=0||N>3200000)throw Error('Fusion grid exceeds budget');
 const field=new Float32Array(N),id=(x,y,z)=>x+nx*(y+ny*z),at=i=>[origin[0]+i%nx*step,origin[1]+Math.floor(i/nx)%ny*step,origin[2]+Math.floor(i/(nx*ny))*step];
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const px=origin[0]+x*step,py=origin[1]+y*step,pz=origin[2]+z*step;
  let d=Infinity;
  for(const v of volumes){
   const lower=Math.hypot(Math.max(v.min[0]-px,px-v.max[0],0),Math.max(v.min[1]-py,py-v.max[1],0),Math.max(v.min[2]-pz,pz-v.max[2],0));
   // Bounds are acceleration only, with generous padding for approximate elliptical distances.
   if(lower>Math.max(0,d)+blend+step*3&&lower>step*4)continue;
   d=smoothMin(d,v.distance(px,py,pz),blend);
  }
  field[id(x,y,z)]=Math.abs(d)<step*1e-6?step*1e-6:d;
 }
 return extract(field,origin,size,step,resolution,low,high);
}

// Evaluate compact fields only in the voxel blocks touched by each muscle.
// Same sign convention, edge welding and extraction as the A2 tools.
export function fuseLocalVolumes(volumes,{resolution,blend}){
 if(!volumes.length||volumes.length>320||!Number.isInteger(resolution)||resolution<48||resolution>220||
    !Number.isFinite(blend)||blend<0||blend>.08) throw Error('Invalid local fusion settings');
 const low=[0,1,2].map(k=>Math.min(...volumes.map(v=>v.min[k]))),high=[0,1,2].map(k=>Math.max(...volumes.map(v=>v.max[k])));
 const step=Math.max(...high.map((v,k)=>v-low[k]))/resolution;
 const origin=low.map(v=>v-blend*2-step*3);
 const size=high.map((v,k)=>Math.ceil((v+blend*2-origin[k])/step)+4);
 const [nx,ny,nz]=size,N=nx*ny*nz;
 if(!Number.isFinite(N)||N>6200000)throw Error('Anatomy grid exceeds budget');
 const field=new Float32Array(N).fill(1);
 for(const v of volumes){
  const k=v.blend??blend,margin=k*2+step*3;
  const lo=v.min.map((p,i)=>Math.max(0,Math.floor((p-margin-origin[i])/step)));
  const hi=v.max.map((p,i)=>Math.min(size[i]-1,Math.ceil((p+margin-origin[i])/step)));
  for(let z=lo[2];z<=hi[2];z++)for(let y=lo[1];y<=hi[1];y++){
   let i=lo[0]+nx*(y+ny*z);
   for(let x=lo[0];x<=hi[0];x++,i++){
    const d=v.distance(origin[0]+x*step,origin[1]+y*step,origin[2]+z*step);
    field[i]=smoothMin(field[i],d,k);
   }
  }
 }
 for(let i=0;i<N;i++)if(Math.abs(field[i])<step*1e-6)field[i]=step*1e-6;
 return extract(field,origin,size,step,resolution,low,high);
}

function extract(field,origin,size,step,resolution,low,high){
 const [nx,ny,nz]=size,N=nx*ny*nz,id=(x,y,z)=>x+nx*(y+ny*z),at=i=>[origin[0]+i%nx*step,origin[1]+Math.floor(i/nx)%ny*step,origin[2]+Math.floor(i/(nx*ny))*step];
 const positions=[],indices=[],uv=[],edges=new Map();
 function edge(a,b){
  const key=Math.min(a,b)*N+Math.max(a,b);let i=edges.get(key);if(i!==undefined)return i;
  // Keep intersections a small fraction of a cell away from its corners.
  // This preserves the sign topology and shared edge indices while avoiding
  // near-zero triangles and Float32 vertex collapse on small metric meshes.
  const p=at(a),q=at(b),t=clamp(field[a]/(field[a]-field[b]),.005,.995),r=p.map((v,k)=>v+(q[k]-v)*t);
  i=positions.length/3;positions.push(...r);edges.set(key,i);return i;
 }
 function tri(a,b,c,inside,outside){
  const p=positions.slice(a*3,a*3+3),q=positions.slice(b*3,b*3+3),r=positions.slice(c*3,c*3+3),u=sub(q,p),v=sub(r,p),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  if(dot(n,sub(at(outside),at(inside)))<0)indices.push(a,c,b);else indices.push(a,b,c);
 }
 const tets=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
 for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
  const c=[id(x,y,z),id(x+1,y,z),id(x,y+1,z),id(x+1,y+1,z),id(x,y,z+1),id(x+1,y,z+1),id(x,y+1,z+1),id(x+1,y+1,z+1)];
  if(c.every(i=>field[i]>0)||c.every(i=>field[i]<0))continue;
  for(const t of tets){const ins=[],outs=[];for(const k of t)(field[c[k]]<0?ins:outs).push(c[k]);
   if(ins.length===1){const a=ins[0];tri(...outs.map(b=>edge(a,b)),a,outs[0]);}
   else if(ins.length===3){const b=outs[0];tri(...ins.map(a=>edge(a,b)),ins[0],b);}
   else if(ins.length===2){const [a,b]=ins,[c,d]=outs,ac=edge(a,c),ad=edge(a,d),bc=edge(b,c),bd=edge(b,d);tri(ac,ad,bd,a,c);tri(ac,bd,bc,a,c);}
  }
 }
 // UVs are deliberately provisional cylindrical projection; no production unwrap.
 for(let i=0;i<positions.length;i+=3)uv.push(Math.atan2(positions[i],positions[i+2])/(2*Math.PI)+.5,(positions[i+1]-low[1])/(high[1]-low[1]));
 return {name:'fused_surface',positions,indices,uv,grid:{resolution,size,step},uvQuality:'provisional'};
}
export function auditSurface(s){
 const n=s.positions.length/3,parent=Array.from({length:n},(_,i)=>i),edges=new Map();let degenerate=0,volume=0;
 const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
 for(let i=0;i<s.indices.length;i+=3){const [a,b,c]=s.indices.slice(i,i+3);if([a,b,c].some(x=>!Number.isInteger(x)||x<0||x>=n))throw Error('Invalid index');
  parent[find(b)]=find(a);parent[find(c)]=find(a);
  const p=s.positions.slice(a*3,a*3+3),q=s.positions.slice(b*3,b*3+3),r=s.positions.slice(c*3,c*3+3),u=sub(q,p),v=sub(r,p),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  if(norm(cross)<1e-14)degenerate++;volume+=dot(p,[q[1]*r[2]-q[2]*r[1],q[2]*r[0]-q[0]*r[2],q[0]*r[1]-q[1]*r[0]])/6;
  for(const [x,y] of [[a,b],[b,c],[c,a]]){const k=Math.min(x,y)*n+Math.max(x,y),e=edges.get(k)||[0,0];e[0]++;e[1]+=x<y?1:-1;edges.set(k,e);}
 }
 return {vertices:n,triangles:s.indices.length/3,components:new Set(parent.map((_,i)=>find(i))).size,boundary:[...edges.values()].filter(e=>e[0]===1).length,nonManifold:[...edges.values()].filter(e=>e[0]>2).length,orientationErrors:[...edges.values()].filter(e=>e[0]===2&&e[1]!==0).length,degenerate,volume};
}
