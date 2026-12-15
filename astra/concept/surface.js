import * as T from 'three';

// Approximate textile and leather finish for older albedo-only garments.
// The broad relief is an artist's height cue, not measured surface normals.
export function fabric(source,leather=false){
  const n=512,canvas=document.createElement('canvas');
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source.image,0,0,n,n);
  const a=ctx.getImageData(0,0,n,n),soft=ctx.createImageData(n,n);
  const height=new Float32Array(n*n);
  let seed=3171;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,j=i*4;
    const value=(a.data[j]*.30+a.data[j+1]*.59+a.data[j+2]*.11)/255;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const grain=(seed/4294967296)-.5;
    const weave=Math.sin(x*1.52+y*.11)*Math.cos(y*1.39+x*.19);
    height[i]=Math.sqrt(value)*(leather?1.32:.81)+grain*.12+(leather?.018:.074)*weave;
    const rough=T.MathUtils.clamp((leather?.81:.94)-value*(leather?.64:.29)+grain*.09,.24,.99);
    soft.data[j]=soft.data[j+1]=soft.data[j+2]=Math.round(rough*255);
    soft.data[j+3]=255;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,j=i*4;
    const u=(height[x>0?i-1:i]-height[x+1<n?i+1:i])*.72;
    const v=(height[y>0?i-n:i]-height[y+1<n?i+n:i])*.72;
    const s=127.5/Math.sqrt(1+u*u+v*v);
    a.data[j]=128+u*s;a.data[j+1]=128+v*s;a.data[j+2]=128+s;a.data[j+3]=255;
  }
  function map(image){
    const c=document.createElement('canvas');
    c.width=c.height=n;c.getContext('2d').putImageData(image,0,0);
    const texture=new T.CanvasTexture(c);texture.flipY=false;
    return texture;
  }
  return {normalMap:map(a),roughnessMap:map(soft)};
}
