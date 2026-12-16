import * as T from 'three';
import {MeshBVH} from 'three-mesh-bvh';

const pixelByte=x=>Math.round((Math.min(1,Math.max(-1,x))*.5+.5)*255);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function count(g){return (g.index?.count??g.attributes.position.count)/3;}
function check(g){
 const p=g?.getAttribute('position');
 if(!p||p.itemSize!==3||!Number.isInteger(count(g))||count(g)<1)throw Error('Нужна триангулированная сетка');
}
export async function projectDetailNormals(low,high,{resolution=256,cage,pad=3,progress=()=>{},yieldWork=async()=>{}}={}){
 check(low);check(high);
 if(![32,64,128,256,512].includes(resolution)||!Number.isFinite(cage)||cage<=0||!Number.isInteger(pad)||pad<0||pad>8)throw Error('Неверные параметры запекания');
 if(count(low)>35000||count(high)>250000)throw Error('Лимит сетки: 35 000 игровых и 250 000 исходных треугольников');
 const dst=low.clone(),src=high.clone(),n=resolution,uv=dst.getAttribute('uv');
 if(!uv||uv.count!==dst.attributes.position.count||uv.itemSize!==2)throw Error('У игровой модели должна быть UV-развёртка');
 for(let i=0;i<uv.count;i++)if(![uv.getX(i),uv.getY(i)].every(v=>Number.isFinite(v)&&v>=-1e-6&&v<=1.000001))throw Error('UV должны лежать в плитке 0–1');
 if(!dst.attributes.normal)dst.computeVertexNormals();
 if(!src.attributes.normal)src.computeVertexNormals();
 if(!dst.index){const a=dst.attributes.position.count;dst.setIndex(Array.from({length:a},(_,i)=>i));}
 dst.computeTangents();
 const tan=dst.attributes.tangent,k=dst.index,normal=dst.attributes.normal,position=dst.attributes.position;
 const rays=new MeshBVH(src,{indirect:true}),ray=new T.Ray(),N=new T.Vector3(),P=new T.Vector3(),U=new T.Vector3(),V=new T.Vector3(),H=new T.Vector3();
 const pixels=new Uint8Array(n*n*4),claimed=new Uint8Array(n*n),hitMask=new Uint8Array(n*n);
 for(let i=0;i<pixels.length;i+=4)pixels.set([128,128,255,255],i);
 let covered=0,hits=0,overlap=0,degenerateUV=0;
 const mix=(a,i,j,l,s,t,w)=>a.getX(i)*s+a.getX(j)*t+a.getX(l)*w;
 const blend=(v,a,i,j,l,s,t,w)=>v.set(mix(a,i,j,l,s,t,w),a.getY(i)*s+a.getY(j)*t+a.getY(l)*w,a.getZ(i)*s+a.getZ(j)*t+a.getZ(l)*w);
 for(let f=0;f<k.count;f+=3){
  if(f%48===0){progress(f/k.count);await yieldWork();}
  const i=k.getX(f),j=k.getX(f+1),l=k.getX(f+2);
  const ax=uv.getX(i),ay=uv.getY(i),bx=uv.getX(j),by=uv.getY(j),cx=uv.getX(l),cy=uv.getY(l);
  const d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  if(Math.abs(d)<1e-12){degenerateUV++;continue;}
  const loX=clamp(Math.ceil(Math.min(ax,bx,cx)*n-.5),0,n-1),hiX=clamp(Math.floor(Math.max(ax,bx,cx)*n-.5),0,n-1);
  const loY=clamp(Math.ceil(Math.min(ay,by,cy)*n-.5),0,n-1),hiY=clamp(Math.floor(Math.max(ay,by,cy)*n-.5),0,n-1);
  for(let y=loY;y<=hiY;y++)for(let x=loX;x<=hiX;x++){
   const px=(x+.5)/n,py=(y+.5)/n,a=((by-cy)*(px-cx)+(cx-bx)*(py-cy))/d,b=((cy-ay)*(px-cx)+(ax-cx)*(py-cy))/d,c=1-a-b;
   const edge=Math.min(a,b,c);
   if(edge < -1e-8)continue;
   const idx=y*n+x,interior=edge>1e-7;
   if(claimed[idx]){if(claimed[idx]===2&&interior)overlap++;continue;}
   claimed[idx]=interior?2:1;covered++;
   blend(N,normal,i,j,l,a,b,c).normalize();blend(U,tan,i,j,l,a,b,c);
   U.addScaledVector(N,-N.dot(U)).normalize();if(N.lengthSq()<.5||U.lengthSq()<.5)continue;
   const sign=tan.getW(i)*a+tan.getW(j)*b+tan.getW(l)*c<0?-1:1;
   V.crossVectors(N,U).multiplyScalar(sign);
   blend(P,position,i,j,l,a,b,c);
   ray.origin.copy(P).addScaledVector(N,cage);ray.direction.copy(N).negate();
   const h=rays.raycastFirst(ray,T.DoubleSide,0,cage*2);
   if(!h?.normal)continue;
   H.copy(h.normal).normalize();
   if(H.dot(N)<.05)continue;
   const o=idx*4;
   pixels[o]=pixelByte(H.dot(U));pixels[o+1]=pixelByte(H.dot(V));pixels[o+2]=pixelByte(H.dot(N));
   hitMask[idx]=1;hits++;
  }
 }
 src.dispose();
 if(!covered)throw Error('UV-развёртка не покрывает ни одного пикселя');
 if(overlap)throw Error('UV-острова перекрыты: '+overlap+' пересечений');
 if(degenerateUV)throw Error('UV содержат вырожденные треугольники: '+degenerateUV);
 // Extrude the nearest sampled pixels into empty gutters, never across UV islands or into ray misses.
 let filled=hitMask;
 for(let pass=0;pass<pad;pass++){
  const next=filled.slice();
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const i=y*n+x;if(claimed[i]||filled[i])continue;
   for(const j of [x>0?i-1:-1,x+1<n?i+1:-1,y>0?i-n:-1,y+1<n?i+n:-1]){
    if(j>=0&&filled[j]){pixels.copyWithin(i*4,j*4,j*4+4);next[i]=1;break;}
   }
  }
  filled=next;
 }
 progress(1);
 return {geometry:dst,pixels,size:n,stats:{covered,hits,coverage:hits/covered,lowTriangles:count(low),highTriangles:count(high)}};
}
