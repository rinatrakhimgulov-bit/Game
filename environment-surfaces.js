// Source-image normalized elliptical surface annotations. No semantic water recognition.
export const MAX_REGIONS=12;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=v=>Math.round(v*10000)/10000;
export function validateRegions(regions,ground=.2){
 if(!Array.isArray(regions)||regions.length>MAX_REGIONS)throw Error('До 12 зон воды');
 return regions.map(r=>{
  if(!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite))throw Error('Некорректная зона воды');
  const [x,y,rx,ry]=r;
  if(rx<.005||ry<.005||x-rx< -1e-8||x+rx>1+1e-8||y-ry<ground-1e-8||y+ry>1+1e-8)throw Error('Зона должна находиться внутри изображения ниже границы земли');
  return r.map(round);
 });
}
export function ellipseFromDrag(a,b,ground){
 const x0=clamp(Math.min(a.x,b.x),0,1),x1=clamp(Math.max(a.x,b.x),0,1);
 const y0=clamp(Math.min(a.y,b.y),ground,1),y1=clamp(Math.max(a.y,b.y),ground,1);
 return validateRegions([[(x0+x1)/2,(y0+y1)/2,(x1-x0)/2,(y1-y0)/2]],ground)[0];
}
export function viewportRegions(regions,uv){
 const [sx,sy,ox,oy]=uv;
 if(![sx,sy,ox,oy].every(Number.isFinite)||sx<=0||sy<=0)throw Error('Некорректный кадр');
 return regions.map(([x,y,rx,ry])=>[(x-ox)/sx,(y-oy)/sy,rx/sx,ry/sy]).filter(([x,y,rx,ry])=>x+rx>0&&x-rx<1&&y+ry>0&&y-ry<1);
}
// Candidate patches only: local brightness contrast + horizontal shape + low texture.
export function suggestWater(data,w,h,ground){
 const lum=(x,y)=>{const i=(y*w+x)*4;return (.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])/255;};
 const candidates=[];
 for(let gy=0;gy<20;gy++)for(let gx=0;gx<12;gx++){
  const x=(gx+.5)/12,y=(gy+.5)/20,rx=.04,ry=.022;
  if(y-ry<ground||y+ry>1||x-rx<0||x+rx>1)continue;
  const cx=Math.round(x*(w-1)),cy=Math.round(y*(h-1)),dx=Math.max(1,Math.round(rx*w)),dy=Math.max(1,Math.round(ry*h));
  let sum=0,sq=0,n=0,ring=0,rn=0;
  for(let yy=Math.max(0,cy-dy*2);yy<=Math.min(h-1,cy+dy*2);yy++)for(let xx=Math.max(0,cx-dx*2);xx<=Math.min(w-1,cx+dx*2);xx++){
   const v=lum(xx,yy);if(Math.abs(xx-cx)<=dx&&Math.abs(yy-cy)<=dy){sum+=v;sq+=v*v;n++;}else{ring+=v;rn++;}
  }
  if(!n||!rn)continue;
  const avg=sum/n,contrast=avg-ring/rn,noise=Math.sqrt(Math.max(0,sq/n-avg*avg));
  const score=contrast-noise*.25;
  if(avg>.12&&contrast>.035&&score>.025)candidates.push({region:[x,y,rx,ry].map(round),score:round(score)});
 }
 const out=[];
 for(const a of candidates.sort((a,b)=>b.score-a.score)){
  if(out.some(b=>Math.hypot((a.region[0]-b.region[0])/.12,(a.region[1]-b.region[1])/.065)<1))continue;
  out.push(a);if(out.length===6)break;
 }
 return out;
}
