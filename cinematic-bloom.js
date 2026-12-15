// C2: bounded display-space highlight glow, not HDR bloom or a new light source.
// Bright RGB channels are extracted (including saturated red/cyan), blurred, then screen blended.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f)=>Number.isFinite(v)?v:f;
export function bloomSettings(o={},width=1000){
 return {enabled:o?.enabled===true,threshold:clamp(finite(o?.threshold,.62),.35,.95),
 strength:clamp(finite(o?.strength,.22),0,.55),
 sigma:clamp(finite(o?.radius,4),1,9)*clamp(width/1000,.25,2)};
}
// Separable normalized box approximation to Gaussian; export only, never per live frame.
function box(src,dst,w,h,r,horizontal){
 const length=horizontal?w:h,lines=horizontal?h:w,step=horizontal?3:w*3,span=2*r+1;
 for(let line=0;line<lines;line++){
  const start=horizontal?line*w*3:line*3;
  for(let ch=0;ch<3;ch++){
   let sum=0;
   for(let j=-r;j<=r;j++)sum+=src[start+clamp(j,0,length-1)*step+ch];
   for(let i=0;i<length;i++){
    dst[start+i*step+ch]=sum/span;
    sum+=src[start+clamp(i+r+1,0,length-1)*step+ch]-src[start+clamp(i-r,0,length-1)*step+ch];
   }
  }
 }
}
export function bloomPixels(data,w,h,p){
 if(!p.enabled||p.strength===0)return data;
 let a=new Float32Array(w*h*3),b=new Float32Array(a.length);
 for(let i=0,j=0;i<data.length;i+=4,j+=3)
  for(let c=0;c<3;c++)a[j+c]=clamp((data[i+c]/255-p.threshold)/(1-p.threshold),0,1);
 // Three box passes approximate a Gaussian with the requested standard deviation.
 const ideal=Math.sqrt(4*p.sigma*p.sigma+1),lo=Math.max(1,Math.floor(ideal)|1);
 const lower=lo>ideal?Math.max(1,lo-2):lo,upper=lower+2;
 const n=clamp(Math.round((12*p.sigma*p.sigma-3*lower*lower-12*lower-9)/(-4*lower-4)),0,3);
 for(let k=0;k<3;k++){
  const r=((k<n?lower:upper)-1)/2;
  if(r===0)continue;
  box(a,b,w,h,r,true);box(b,a,w,h,r,false);
 }
 for(let i=0,j=0;i<data.length;i+=4,j+=3)
  for(let c=0;c<3;c++)data[i+c]=Math.round(data[i+c]+(255-data[i+c])*p.strength*clamp(a[j+c],0,1));
 return data;
}
export function createCinematicBloom(host,nodes){
 let p=bloomSettings(),key='';
 function configure(o){
  const next=bloomSettings(o,host.clientWidth),s=JSON.stringify(next);
  if(s===key)return;key=s;p=next;
  const slope=1/(1-p.threshold),intercept=-p.threshold*slope;
  for(const node of nodes.extract){node.setAttribute('slope',slope);node.setAttribute('intercept',intercept);}
  for(const node of nodes.strength)node.setAttribute('slope',p.strength);
  nodes.blur.setAttribute('stdDeviation',p.sigma);
 }
 function capture(ctx,w,h){
  if(!p.enabled||!p.strength)return;
  const im=ctx.getImageData(0,0,w,h);bloomPixels(im.data,w,h,p);ctx.putImageData(im,0,0);
 }
 return {configure,capture,stats:()=>({...p,active:p.enabled&&p.strength>0})};
}
