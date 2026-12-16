// C1: unified final sRGB color matrix for the already-composited arena.
// No extra WebGL draw, no change to scene lights or underlying PBR factors.
// Browser compositor may allocate its own intermediate surface.
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const finite=(v,f)=>Number.isFinite(v)?v:f;
export const identityGrade=Object.freeze([1,0,0,0,0,0,1,0,0,0,0,0,1,0,0,0,0,0,1,0]);
export function gradeMatrix(options={}){
 if(options.enabled!==true)return [...identityGrade];
 const contrast=clamp(finite(options.contrast,1),.7,1.3);
 const sat=clamp(finite(options.saturation,1),0,1.4);
 const gain=Math.pow(2,clamp(finite(options.exposure,0),-.5,.5));
 const warmth=clamp(finite(options.warmth,0),-1,1)*.07;
 const lift=clamp(finite(options.lift,0),0,.06);
 const weights=[.2126,.7152,.0722],gains=[gain*(1+warmth),gain,gain*(1-warmth)];
 const result=[];
 for(let i=0;i<3;i++){
  for(let j=0;j<3;j++)result.push(gains[i]*contrast*((i===j?sat:0)+(1-sat)*weights[j]));
  result.push(0,.5*(1-contrast)+lift);
 }
 return [...result,0,0,0,1,0];
}
export function gradePixels(data,matrix){
 // For the exported opaque composite, use exactly the same sRGB transform.
 for(let i=0;i<data.length;i+=4){
  const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255,a=data[i+3]/255;
  for(let row=0;row<3;row++){
   const j=row*5;
   data[i+row]=Math.round(255*clamp(matrix[j]*r+matrix[j+1]*g+matrix[j+2]*b+matrix[j+3]*a+matrix[j+4],0,1));
  }
 }
 return data;
}
export function createCinematicGrade(host,node){
 let matrix=[...identityGrade],key='';
 function configure(options){
  const next=gradeMatrix(options),s=next.join(' ');
  if(s===key)return;key=s;matrix=next;
  node.setAttribute('values',s);
  host.style.filter=s===identityGrade.join(' ')?'none':'url(#astra-c1-grade)';
 }
 function capture(ctx,w,h){
  if(key===''||key===identityGrade.join(' '))return;
  const image=ctx.getImageData(0,0,w,h);gradePixels(image.data,matrix);ctx.putImageData(image,0,0);
 }
 return {configure,capture,stats:()=>({matrix:[...matrix],active:key!==''&&key!==identityGrade.join(' ')})};
}
