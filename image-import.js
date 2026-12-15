// Image-to-character V1: analysis by synthesis over the installed modules.
// The reference silhouette and colours are compared with real engine renders.
// No neural network, no new geometry, nothing leaves the browser.
// Uses only window.studio, so it needs no bundling.

const W=384,H=512,G=128;               // search render size, comparison grid
const SKIP_CLIPS=/death|dead|down|getup|get_up|fall|hit|stun/i;
const SKIP_TINT=/lash|brow|eyes|iris|hair|crop|undercut/i;
const BEAST_PARTS=['ScavengerHood','Cowl','ScavengerMantle','ScavengerBelt','ScavengerLappets'];

const tick=()=>new Promise(r=>setTimeout(r));
const make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const ctx2d=c=>c.getContext('2d',{willReadFrequently:true});
const clone=v=>JSON.parse(JSON.stringify(v));
const toLin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
const toSrgb=v=>Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055));

// ---------- reference mask ----------
export function segment(data,width,height,tolerance){
  const n=width*height,mask=new Uint8Array(n);
  let transparent=0;
  for(let i=0;i<n;i++)if(data[i*4+3]<128)transparent++;
  if(transparent>n*.05){
    for(let i=0;i<n;i++)mask[i]=data[i*4+3]>=128?1:0;
    return largest(mask,width,height);
  }
  // Features: colour plus local contrast (studio backdrops are smooth, clothing is not).
  const lum=new Float32Array(n),feat=new Float32Array(n*4);
  for(let i=0;i<n;i++)lum[i]=.3*data[i*4]+.6*data[i*4+1]+.1*data[i*4+2];
  const rough=blur(lum.map((v,i)=>{
    const x=i%width;
    return Math.abs(v-lum[x<width-1?i+1:i])+Math.abs(v-lum[i<n-width?i+width:i]);
  }),width,height,3);
  for(let i=0;i<n;i++)feat.set([data[i*4],data[i*4+1],data[i*4+2],Math.min(80,rough[i]*5)],i*4);
  // Seeds: the side edges are background, the middle column is mostly the figure.
  // The user is asked to leave a small margin around the figure.
  let bg=[],fg=[];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x,u=x/width,v=y/height;
    if(u<.07||u>.93||(v<.03&&(u<.3||u>.7)))bg.push(i);
    else if(u>.4&&u<.6&&v>.18&&v<.62)fg.push(i);
  }
  const bias=(30-tolerance)*.06;
  for(let round=0;round<4;round++){
    const back=clusters(feat,bg,7),front=clusters(feat,fg,7);
    if(!back.length||!front.length)break;
    const vote=new Float32Array(n);
    for(let i=0;i<n;i++){
      const u=(i%width)/width;
      const r=data[i*4],g=data[i*4+1],b=data[i*4+2];
      const skin=r>55&&r>g*1.18&&g>=b*.95&&r-b>22?1.6:0;
      const prior=1.2-3*Math.abs(u-.5)+skin;
      vote[i]=Math.max(-6,Math.min(6,(nearest(feat,i,back)-nearest(feat,i,front))/260))+prior+bias;
    }
    const smooth=blur(vote,width,height,2);
    bg=[];fg=[];
    for(let i=0;i<n;i++){
      const u=(i%width)/width;
      mask[i]=smooth[i]>0&&u>.015&&u<.985?1:0;
      (mask[i]?fg:bg).push(i);
    }
  }
  return fillHoles(largest(mask,width,height),width,height);
}
function blur(src,width,height,r){
  const tmp=new Float32Array(src.length),out=new Float32Array(src.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let s=0,c=0;
    for(let k=-r;k<=r;k++)if(x+k>=0&&x+k<width){s+=src[y*width+x+k];c++;}
    tmp[y*width+x]=s/c;
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let s=0,c=0;
    for(let k=-r;k<=r;k++)if(y+k>=0&&y+k<height){s+=tmp[(y+k)*width+x];c++;}
    out[y*width+x]=s/c;
  }
  return out;
}
function nearest(feat,i,centres){
  let best=Infinity;
  for(const c of centres){
    let d=0;
    for(let k=0;k<4;k++)d+=(feat[i*4+k]-c[k])**2;
    if(d<best)best=d;
  }
  return best;
}
function clusters(feat,ids,count){
  if(ids.length<count)return [];
  const step=Math.max(1,Math.floor(ids.length/4000)),sample=ids.filter((_,i)=>i%step===0);
  const sorted=[...sample].sort((a,b)=>feat[a*4]+feat[a*4+1]+feat[a*4+2]-feat[b*4]-feat[b*4+1]-feat[b*4+2]);
  let centres=Array.from({length:count},(_,k)=>{
    const i=sorted[Math.floor((k+.5)*sorted.length/count)];
    return [...feat.slice(i*4,i*4+4)];
  });
  for(let round=0;round<8;round++){
    const sums=centres.map(()=>[0,0,0,0,0]);
    for(const i of sample){
      let best=0,value=Infinity;
      centres.forEach((c,k)=>{
        let d=0;
        for(let j=0;j<4;j++)d+=(feat[i*4+j]-c[j])**2;
        if(d<value){value=d;best=k;}
      });
      for(let j=0;j<4;j++)sums[best][j]+=feat[i*4+j];
      sums[best][4]++;
    }
    centres=centres.map((c,k)=>sums[k][4]?sums[k].slice(0,4).map(v=>v/sums[k][4]):c);
  }
  return centres;
}
// Only small enclosed holes: the gap between the legs or arm and torso must stay open.
function fillHoles(mask,width,height){
  const seen=new Uint8Array(mask.length),limit=mask.length*.004;
  for(let s=0;s<mask.length;s++){
    if(mask[s]||seen[s])continue;
    const region=[s];let open=false;seen[s]=1;
    for(let h=0;h<region.length;h++){
      const i=region[h],x=i%width;
      if(x===0||x===width-1||i<width||i>=mask.length-width)open=true;
      for(const j of [x>0?i-1:-1,x<width-1?i+1:-1,i-width,i+width]){
        if(j>=0&&j<mask.length&&!mask[j]&&!seen[j]){seen[j]=1;region.push(j);}
      }
    }
    if(!open&&region.length<limit)for(const i of region)mask[i]=1;
  }
  return mask;
}
function largest(mask,width,height){
  const label=new Int32Array(mask.length);
  let best=0,bestSize=0,id=0;
  for(let s=0;s<mask.length;s++){
    if(!mask[s]||label[s])continue;
    id++;let size=0;const stack=[s];label[s]=id;
    while(stack.length){
      const i=stack.pop(),x=i%width;size++;
      for(const j of [x>0?i-1:-1,x<width-1?i+1:-1,i-width,i+width]){
        if(j>=0&&j<mask.length&&mask[j]&&!label[j]){label[j]=id;stack.push(j);}
      }
    }
    if(size>bestSize){bestSize=size;best=id;}
  }
  return mask.map((_,i)=>label[i]===best&&best?1:0);
}

