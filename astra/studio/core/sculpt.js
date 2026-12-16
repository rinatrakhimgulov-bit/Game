// NEO Anatomy Core: deterministic metric-space sculpt brushes.
// A single compact field is applied to every skin module, including overlapping
// junctions. No vertex-index dependence; same operations replay before A6 union.
import {auditSurface} from '../volume-fusion.js';
const modes=['draw','flatten','pinch','grab'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=a=>Math.hypot(...a);
const vector=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
export function normalizeSculpt(input=[]){
 if(!Array.isArray(input)||input.length>48)throw Error('До 48 операций скульптинга');
 return input.map(s=>{
  if(!s||!modes.includes(s.mode)||!vector(s.center)||!vector(s.direction)||
    !Number.isFinite(s.radius)||s.radius<.012||s.radius>.14||
    !Number.isFinite(s.strength)||Math.abs(s.strength)>.18||
    (s.mirror!==undefined&&typeof s.mirror!=='boolean')||
    s.center.some(v=>Math.abs(v)>4)||len(s.direction)<.95||len(s.direction)>1.05||
    (['flatten','pinch'].includes(s.mode)&&s.strength<0)||
    Object.keys(s).some(k=>!['mode','center','direction','radius','strength','mirror'].includes(k)))
   throw Error('Недопустимая операция скульптинга');
  const magnitude=len(s.direction);
  return {mode:s.mode,center:s.center.slice(),direction:s.direction.map(x=>x/magnitude),
          radius:s.radius,strength:s.strength,mirror:s.mirror??false};
 });
}
export function fields(s){
 const a=[s];
 if(s.mirror&&Math.abs(s.center[0])>s.radius*.5)
  a.push({...s,center:[-s.center[0],s.center[1],s.center[2]],direction:[-s.direction[0],s.direction[1],s.direction[2]],mirror:false});
 return a;
}
// Smooth compact-support displacement. Conservative derivative bound per
// stamp: draw/grab <= 1.718*|strength|; flatten/pinch <= 2.718*|strength|.
// Apply mirrored fields sequentially, not by unbounded additive blending.
export function deformPoint(x,y,z,s,out){
 const c=s.center,n=s.direction,r=s.radius;
 const a=x-c[0],b=y-c[1],d=z-c[2],q=1-(a*a+b*b+d*d)/(r*r);
 if(q<=0){out[0]=x;out[1]=y;out[2]=z;return false;}
 const k=s.strength*q*q*q;
 let dx,dy,dz;
 if(s.mode==='draw'||s.mode==='grab'){dx=n[0]*r;dy=n[1]*r;dz=n[2]*r;}
 else{
  const v=a*n[0]+b*n[1]+d*n[2];
  if(s.mode==='flatten'){dx=-v*n[0];dy=-v*n[1];dz=-v*n[2];}
  else {dx=-a+v*n[0];dy=-b+v*n[1];dz=-d+v*n[2];}
 }
 out[0]=x+k*dx;out[1]=y+k*dy;out[2]=z+k*dz;return true;
}
function cross(p,a,b,c){
 const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
 const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
 return [y*w-z*v,z*u-x*w,x*v-y*u];
}
function checkFaces(before,after,indices){
 let minRatio=1,minCos=1;
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  const n=cross(before,a,b,c),m=cross(after,a,b,c),l=len(n),k=len(m);
  if(l<1e-14||k<1e-14)throw Error('Вырожденная грань после скульптинга');
  const ratio=k/l,cos=dot(n,m)/(l*k);
  minRatio=Math.min(minRatio,ratio);minCos=Math.min(minCos,cos);
  if(ratio<.24||ratio>4.0||cos<.35)throw Error('Слишком сильная деформация грани; уменьшите кисть');
 }
 return {minAreaRatio:minRatio,minNormalCos:minCos};
}
export function applySculpt(model,strokes,bones){
 const ops=normalizeSculpt(strokes);
 if(!ops.length)return model;
 const all=ops.flatMap(fields),out=[0,0,0];
 // Protect actual rig pivots: they must remain fixed through the replay.
 // Even an anatomically reasonable stamp is refused if it shifts a pivot.
 for(const b of bones){
  let q=b.point.slice();
  for(const s of all){deformPoint(...q,s,out);q=out.slice();}
  if(Math.hypot(...q.map((v,i)=>v-b.point[i]))>.00025)throw Error('Кисть смещает сустав '+b.name+'; уменьшите радиус/силу');
 }
 const report={strokes:ops.length,fields:all.length,movedVertices:0,maxShiftMm:0,minAreaRatio:1,minNormalCos:1,parts:[],topologyPreserved:true,visualApproved:false};
 const segments=model.segments.map(m=>{
  const before=m.positions,p=before.slice();let touched=0,maxShift=0;
  for(let i=0;i<p.length;i+=3){
   let changed=false;
   for(const s of all){if(deformPoint(p[i],p[i+1],p[i+2],s,out)){
     p[i]=out[0];p[i+1]=out[1];p[i+2]=out[2];changed=true;
   }}
   if(changed){
    const shift=Math.hypot(p[i]-before[i],p[i+1]-before[i+1],p[i+2]-before[i+2]);
    if(shift>1e-9){touched++;maxShift=Math.max(maxShift,shift);}
   }
  }
  if(!touched)return m;
  if(m.name.endsWith('_eye'))throw Error('Глаз защищён: уменьшите радиус кисти');
  if(maxShift>.045)throw Error('Суммарное смещение превышает 45 мм');
  const quality=checkFaces(before,p,m.indices);
  const a=auditSurface({...m,positions:p});
  if(a.components!==1||a.boundary||a.nonManifold||a.orientationErrors||a.degenerate||a.volume<=0)
   throw Error('Нарушена целостность '+m.name);
  const old=model.audits.find(a=>a.name===m.name);
  if(!old||Math.abs(a.volume/old.volume-1)>.15)throw Error('Объём изменён более чем на 15%');
  report.movedVertices+=touched;report.maxShiftMm=Math.max(report.maxShiftMm,maxShift*1000);
  report.minAreaRatio=Math.min(report.minAreaRatio,quality.minAreaRatio);
  report.minNormalCos=Math.min(report.minNormalCos,quality.minNormalCos);
  report.parts.push({name:m.name,movedVertices:touched,maxShiftMm:maxShift*1000,...quality});
  return {...m,positions:p};
 });
 if(!report.movedVertices)throw Error('Кисти не затронули поверхность');
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const m of segments)for(let i=0;i<m.positions.length;i++){
  const k=i%3;min[k]=Math.min(min[k],m.positions[i]);max[k]=Math.max(max[k],m.positions[i]);
 }
 if(min[1]<-.001)throw Error('Скульптура пересекает пол');
 const changed=new Set(report.parts.map(m=>m.name));
 const audits=segments.map(m=>changed.has(m.name)?{name:m.name,...auditSurface(m)}:model.audits.find(a=>a.name===m.name));
 return {...model,segments,audits,bounds:{min,max},sculptReport:report};
}
