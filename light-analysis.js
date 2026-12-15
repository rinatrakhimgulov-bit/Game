import {decodeSafeImage} from './safe-image.js';
// A6: deterministic LDR image statistics. This is a lighting suggestion,
// not inverse rendering or a recovered HDR light field.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const srgb=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const round=v=>Math.round(v*1000)/1000;
function tint(sums,neutral=.28){
 const max=Math.max(...sums);
 if(max<1e-8)return '#ffffff';
 return '#'+sums.map(v=>Math.round(255*srgb(clamp(neutral+(1-neutral)*v/max,0,1))).toString(16).padStart(2,'0')).join('');
}
export function analyzeLight(data,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<4||h<4||data.length!==w*h*4)throw Error('Некорректное изображение');
 const samples=[],hist=new Uint32Array(256);
 let total=0,avg=[0,0,0],lower=[0,0,0],lowerN=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;if(data[i+3]<192)continue;
  const rgb=[linear(data[i]/255),linear(data[i+1]/255),linear(data[i+2]/255)];
  const lum=luma(...rgb);
  hist[Math.min(255,Math.floor(lum*255))]++;
  total++;for(let k=0;k<3;k++)avg[k]+=rgb[k];
  if(y/h>.65){lowerN++;for(let k=0;k<3;k++)lower[k]+=rgb[k];}
  if(y/h<.82)samples.push({x:(x+.5)/w,y:(y+.5)/h,rgb,lum});
 }
 if(total<w*h*.4||samples.length<16)throw Error('Недостаточно непрозрачных пикселей');
 function percentile(p){let count=0;for(let i=0;i<256;i++){count+=hist[i];if(count>=total*p)return i/255;}return 1;}
 const median=percentile(.5),high=percentile(.94),mean=luma(...avg.map(v=>v/total));
 const threshold=Math.max(.025,median+(high-median)*.45);
 let sum=0,sx=0,sy=0,key=[0,0,0],left=0,right=0;
 for(const p of samples){
  const weight=Math.max(0,p.lum-threshold)**1.35;
  sum+=weight;sx+=weight*p.x;sy+=weight*p.y;
  if(p.x<.5)left+=weight;else right+=weight;
  for(let k=0;k<3;k++)key[k]+=weight*p.rgb[k];
 }
 const cx=sum>1e-8?sx/sum:.5,cy=sum>1e-8?sy/sum:.35;
 const directional=clamp((high-median)*2.1,0,1)*clamp(Math.abs(left-right)/Math.max(sum,1e-8),0,1);
 let secondary=[0,0,0],secondWeight=0;
 for(const p of samples){
  if(Math.abs(p.x-cx)<.27)continue;
  const max=Math.max(...p.rgb),min=Math.min(...p.rgb);
  const weight=Math.max(0,p.lum-threshold*.65)*Math.max(0,max-min);
  secondWeight+=weight;for(let k=0;k<3;k++)secondary[k]+=weight*p.rgb[k];
 }
 const contrast=clamp((high-median)*2,0,1);
 return {version:1,key:tint(sum>1e-8?key:avg),fill:tint(avg,.40),ground:tint(lowerN?lower:avg,.48),
   rim:tint(secondWeight>1e-5?secondary:avg,.35),
   direction:round(clamp((cx-.5)*2,-1,1)),height:round(clamp(1-cy,.15,.95)),
   keyPower:round(clamp(.7+2.6*Math.sqrt(high),.7,3.3)),
   fillPower:round(clamp(.25+1.5*Math.sqrt(mean),.25,1.3)),
   rimPower:round(clamp(.35+1.3*contrast,.35,1.65)),
   exposure:round(clamp(.84+.30*Math.sqrt(mean),.84,1.14)),
   confidence:round(clamp(contrast*.55+directional*.45,0,1)),
   median:round(median),highlight:round(high),mean:round(mean)};
}
export async function analyzeImage(url){
 const img=await decodeSafeImage(url);
 const c=document.createElement('canvas'),s=Math.min(1,192/Math.max(img.naturalWidth,img.naturalHeight));
 c.width=Math.max(4,Math.round(img.naturalWidth*s));c.height=Math.max(4,Math.round(img.naturalHeight*s));
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,c.width,c.height);
 const p=ctx.getImageData(0,0,c.width,c.height);return analyzeLight(p.data,p.width,p.height);
}