// ---------- comparison in a height-normalised grid ----------
export function normalise(data,mask,width,height){
  let top=height,bottom=-1,sx=0,count=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(!mask[y*width+x])continue;
    top=Math.min(top,y);bottom=Math.max(bottom,y);sx+=x;count++;
  }
  if(count<50)return null;
  const scale=(bottom-top+1)/G,cx=sx/count;
  const m=new Uint8Array(G*G),rgb=new Uint8ClampedArray(G*G*3),index=new Int32Array(G*G).fill(-1);
  for(let y=0;y<G;y++)for(let x=0;x<G;x++){
    const px=Math.floor(cx+(x+.5-G/2)*scale),py=Math.floor(top+(y+.5)*scale);
    if(px<0||px>=width||py<0||py>=height)continue;
    const i=py*width+px,o=y*G+x;
    if(!mask[i])continue;
    m[o]=1;index[o]=i;
    rgb.set([data[i*4],data[i*4+1],data[i*4+2]],o*3);
  }
  return {m,rgb,index};
}
export function iou(a,b){
  let both=0,any=0;
  for(let i=0;i<a.m.length;i++){both+=a.m[i]&b.m[i];any+=a.m[i]|b.m[i];}
  return any?both/any:0;
}
// Mean colour difference of 8x8 cells covered by both figures, 0..1.
function colourGap(a,b){
  let total=0,cells=0;
  for(let y=0;y<G;y+=8)for(let x=0;x<G;x+=8){
    const sum=[0,0,0];let n=0;
    for(let j=0;j<8;j++)for(let i=0;i<8;i++){
      const o=(y+j)*G+x+i;
      if(!(a.m[o]&b.m[o]))continue;
      n++;for(let k=0;k<3;k++)sum[k]+=a.rgb[o*3+k]-b.rgb[o*3+k];
    }
    if(n<12)continue;
    total+=Math.hypot(...sum.map(v=>v/n))/441;cells++;
  }
  return cells?total/cells:1;
}

