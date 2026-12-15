globalThis.ISKAZHENIE_R10_GRAPHICS = (()=>{
'use strict';
const models={"male":{"body":"assets/legacy/fa2e554f0126c68e71fa.webp","anchors":{"neck":[510,294],"head":[510,175],"chest":[510,414],"waist":[510,650],"pelvis":[510,760],"shoulderL":[326,350],"shoulderR":[693,350],"hipL":[403,755],"hipR":[620,755],"kneeL":[389,1032],"kneeR":[631,1032],"ankleL":[343,1396],"ankleR":[678,1396],"elbowL":[300.0077840967966,566],"wristL":[259.4930886269009,781],"elbowR":[718.0713689347149,566],"wristR":[758.4195765382442,781]},"shirt":{"x":286,"y":276,"src":"assets/legacy/99bcef1da259d854e992.webp"},"arms":[{"x":227,"y":315,"w":162,"h":588,"elbow":[300.0077840967966,566],"wrist":[259.4930886269009,781],"skin":"assets/legacy/230498f29772fb58cacd.webp"},{"x":630,"y":317,"w":162,"h":585,"elbow":[718.0713689347149,566],"wrist":[758.4195765382442,781],"skin":"assets/legacy/44e2ba358218c04ecb6a.webp"}],"vest":{"x":365,"y":294,"src":"assets/legacy/81206cfde3f645bc257f.webp"},"pants":{"x":302,"y":666,"src":"assets/legacy/b20f6238c0930b3405c6.webp"},"boots":{"x":256,"y":1268,"src":"assets/legacy/5a406b801e4f4a10067d.webp"}},"female":{"body":"assets/legacy/3e96eec3ea50e9fdefa8.webp","anchors":{"neck":[510,295],"head":[510,175],"chest":[510,407],"waist":[510,644],"pelvis":[510,747],"shoulderL":[359,341],"shoulderR":[655,341],"hipL":[414,752],"hipR":[607,752],"kneeL":[400,1026],"kneeR":[621,1026],"ankleL":[365,1400],"ankleR":[655,1400],"elbowL":[347.097494229056,550],"wristL":[296.4455192603533,782],"elbowR":[664.6303587923311,550],"wristR":[721.218665165931,782]},"shirt":{"x":330,"y":286,"src":"assets/legacy/456821665d56d06ace3d.webp"},"arms":[{"x":265,"y":318,"w":154,"h":579,"elbow":[347.097494229056,550],"wrist":[296.4455192603533,782],"skin":"assets/legacy/7ff4201bdc00394de560.webp"},{"x":589,"y":320,"w":166,"h":575,"elbow":[664.6303587923311,550],"wrist":[721.218665165931,782],"skin":"assets/legacy/323288bda215ecc7e07a.webp"}],"vest":{"x":378,"y":294,"src":"assets/legacy/6819e6b97e079f48ac40.webp"},"pants":{"x":316,"y":660,"src":"assets/legacy/ca17ca6650916b88dc79.webp"},"boots":{"x":282,"y":1268,"src":"assets/legacy/355baa1494687ce279d3.webp"}}};
const headTextureSources={"helmet":"assets/legacy/827290ccf0c276410fb9.webp","resp":"assets/legacy/3333b26b256e334de7d1.webp","mask":"assets/legacy/e48c008241426428316c.webp","visor":"assets/legacy/2c62c15211f0122af10b.webp"};
const headTextureFit={"male":{"helmet":[421,42,179,232],"resp":[444,191,133,83],"mask":[437,181,146,94],"visor":[430,154,160,52]},"female":{"helmet":[426,43,168,224],"resp":[452,192,116,76],"mask":[445,182,130,86],"visor":[438,157,144,48]}};
function fitBarePants(pants,body,m){
 const c=document.createElement('canvas'),w=pants.width,h=pants.height+65,W=w+40;c.width=W;c.height=h;
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(pants,20,0);
 const p=pixels(pants),b=pixels(body),out=g.getImageData(0,0,W,h),d=out.data,px=m.pants.x,py=m.pants.y,mid=w>>1,bmid=body.width>>1;
 const clamp=(v,a,z)=>Math.max(a,Math.min(z,v)),start=1090-py,her=m.anchors.ankleL[1]+28-py;
 function bounds(data,stride,row,left,right){let lo=-1,hi=-1;for(let x=left;x<right;x++){if(data[(row*stride+x)*4+3]>127){if(lo<0)lo=x;hi=x;}}return lo<0?null:[lo,hi];}
 function sample(y,x,k){x=clamp(x,0,w-1);y=clamp(y,0,pants.height-1);let x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0;let a=(y0*w+x0)*4+k,bb=(y0*w+Math.min(w-1,x0+1))*4+k,cc=(Math.min(pants.height-1,y0+1)*w+x0)*4+k,dd=(Math.min(pants.height-1,y0+1)*w+Math.min(w-1,x0+1))*4+k;return (p[a]*(1-fx)+p[bb]*fx)*(1-fy)+(p[cc]*(1-fx)+p[dd]*fx)*fy;}
 for(let y=start;y<h;y++){
  d.fill(0,y*W*4,(y+1)*W*4);
  for(let side=0;side<2;side++){
   const hem=her+(side?3:-3),fold=hem-45;if(y>hem+12)continue;
   const t=clamp((y-start)/125,0,1),blend=t*t*(3-2*t),lower=clamp((y-start)/(fold-start),0,1);
   let sy=start+lower*(pants.height-1-start),cuff=y>fold-10;
   if(cuff)sy=pants.height-104+(y-fold)*.75;
   sy=clamp(sy,start,pants.height-2);
   const sb=bounds(p,w,Math.round(sy),side?mid:0,side?w:mid),bb=bounds(b,body.width,clamp(py+y,0,body.height-1),side?bmid:0,side?body.width:bmid);
   if(!sb||!bb)continue;
   let sc=(sb[0]+sb[1])/2,sw=sb[1]-sb[0]+1,bc=(bb[0]+bb[1])/2-px,bw=bb[1]-bb[0]+1;
   let center=sc*(1-blend)+bc*blend, width=sw*(1-blend)+(bw+24)*blend;
   if(y>fold-18)width+=7*Math.exp(-Math.pow((y-fold-14)/27,2));
   center+=blend*1.7*Math.sin((y-start)/32+side*2);
   for(let x=Math.max(-18,Math.floor(center-width/2-2));x<Math.min(w+18,Math.ceil(center+width/2+2));x++){
    const u=(x-center)/(width/2),edge=clamp((1-Math.abs(u))*width/2+.5,0,1);if(edge<=0)continue;
    const curve=9*(1-u*u)+(side?5:-5)*u+2.6*Math.sin(u*5+side*2),bottom=hem+curve,alpha=edge*clamp(bottom-y+.5,0,1);if(alpha<=0)continue;
    const fy=y-fold-curve*.8,rolled=fy>=0,fx=clamp(sc+u*(sw-1)/2,0,w-1);
    let sourceY=rolled?clamp(pants.height-105+fy*.72+2*Math.sin(u*4),start,pants.height-2):sy;
    let light=1;
    if(rolled){light=1.30+.13*Math.cos(u*2.7)+.09*Math.sin(fy/9+u*5);light-=.32*Math.exp(-Math.pow((fy-1.5)/2.6,2));light-=.36*Math.exp(-Math.pow((bottom-y-1.8)/2.8,2));light+=.13*Math.exp(-Math.pow((bottom-y-6)/2.3,2));light-=.13*Math.exp(-Math.pow((u-.72)/.1,2));}
    else{light-=.18*Math.exp(-Math.pow((fy+1.5)/3,2));}
    const i=(y*W+x+20)*4;
    for(let k=0;k<3;k++){let q=sample(sourceY,fx,k);d[i+k]=rolled?clamp(q*light*.92+[111,101,83][k]*.08,0,255):q*light;}
    d[i+3]=255*alpha;
   }
  }
 }
 g.putImageData(out,0,0);return c;
}

function fitGlove(a,skin,i){
 const c=document.createElement('canvas');c.width=a.w;c.height=a.h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(skin,0,0);
 const im=g.getImageData(0,0,a.w,a.h),d=im.data,orig=new Uint8ClampedArray(d),w=a.w,h=a.h,wy=a.wrist[1]-a.y;
 const clamp=(v,l=0,r=1)=>Math.max(l,Math.min(r,v));const mix=(x,y,t)=>x+(y-x)*t;
 for(let y=Math.max(0,Math.floor(wy-31));y<h;y++){
  let l=w,r=-1;for(let x=0;x<w;x++){if(orig[(y*w+x)*4+3]>100){l=Math.min(l,x);r=Math.max(r,x);}}if(r<=l)continue;
  for(let x=l;x<=r;x++){
   const k=(y*w+x)*4;if(!orig[k+3])continue;
   const u=i?1-(x-l)/(r-l):(x-l)/(r-l),t=y-wy,edge=-24+4*Math.sin(u*Math.PI)+2*(u-.5),f=clamp(t-edge+.5);if(!f)continue;
   const lum=.25*orig[k]+.55*orig[k+1]+.20*orig[k+2];
   const weave=2.2*Math.sin(x*2.7+y*1.1)+1.4*Math.cos(y*2.5-x*.7),grain=(((x*73856093^y*19349663)>>>0)%17-8)*.20;
   let v=24+lum*.27+weave+grain;
   // Short wrist closure, curved stitched edges, no silhouette expansion.
   const wrist=t-edge;
   if(wrist<20){v=31+lum*.27+weave*.45;v+=5*Math.sin(wrist*1.4);if(wrist<2||wrist>17)v-=11; if(wrist>4&&wrist<6)v+=13;}
   // Low-profile molded knuckle panel, fitted inside each palm contour.
   const px=(u-.35)/.31,py=(t-39+10*(u-.35))/22;
   const shape=Math.pow(Math.abs(px),3)+Math.pow(Math.abs(py),3);
   const panel=clamp((1-shape)*8);
   if(panel>0){const spec=10*Math.max(0,1-Math.abs(px+.25))+5*Math.max(0,1-Math.abs(py+.3));const rim=shape>.77? -13:0;v=mix(v,29+lum*.18+spec+rim+grain,panel);}
   const seam=Math.abs(u-(.12+.05*Math.sin(t*.05)));
   if(t>0&&t<73&&seam<.018)v+=10;
   if(t>62){v-=3;const ridge=Math.abs(Math.sin((t+8*u)*.27));if(ridge<.10)v-=5;}
   const rgb=[v*1.06,v*1.09,v*.96];for(let ch=0;ch<3;ch++)d[k+ch]=mix(orig[k+ch],clamp(rgb[ch],0,255),f);
  }
 }
 g.putImageData(im,0,0);return c;
}


function pixels(im){const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);return g.getImageData(0,0,c.width,c.height).data;}

const pending=new Map(), imageCache=new Map();
function load(src){if(!src)return Promise.resolve(null);if(!imageCache.has(src))imageCache.set(src,new Promise((ok,fail)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>fail(Error('R10 texture decode'));im.src=src;}));return imageCache.get(src);}
const itemMap=Object.freeze({lightArmor:1,tacticalArmor:2,aegisArmor:3,b214_vest:2,survivor_legs:4,survivor_feet:8,survivor_hands:16,survivor_head:32,hunger_head:64,r10_helmet:32,r10_resp:64,r10_mask:128,r10_visor:256,r10_headset:352});
function bits(e={}){return Object.values(e).reduce((n,id)=>n|(itemMap[id]||0),0);}
function mapped(id){return !!itemMap[id];}
function arenaSupported(e={}){return ['armor','head','hands','legs','feet','backpack','accessory'].every(k=>!e[k]||mapped(e[k]));}
function icon(id,sex){const m=models[sex]||models.male,b=itemMap[id];if(!b)return null;if(b&32)return headTextureSources.helmet;if(b&64)return headTextureSources.resp;if(b&128)return headTextureSources.mask;if(b&256)return headTextureSources.visor;if(b&2)return m.vest.src;if(b&1)return m.shirt.src;if(b&4)return m.pants.src;if(b&8)return m.boots.src;return null;}
function canvas(w=1020,h=1620){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
async function prepare(sex){if(!pending.has(sex))pending.set(sex,(async()=>{const m=models[sex], [body,arms,shirt,vest,pants,boots,head]=await Promise.all([load(m.body),Promise.all(m.arms.map(async(a,i)=>{const skin=await load(a.skin);return {...a,skin,glove:fitGlove(a,skin,i)};})),load(m.shirt.src),load(m.vest.src),load(m.pants.src),load(m.boots.src),Promise.all(Object.entries(headTextureSources).map(async([k,v])=>[k,await load(v)]))]);return {sex,m,body,arms,shirt,vest,pants,boots,pantsBare:fitBarePants(pants,body,m),head:Object.fromEntries(head)};})());return pending.get(sex);}
function clothing(g,q,b){const m=q.m;if(b&4){if(b&8)g.drawImage(q.pants,m.pants.x,m.pants.y);else g.drawImage(q.pantsBare,m.pants.x-20,m.pants.y);}if(b&8)g.drawImage(q.boots,m.boots.x,m.boots.y);}
function upper(g,q,b){const m=q.m;if(b&1)g.drawImage(q.shirt,m.shirt.x,m.shirt.y);if(b&2)g.drawImage(q.vest,m.vest.x,m.vest.y);for(const [id,bit] of [['helmet',32],['resp',64],['mask',128],['visor',256]])if(b&bit)g.drawImage(q.head[id],...headTextureFit[q.sex][id]);}
function draw(g,q,b){g.drawImage(q.body,0,0);for(const a of q.arms)g.drawImage(b&16?a.glove:a.skin,a.x,a.y);clothing(g,q,b);upper(g,q,b);}
// All combat transforms are presentation only. Texture strips are prepared once per loadout.
function spriteParts(q,b){const body=canvas(),top=canvas();const g=body.getContext('2d');g.drawImage(q.body,0,0);clothing(g,q,b);upper(top.getContext('2d'),q,b);const arms=q.arms.map(a=>{const im=b&16?a.glove:a.skin,ey=Math.round(a.elbow[1]-a.y),wy=Math.round(a.wrist[1]-a.y),s=q.m.anchors[a===q.arms[0]?'shoulderL':'shoulderR'];const crop=(y0,y1)=>{const c=canvas(a.w,y1-y0);c.getContext('2d').drawImage(im,0,y0,a.w,y1-y0,0,0,a.w,y1-y0);return {url:c.toDataURL(),x:a.x,y:a.y+y0,w:a.w,h:y1-y0};};return {s,e:a.elbow,w:a.wrist,hand:[a.wrist[0]+(a===q.arms[0]?-8:8),a.wrist[1]+64],upper:crop(0,ey+8),lower:crop(Math.max(0,ey-8),Math.min(a.h,wy+11)),palm:crop(Math.max(0,wy-8),a.h)};});const legSource=canvas();legSource.getContext('2d').drawImage(body,0,0);
 const legs=['L','R'].map((side,i)=>{const a=q.m.anchors,h=a['hip'+side],k=a['knee'+side],n=a['ankle'+side],x=i?510:0,w=510;
 const crop=(y0,y1)=>{y0=Math.max(0,Math.floor(y0));y1=Math.min(1620,Math.ceil(y1));const c=canvas(w,y1-y0);c.getContext('2d').drawImage(legSource,x,y0,w,y1-y0,0,0,w,y1-y0);return {url:c.toDataURL(),x,y:y0,w,h:y1-y0};};
 return {hip:h,knee:k,ankle:n,thigh:crop(h[1]-28,k[1]+14),shin:crop(k[1]-14,n[1]+14),foot:crop(n[1]-14,1620)};});
 g.clearRect(0,815,1020,805);return {body:body.toDataURL(),top:top.toDataURL(),arms,legs};}
return Object.freeze({models,headTextureSources,headTextureFit,bits,mapped,arenaSupported,icon,prepare,draw,spriteParts});
})();
