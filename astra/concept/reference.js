// I1: local, deterministic silhouette matching. No semantic AI or network upload.
const N=96;
export function silhouette(data,w,h,background=false){
  if(data.length!==4*w*h)throw Error('Invalid RGBA');
  const mask=new Uint8Array(w*h);
  let transparent=0;
  for(let i=0;i<mask.length;i++)if(data[4*i+3]<32)transparent++;
  if(transparent>mask.length*.05){
    for(let i=0;i<mask.length;i++)mask[i]=+(data[4*i+3]>=128);
  }else if(background){
    // Accept only a nearly uniform border; flood-fill connected background.
    const corners=[0,w-1,(h-1)*w,w*h-1];
    const rgb=corners.map(i=>Array.from(data.slice(4*i,4*i+3)));
    const ref=rgb[0],distance=i=>Math.hypot(...ref.map((v,k)=>v-data[4*i+k]));
    const border=[];
    for(let x=0;x<w;x++)border.push(x,(h-1)*w+x);
    for(let y=1;y<h-1;y++)border.push(y*w,y*w+w-1);
    if(border.filter(i=>distance(i)<32).length<border.length*.93)
      throw Error('Нужен прозрачный PNG или однотонный фон с отступами');
    mask.fill(1);
    const q=[];
    const visit=i=>{if(mask[i]&&distance(i)<36){mask[i]=0;q.push(i);}};
    border.forEach(visit);
    for(let k=0;k<q.length;k++){
      const i=q[k],x=i%w,y=Math.floor(i/w);
      if(x)visit(i-1);if(x<w-1)visit(i+1);
      if(y)visit(i-w);if(y<h-1)visit(i+w);
    }
  }else throw Error('Нет прозрачного силуэта модели');
  let x0=w,y0=h,x1=-1,y1=-1,count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mask[y*w+x]){
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);count++;
  }
  if(count<w*h*.025||count>w*h*.93||x1-x0<8||y1-y0<16)
    throw Error('Не удалось выделить фигуру целиком');
  if(x0===0||y0===0||x1===w-1||y1===h-1)
    throw Error('Фигура обрезана краем изображения');
  const bw=x1-x0+1,bh=y1-y0+1,scale=(N-6)/Math.max(bw,bh);
  const dw=bw*scale,dh=bh*scale,ox=(N-dw)/2,oy=(N-dh)/2;
  const normalized=new Uint8Array(N*N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const sx=Math.floor((x+.5-ox)/scale),sy=Math.floor((y+.5-oy)/scale);
    if(sx>=0&&sx<bw&&sy>=0&&sy<bh)normalized[y*N+x]=mask[(y0+sy)*w+x0+sx];
  }
  return {mask:normalized,aspect:bw/bh,coverage:count/(bw*bh)};
}
export function overlap(a,b){
  let both=0,either=0;
  for(let i=0;i<a.mask.length;i++){both+=a.mask[i]&b.mask[i];either+=a.mask[i]|b.mask[i];}
  return both/Math.max(1,either);
}
export function pixels(source){
  const c=document.createElement('canvas'),s=Math.min(1,384/Math.max(source.width,source.height));
  c.width=Math.max(1,Math.round(source.width*s));c.height=Math.max(1,Math.round(source.height*s));
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(source,0,0,c.width,c.height);
  return g.getImageData(0,0,c.width,c.height);
}
export async function readReference(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>16*1024*1024)
    throw Error('PNG/JPEG/WebP до 16 МиБ');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await img.decode();
    if(img.naturalWidth*img.naturalHeight>16000000)throw Error('Изображение слишком большое');
    const p=pixels(img),target=silhouette(p.data,p.width,p.height,true);
    const c=document.createElement('canvas');c.width=p.width;c.height=p.height;
    c.getContext('2d').putImageData(p,0,0);
    return {target,preview:c.toDataURL('image/png'),name:file.name};
  }finally{URL.revokeObjectURL(url);}
}
export async function fitReference(engine, target, candidates, progress=()=>{}){
  let best=null,attempts=0;
  const score=cfg=>{
    engine.reshape(cfg);
    const canvas=engine.render(cfg,256,320,'clay',null,true);
    const p=pixels(canvas);return overlap(target,silhouette(p.data,p.width,p.height));
  };
  for(const cfg of candidates){
    await engine.mount(cfg);
    const value=score(cfg);attempts++;
    if(!best||value>best.score)best={cfg:structuredClone(cfg),score:value};
    progress(attempts);
  }
  await engine.mount(best.cfg);
  const baseline=best.score;
  const axes=best.cfg.who==='scavenger'?['shoulders','waist','hump','calves']:['shoulders','waist','chest','thighs'];
  for(const name of axes){
    const original=best.cfg.shape[name]??0;
    for(const delta of [-.35,.35]){
      const next=structuredClone(best.cfg);
      next.shape[name]=Math.max(-1,Math.min(1,original+delta));
      let value;
      try{value=score(next);}catch(e){if(!/Складка сетки|Вырожденный касательный/.test(e.message))throw e;continue;}
      attempts++;progress(attempts);
      if(value>best.score+1e-6)best={cfg:next,score:value};
    }
  }
  await engine.mount(best.cfg);
  return {...best,baseline,attempts};
}