// Error reduction (0..1) over the cells where two renders differ.
export function localGain(ref,before,after){
  const error=(x,o)=>{
    if(x.m[o]!==ref.m[o])return .5;
    if(!x.m[o])return 0;
    return Math.hypot(x.rgb[o*3]-ref.rgb[o*3],x.rgb[o*3+1]-ref.rgb[o*3+1],x.rgb[o*3+2]-ref.rgb[o*3+2])/441;
  };
  let sum=0,cells=0;
  for(let o=0;o<G*G;o++){
    let changed=before.m[o]!==after.m[o];
    for(let k=0;k<3&&!changed;k++)changed=Math.abs(before.rgb[o*3+k]-after.rgb[o*3+k])>18;
    if(!changed)continue;
    sum+=error(before,o)-error(after,o);cells++;
  }
  // A handful of cells is render noise, not an item.
  return cells<25?0:sum/cells;
}

// ---------- engine side ----------
let buffer;
function shot(engine,cfg){
  engine.render({...cfg,shadow:0,zoom:.95,focus:'all'},W,H,'beauty');
  buffer||=make(W,H);
  const c=ctx2d(buffer);c.clearRect(0,0,W,H);c.drawImage(engine.canvas,0,0);
  const data=c.getImageData(0,0,W,H).data,mask=new Uint8Array(W*H);
  for(let i=0;i<mask.length;i++)mask[i]=data[i*4+3]>128?1:0;
  return {data,norm:normalise(data,mask,W,H)};
}
const measure=(engine,cfg,ref)=>{
  const s=shot(engine,cfg);
  if(!s.norm)return {score:-1,iou:0,gap:1};
  const overlap=iou(ref,s.norm),gap=colourGap(ref,s.norm);
  return {score:overlap-.35*gap,iou:overlap,gap};
};

