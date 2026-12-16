// Uniform density approximation over closed modules. Overlap remains in preview.
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function chain(points){
  const q=[];
  for(const p of points){
    while(q.length>1&&cross(q.at(-2),q.at(-1),p)<=0)q.pop();
    q.push(p);
  }
  return q.slice(0,-1);
}
export function balance(segments){
  const points=[],moment=[0,0,0];let volume6=0;
  for(const {positions:p,indices:t,name} of segments){
    if(name.endsWith('_eye'))continue;
    if(name.endsWith('_foot'))for(let i=0;i<p.length;i+=3)if(p[i+1]<.005)points.push([p[i],p[i+2]]);
    for(let i=0;i<t.length;i+=3){
      const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
      const w=p[a]*(p[b+1]*p[c+2]-p[c+1]*p[b+2])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);
      volume6+=w;
      for(let j=0;j<3;j++)moment[j]+=w*(p[a+j]+p[b+j]+p[c+j]);
    }
  }
  const center=moment.map(v=>v/(4*volume6)),ground=[center[0],center[2]];
  points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const hull=chain(points).concat(chain(points.reverse()));
  if(hull.length<3||!center.every(Number.isFinite))throw Error('Недостаточно данных опоры');
  const margin=Math.min(...hull.map((a,i)=>{
    const b=hull[(i+1)%hull.length];
    return cross(a,b,ground)/Math.hypot(b[0]-a[0],b[1]-a[1]);
  }));
  return {center,hull,margin};
}
