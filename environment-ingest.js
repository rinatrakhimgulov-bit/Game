// I1: deterministic image-space suggestions; not a semantic segmentation model.
import {analyzeLight} from './light-analysis.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const round=x=>Math.round(x*1000)/1000;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
export function analyzeScene(data,w,h,sourceWidth=w,sourceHeight=h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||data.length!==w*h*4)throw Error('Некорректный растр');
 const light=analyzeLight(data,w,h),lum=new Float32Array(w*h),rows=new Float32Array(h);
 let fingerprint=2166136261;
 for(let i=0;i<data.length;i++)fingerprint=Math.imul(fingerprint^data[i],16777619)>>>0;
 for(let i=0;i<lum.length;i++)lum[i]=(.2126*data[i*4]+.7152*data[i*4+1]+.0722*data[i*4+2])/255;
 for(let y=1;y<h-1;y++){
  let s=0,n=0;for(let x=Math.floor(w*.12);x<w*.88;x++){s+=Math.abs(lum[(y+1)*w+x]-lum[(y-1)*w+x]);n++;}
  rows[y]=s/Math.max(1,n);
 }
 const from=Math.ceil(h*.40),to=Math.floor(h*.76);
 let best=from,score=-1,total=0;
 for(let y=from;y<=to;y++){const q=(rows[y-1]+2*rows[y]+rows[y+1])/4;total+=q;if(q>score){best=y;score=q;}}
 const mean=total/(to-from+1),confidence=clamp((score-mean)/Math.max(.05,score),0,1);
 const horizon=round(confidence>.18?best/(h-1):.60);
 const floor=round(clamp(horizon+(1-horizon)*.52,.68,.89));
 // Highlight candidates: separated bright regions above the proposed ground boundary.
 const blocks=[];
 for(let gy=0;gy<6;gy++)for(let gx=0;gx<10;gx++){
  const x0=Math.floor(gx*w/10),x1=Math.floor((gx+1)*w/10),y0=Math.floor(gy*h/6),y1=Math.floor((gy+1)*h/6);
  if((gy+.5)/6>horizon)continue;
  let sum=0,n=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){sum+=lum[y*w+x];n++;}
  blocks.push({x:round((gx+.5)/10),y:round((gy+.5)/6),brightness:round(sum/Math.max(1,n))});
 }
 const highlights=[];
 for(const p of blocks.sort((a,b)=>b.brightness-a.brightness)){
  if(p.brightness<.10||highlights.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<.22))continue;
  highlights.push(p);if(highlights.length===3)break;
 }
 return {version:1,source:{width:sourceWidth,height:sourceHeight,sampleWidth:w,sampleHeight:h,sampleFingerprint:fingerprint.toString(16).padStart(8,'0')},method:'row-edge-heuristic',groundStart:horizon,fighterFloor:floor,depthStrength:.18,confidence:round(confidence),light,highlights,confirmed:false};
}
export function normalizeRecipe(recipe,source){
 if(recipe?.version!==1||!recipe.source||!source||['width','height','sampleWidth','sampleHeight','sampleFingerprint'].some(k=>recipe.source[k]!==source[k]))throw Error('Рецепт относится к другому изображению');
 const n=(v,a,b)=>{if(!Number.isFinite(v)||v<a||v>b)throw Error('Некорректный параметр рецепта');return v;};
 const groundStart=n(recipe.groundStart,.20,.85),fighterFloor=n(recipe.fighterFloor,.42,.90),depthStrength=n(recipe.depthStrength,0,.4);
 if(fighterFloor<=groundStart+.02)throw Error('Линия ног должна быть ниже границы земли');
 return {groundStart,fighterFloor,depthStrength,confirmed:recipe.confirmed===true};
}
export function depthPixels(w,h,groundStart){
 const pixels=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++){const v=Math.round(255*(.12+.88*smooth((y/(h-1)-groundStart)/Math.max(.01,1-groundStart))));for(let x=0;x<w;x++){const i=(y*w+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=v;pixels[i+3]=255;}}
 return pixels;
}