// A silhouette cannot tell front from back, so the user states the view.
export const VIEWS={front:0,left:-90,right:90,back:180};
const wrap=a=>((a+540)%360)-180;
async function searchPose(engine,cfg,ref,view,say){
  let clips=engine.clips.filter(c=>!SKIP_CLIPS.test(c));
  if(!clips.length)clips=engine.clips;
  if(cfg.who!=='scavenger'){
    const armed=Boolean(cfg.equipment.weapon&&cfg.equipment.weapon!=='default');
    const fitting=clips.filter(c=>/blade/i.test(c)===armed);
    if(fitting.length)clips=fitting;
  }
  let best={score:-9};
  const attempt=next=>{
    const m=measure(engine,{...cfg,...next},ref);
    if(m.score>best.score)best={...m,clip:next.clip,phase:next.phase,yaw:next.yaw};
  };
  for(let i=0;i<clips.length;i++){
    say(`Поза: ${i+1} из ${clips.length}`);
    for(const phase of [0,.25,.5,.75])for(const turn of [-40,-20,0,20,40])attempt({clip:clips[i],phase,yaw:wrap(VIEWS[view]+turn)});
    await tick();
  }
  const base={...best};
  for(const dy of [-12,-6,6,12])for(const dp of [-.1,0,.1]){
    attempt({clip:base.clip,yaw:wrap(base.yaw+dy),phase:Math.min(1,Math.max(0,base.phase+dp))});
  }
  Object.assign(cfg,{clip:best.clip,phase:best.phase,yaw:best.yaw});
}
async function searchModules(engine,cfg,ref,slots,say){
  await engine.mount(cfg);
  let best=measure(engine,cfg,ref).score;
  const attempt=async change=>{
    const trial={...clone(cfg),...change};
    try{await engine.mount(trial);}catch{return;}
    const score=measure(engine,trial,ref).score;
    // A change must be visible enough to beat render noise.
    if(score>best+(change.equipment?.['weapon']&&!cfg.equipment.weapon ? .01 : .003)){best=score;Object.assign(cfg,change);}
  };
  if(cfg.who==='scavenger'){
    for(const part of BEAST_PARTS.filter(p=>engine.parts.includes(p)||cfg.hidden.includes(p))){
      say('Слои существа: '+part);
      const hidden=cfg.hidden.includes(part)?cfg.hidden.filter(p=>p!==part):[...cfg.hidden,part];
      await attempt({hidden});await tick();
    }
  }else{
    // Each item is judged only on the cells it changes, so small items (gloves) are
    // not drowned by the rest of the figure.
    for(const [slot,items] of Object.entries(slots)){
      say('Комплект: '+slot);
      let base=shot(engine,cfg).norm,choice=null,gain=slot==='weapon'?.035:.006;
      for(const item of items){
        if((cfg.equipment[slot]||'default')===item)continue;
        const trial={...clone(cfg),equipment:{...cfg.equipment,[slot]:item}};
        try{await engine.mount(trial);}catch{continue;}
        const next=shot(engine,trial).norm;
        if(!next||!base)continue;
        const value=localGain(ref,base,next);
        if(value>gain){gain=value;choice=item;}
      }
      if(choice)cfg.equipment={...cfg.equipment,[slot]:choice};
      await engine.mount(cfg);
      await tick();
    }
  }
  await engine.mount(cfg);
}
async function searchShape(engine,cfg,ref,say){
  let best=measure(engine,cfg,ref).iou;
  const keys=Object.keys(engine.controls);
  for(const step of [.5,.25]){
    for(let n=0;n<keys.length;n++){
      const k=keys[n];
      say(`Форма: ${n+1} из ${keys.length}`);
      for(const dir of [1,-1]){
        const old=cfg.shape[k]||0,next=Math.max(-1,Math.min(1,old+dir*step));
        if(next===old)continue;
        cfg.shape[k]=next;
        let value=-1;
        try{engine.reshape(cfg);value=measure(engine,cfg,ref).iou;}catch{/* rejected deformation */}
        if(value>best+.0015){best=value;break;}
        cfg.shape[k]=old;
      }
      await tick();
    }
  }
  engine.reshape(cfg);
}
async function matchColours(engine,cfg,ref,say){
  engine.paint(cfg);
  const base=shot(engine,cfg);
  if(!base.norm)return;
  const names=engine.materials.filter(m=>!SKIP_TINT.test(m));
  const changes={};
  for(let n=0;n<names.length;n++){
    const name=names[n];
    say(`Цвета: ${n+1} из ${names.length}`);
    // Pixels that change when this material turns black are the ones it owns.
    const probe=clone(cfg);
    probe.materials[name]={...probe.materials[name],tint:'#000000'};
    engine.paint(probe);
    const dark=shot(engine,probe).data,sumRef=[0,0,0],sumOwn=[0,0,0];
    let count=0;
    for(let o=0;o<G*G;o++){
      const i=base.norm.index[o];
      if(i<0||!ref.m[o])continue;
      let diff=0;
      for(let k=0;k<3;k++)diff+=Math.abs(base.data[i*4+k]-dark[i*4+k]);
      if(diff<14)continue;
      count++;
      for(let k=0;k<3;k++){sumRef[k]+=toLin(ref.rgb[o*3+k]);sumOwn[k]+=toLin(base.data[i*4+k]);}
    }
    if(count>=40){
      const current=cfg.materials[name]?.tint||'#ffffff';
      changes[name]='#'+[0,1,2].map(k=>{
        const ratio=Math.min(2.5,Math.max(.25,sumRef[k]/Math.max(sumOwn[k],1e-4)));
        const lin=toLin(parseInt(current.slice(1+k*2,3+k*2),16))*ratio**.7;
        return toSrgb(Math.min(1,Math.max(.02,lin))).toString(16).padStart(2,'0');
      }).join('');
    }
    engine.paint(cfg);
    await tick();
  }
  for(const [name,tint] of Object.entries(changes))cfg.materials[name]={...cfg.materials[name],tint};
  engine.paint(cfg);
}

