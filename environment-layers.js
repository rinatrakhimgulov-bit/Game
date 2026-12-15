// I3: reusable image-space region geometry; no location-specific templates.
const bounded=(n)=>Number.isFinite(n)&&n>=0&&n<=1;
const kinds=['far','middle','near','ground','foreground'];
export function validateLayers(layers){
 if(!Array.isArray(layers)||layers.length>24)throw Error('До 24 слоёв');
 return layers.map((l,i)=>{
  if(!l||!kinds.includes(l.kind)||!bounded(l.depth)||!Array.isArray(l.points)||l.points.length<3||l.points.length>64)throw Error('Некорректный слой '+(i+1));
  const points=l.points.map(p=>{if(!Array.isArray(p)||p.length!==2||!p.every(bounded))throw Error('Точка вне изображения');return p.map(n=>Math.round(n*100000)/100000);});
  const area=Math.abs(points.reduce((sum,p,j)=>{const q=points[(j+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0))/2;
  if(area<.00005)throw Error('Слишком малая площадь слоя');
  return {kind:l.kind,depth:l.depth,points};
 });
}
export function contains(points,x,y){
 let inside=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [a,b]=points[i],[c,d]=points[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
 }
 return inside;
}
export function rasterizeLayers(w,h,regions,base){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||w*h>1048576||base?.length!==w*h*4)throw Error('Некорректная карта');
 const layers=validateLayers(regions),depth=new Uint8ClampedArray(base),labels=new Uint8Array(w*h),masks=layers.map(()=>new Uint8Array(w*h));
 // Order is explicit: later layers replace earlier depth/label values.
 layers.forEach((l,i)=>{
  const xs=l.points.map(p=>p[0]),ys=l.points.map(p=>p[1]),v=Math.round(l.depth*255);
  const x0=Math.max(0,Math.floor(Math.min(...xs)*w)),x1=Math.min(w,Math.ceil(Math.max(...xs)*w));
  const y0=Math.max(0,Math.floor(Math.min(...ys)*h)),y1=Math.min(h,Math.ceil(Math.max(...ys)*h));
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(contains(l.points,(x+.5)/w,(y+.5)/h)){
   const k=y*w+x;masks[i][k]=255;labels[k]=i+1;depth[k*4]=depth[k*4+1]=depth[k*4+2]=v;depth[k*4+3]=255;
  }
 });
 return {depth,labels,masks};
}