export async function assemble(studio,ref,who,view,slots,say=()=>{}){
  const engine=studio.engine,cfg=studio.preset(who);
  cfg.shape={};cfg.title='По референсу';
  if(who!=='scavenger'){cfg.equipment={};cfg.clip='Stand';}
  await engine.mount(cfg);
  const before=measure(engine,cfg,ref);
  await searchPose(engine,cfg,ref,view,say);
  await searchModules(engine,cfg,ref,slots,say);
  await searchPose(engine,cfg,ref,view,say);
  await searchShape(engine,cfg,ref,say);
  await matchColours(engine,cfg,ref,say);
  const after=measure(engine,cfg,ref);
  cfg.zoom=1;
  return {cfg,before,after};
}

// ---------- interface ----------
function ui(){
  const nav=document.querySelector('header nav');
  const open=document.createElement('button');
  open.id='from-image';open.textContent='Из изображения';
  nav.prepend(open);
  // Construct the dialog on demand; keep the existing workshop canvas and tools intact.
  open.onclick=()=>{
    if(!window.studio||window.studio.busy)return;
    window.studio.pause();
    createDialog(open);
    document.querySelector('#ref-dialog').showModal();
  };
}
function createDialog(open){
  const style=document.createElement('style');
  style.textContent=`
  #ref-dialog{width:min(920px,94vw);max-height:92vh;background:#17191b;color:#e9e4dc;border:1px solid #3a3c3f;border-radius:8px;padding:18px}
  #ref-dialog::backdrop{background:#000b}
  #ref-dialog .cols{display:flex;gap:16px;flex-wrap:wrap}
  #ref-dialog canvas{max-width:100%;background:#0d0e0f;border:1px solid #333;touch-action:none;cursor:crosshair;width:auto;height:auto;position:static}
  #ref-dialog .bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0}
  #ref-dialog p{margin:6px 0;color:#aaa49b;font-size:13px}`;
  document.head.append(style);
  const d=document.createElement('dialog');
  d.id='ref-dialog';
  d.innerHTML=`
  <b>Образ из изображения</b>
  <p>1. Выберите файл или перетащите сюда. 2. Обведите ОДНУ фигуру целиком с небольшим отступом по бокам. 3. Проверьте вырез справа и нажмите «Собрать».</p>
  <div class="bar">
    <input type="file" id="ref-file" accept="image/png,image/jpeg,image/webp">
    <label>Основа <select id="ref-who"><option value="male">Выживший</option><option value="female">Выжившая</option><option value="scavenger">Падальщик</option></select></label>
    <label>Вид <select id="ref-view"><option value="front">спереди</option><option value="left">левым боком</option><option value="right">правым боком</option><option value="back">сзади</option></select></label>
    <label>Кисть на вырезе <select id="ref-brush"><option value="add">добавить</option><option value="erase">стереть</option></select></label>
    <label>Чувствительность фона <input type="range" id="ref-tol" min="8" max="90" value="30"></label>
  </div>
  <div class="cols"><canvas id="ref-source" width="480" height="300"></canvas><canvas id="ref-mask" width="200" height="300"></canvas><canvas id="ref-result" width="200" height="300"></canvas></div>
  <div class="bar"><button id="ref-go" class="hot" disabled>Собрать автоматически</button>
    <button id="ref-recipe" disabled>Скачать recipe.json</button>
    <button id="ref-close">Закрыть</button></div>
  <p id="ref-status" role="status">Зелёным справа показано то, что движок считает персонажем.</p>`;
  document.body.append(d);
  const el=id=>d.querySelector('#'+id);
  const source=el('ref-source'),maskView=el('ref-mask'),resultView=el('ref-result');
  let image=null,crop=null,cut=null,recipe=null,busy=false,drag=null;
  const say=s=>el('ref-status').textContent=s;

  function draw(){
    const c=ctx2d(source);c.clearRect(0,0,source.width,source.height);
    if(!image)return;
    c.drawImage(image,0,0,source.width,source.height);
    if(crop){c.strokeStyle='#efaa78';c.lineWidth=2;c.strokeRect(crop.x,crop.y,crop.w,crop.h);}
  }
  let pixels=null,mask=null,stroke=false;
  function show(){
    const view=new ImageData(pixels.data.slice(),pixels.width,pixels.height);
    for(let i=0;i<mask.length;i++){
      if(mask[i])view.data[i*4+1]=Math.min(255,view.data[i*4+1]+70);
      else for(let k=0;k<3;k++)view.data[i*4+k]*=.25;
    }
    ctx2d(maskView).putImageData(view,0,0);
  }
  function refresh(){
    cut=normalise(pixels.data,mask,pixels.width,pixels.height);
    el('ref-go').disabled=!cut;
    say(cut?'Зелёное — персонаж. Исправьте ошибки кистью на вырезе, затем нажмите «Собрать».':'Фигура не найдена.');
  }
  function cutOut(){
    cut=null;pixels=null;el('ref-go').disabled=true;
    if(!image||!crop||crop.w<20||crop.h<40)return;
    const k=image.width/source.width;
    const scale=Math.min(1,520/(crop.h*k),520/(crop.w*k));
    const w=Math.round(crop.w*k*scale),h=Math.round(crop.h*k*scale);
    const t=make(w,h);
    ctx2d(t).drawImage(image,crop.x*k,crop.y*k,crop.w*k,crop.h*k,0,0,w,h);
    pixels=ctx2d(t).getImageData(0,0,w,h);
    mask=segment(pixels.data,w,h,+el('ref-tol').value);
    maskView.width=w;maskView.height=h;maskView.style.height='300px';
    show();refresh();
  }
  function brush(e){
    const b=maskView.getBoundingClientRect(),w=pixels.width,h=pixels.height;
    const cx=(e.clientX-b.left)*w/b.width,cy=(e.clientY-b.top)*h/b.height;
    const r=Math.max(3,w*.035),value=el('ref-brush').value==='add'?1:0;
    for(let y=Math.max(0,Math.floor(cy-r));y<Math.min(h,cy+r);y++){
      for(let x=Math.max(0,Math.floor(cx-r));x<Math.min(w,cx+r);x++){
        if(Math.hypot(x-cx,y-cy)<=r)mask[y*w+x]=value;
      }
    }
    show();
  }
  maskView.onpointerdown=e=>{if(!pixels||busy)return;stroke=true;maskView.setPointerCapture(e.pointerId);brush(e);};
  maskView.onpointermove=e=>{if(stroke)brush(e);};
  maskView.onpointerup=()=>{if(stroke){stroke=false;refresh();}};
  async function load(file){
    if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type))return say('Нужен PNG, JPEG или WebP.');
    if(file.size>16777216)return say('Файл больше 16 МБ.');
    let next;
    try{next=await createImageBitmap(file);}catch{return say('Не удалось открыть изображение.');}
    image=next;recipe=null;el('ref-recipe').disabled=true;
    const fit=Math.min(480/image.width,460/image.height);
    source.width=Math.round(image.width*fit);source.height=Math.round(image.height*fit);
    crop={x:0,y:0,w:source.width,h:source.height};
    draw();cutOut();
  }
  const point=e=>{
    const b=source.getBoundingClientRect();
    return {x:Math.max(0,Math.min(source.width,(e.clientX-b.left)*source.width/b.width)),
            y:Math.max(0,Math.min(source.height,(e.clientY-b.top)*source.height/b.height))};
  };
  source.onpointerdown=e=>{if(!image||busy)return;drag=point(e);source.setPointerCapture(e.pointerId);};
  source.onpointermove=e=>{
    if(!drag)return;
    const p=point(e);
    crop={x:Math.min(p.x,drag.x),y:Math.min(p.y,drag.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)};
    draw();
  };
  source.onpointerup=()=>{if(drag){drag=null;cutOut();}};
  el('ref-file').onchange=e=>load(e.target.files[0]);
  d.ondragover=e=>e.preventDefault();
  d.ondrop=e=>{e.preventDefault();if(!busy)load(e.dataTransfer.files[0]);};
  el('ref-tol').oninput=()=>{if(!busy)cutOut();};
  open.onclick=()=>{if(window.studio&&!window.studio.busy){window.studio.pause();d.showModal();}};
  el('ref-close').onclick=()=>d.close();
  d.oncancel=e=>{if(busy)e.preventDefault();};
  el('ref-recipe').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(recipe,null,2)],{type:'application/json'}));
    a.download='recipe.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  };
  el('ref-go').onclick=async()=>{
    const studio=window.studio;
    if(busy||!cut||studio.busy)return;
    busy=true;
    const controls=['ref-go','ref-close','ref-file','ref-who','ref-view','ref-tol','ref-recipe'];
    controls.forEach(id=>el(id).disabled=true);
    const previous=clone(studio.cfg);
    try{
      say('Загружаю модели…');
      const catalog=await (await fetch('wardrobe.json')).json();
      const slots=Object.fromEntries(Object.entries(catalog.wardrobes.field).map(([k,v])=>[k,Object.keys(v)]));
      const result=await assemble(studio,cut,el('ref-who').value,el('ref-view').value,slots,say);
      await studio.mount(result.cfg);
      recipe=clone(studio.cfg);
      const s=shot(studio.engine,recipe);
      resultView.width=W;resultView.height=H;resultView.style.height='300px';
      ctx2d(resultView).putImageData(new ImageData(s.data,W,H),0,0);
      studio.render();
      d.dataset.report=JSON.stringify({before:result.before,after:result.after});
      const pc=v=>Math.round(v*100)+'%';
      say(`Готово. Совпадение силуэта: ${pc(result.before.iou)} → ${pc(result.after.iou)}. Это мера контура, а не сходства лица и деталей. Модель открыта в мастерской: доправьте её и сохраните.`);
    }catch(error){
      console.error(error);say('Ошибка: '+error.message);
      await studio.mount(previous);
    }finally{
      busy=false;
      controls.forEach(id=>el(id).disabled=false);
      el('ref-recipe').disabled=!recipe;
    }
  };
}
if(typeof document!=='undefined')ui();
