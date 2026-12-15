import * as T from 'three';
import {createCharacter,preset,subjects,slots,wardrobeLabels,lighting,looks,outfits,
  geometryInfo,maps,paintDefaults,skinMaterials} from './character.js';
import {stamp} from './sculpt.js';
import {readReference,fitReference} from './reference.js';
import {bakeAO,clearAO} from './occlusion.js';
import {makeGLB,checkGLB} from './export.js';
import {sheet} from './sheet.js';
import {labels,ranges,validate,focusOptions} from './project.js';

const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'),panel=$('panel');
const engine=createCharacter(canvas);
const who=new URLSearchParams(location.search).get('who');
let cfg=preset(Object.hasOwn(subjects,who)?who:'male');
let playing=false,busy=false,tab='form',mode='beauty',mat='',revision=0,playId;
const brush={enabled:false,radius:69,amount:8,mirror:true};
let reference=null,fitResult=null,referenceYaw=0;
const status=(s,error=false)=>{$('message').textContent=s;$('message').classList.toggle('error',error);};
const progress=s=>$('task').textContent=s;
function syncCamera(){
  for(const name of ['yaw','zoom']){
    const control=panel.querySelector('[data-control='+name+']');
    if(control){
      control.value=cfg[name];
      control.nextElementSibling.textContent=(+control.value).toFixed(name==='zoom'?2:0);
    }
  }
}
const render=()=>{
  if(!engine.model||busy)return;
  const {clientWidth:w,clientHeight:h}=canvas;
  if(!w||!h)return;
  const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt((cfg.quality==='high'?2048000:870000)/(w*h)));
  engine.render(cfg,Math.round(w*ratio),Math.round(h*ratio),mode);
  $('phase').value=cfg.phase;$('angle').textContent=Math.round(cfg.yaw)+'°';
  $('time').textContent=Math.round(cfg.phase*100)+'%';
};
function pause(){
  cancelAnimationFrame(playId);playing=false;$('play').textContent='▶';
}
async function run(title,fn){
  if(busy)return;
  busy=true;pause();progress(title);$('busy').hidden=false;
  try{
    await new Promise(resolve=>requestAnimationFrame(resolve));
    await fn();
  }catch(e){status(e.message,true);console.error(e);}
  finally{busy=false;$('busy').hidden=true;render();}
}
function node(parent,tag,text='',cls=''){
  const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n;
}
function choices(el,obj,value,callback){
  el.replaceChildren();
  for(const [k,v] of Object.entries(obj))node(el,'option',v).value=k;
  el.value=value;el.onchange=()=>callback(el.value);
}
function buttons(el,obj,value,callback){
  el.replaceChildren();
  for(const [k,v] of Object.entries(obj)){
    const b=node(el,'button',v,k===value?'active':'');
    b.onclick=()=>callback(k);
  }
}
function group(obj,value,callback){
  buttons(node(panel,'div','','switch'),obj,value,callback);
}
function row(name){
  const el=node(panel,'label','','row');node(el,'span',name);return el;
}
function section(name){node(panel,'h2',name);}
function range(obj,k,change=render,title=labels[k],bounds=ranges[k]){
  const el=row(title),input=node(el,'input'),out=node(el,'output');
  const [min,max,step=.01]=bounds;
  Object.assign(input,{type:'range',min,max,step,value:obj[k]||0});
  input.dataset.control=k;
  const update=()=>out.textContent=(+input.value).toFixed(step===1?0:2);
  input.oninput=()=>{
    const old=obj[k]??0;obj[k]=+input.value;
    try{change();}
    catch(e){obj[k]=old;input.value=old;status(e.message,true);}
    update();
  };
  update();
}
function color(obj,k,change=render){
  const el=node(row(labels[k]),'input');el.type='color';el.value=obj[k];
  el.oninput=()=>{obj[k]=el.value;change();};
}
function toggle(label,value,callback){
  const box=node(row(label),'input');box.type='checkbox';box.checked=value;
  box.onchange=()=>callback(box.checked);
}
function pick(accept,callback){
  const input=$('file');
  input.value='';input.accept=accept;
  input.onchange=()=>{if(input.files.length)callback(input.files[0]);};
  input.click();
}
function download(blob,extension){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='astra-'+cfg.who+'-'+extension;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function png(c){return new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(Error('PNG недоступен'))));}
function invalidate(){
  if(cfg.ao){clearAO(engine.meshes);cfg.ao=0;}
}
function sculpt(){
  const result=engine.reshape(cfg);
  invalidate();revision++;render();
  status('Смещение до '+result.maxMm.toFixed(1)+' мм  ·  локальных правок '+cfg.stamps.length);
}
async function ambient(strength=.76){
  const r=await bakeAO(engine.meshes,strength,t=>progress('Затенение поверхности  ·  '+Math.round(100*t)+'%'));
  cfg.ao=strength;status('Затенение запечено  ·  '+r.rays.toLocaleString('ru')+' лучей');
}
async function mount(next,restore=false){
  const prev=cfg;
  if(next.who!==cfg.who||restore){engine.clearMaps();mat='';mode='beauty';}
  try{
    await engine.mount(next);cfg=next;
    if(restore&&cfg.ao)await ambient(cfg.ao);
    else cfg.ao=0;
  }catch(e){
    if(engine.model){await engine.mount(prev);cfg=prev;cfg.ao=0;update();}
    throw e;
  }
  brush.enabled=false;revision++;update();
  status('Вращение перетаскиванием  ·  масштаб колесом');
}
function replace(delta){
  const copy={...cfg,...delta};
  return run('Подготовка модели…',()=>mount(copy));
}
const views={beauty:'PBR',clay:'Гипс',wire:'Сетка',rig:'Кости'};
function update(){
  $('label').textContent=cfg.title;
  $('type').textContent=cfg.who==='scavenger'?'02    /    Бестиарий':'01    /    Человек';
  const info=geometryInfo(engine.meshes);
  $('counts').textContent=info.triangles.toLocaleString('ru')+' △\n'+info.bones+' кост.  /  '+engine.clips.length+' аним.';
  choices($('who'),subjects,cfg.who,k=>run('Подготовка анатомии…',()=>mount(preset(k),true)));
  choices($('clip'),Object.fromEntries(engine.clips.map(n=>[n,n])),cfg.clip,k=>{cfg.clip=k;cfg.phase=.35;render();});
  buttons($('styles'),views,mode,k=>{mode=k;update();});
  buttons($('camera'),focusOptions,cfg.focus,k=>{cfg.focus=k;cfg.zoom=1;update();});
  buttons($('tabs'),{form:'Форма',outfit:'Модули',pbr:'Материал',light:'Свет',reference:'Образ'},tab,k=>{
    tab=k;brush.enabled=false;panel.scrollTop=0;update();
  });
  const scroll=panel.scrollTop;
  panel.replaceChildren();
  if(tab==='form'){
    section('Анатомия');
    group({base:'Исходная',variant:'Вариант 01',anatomy:'S6.1 · Рельеф'},'',k=>{
      const detail=cfg.who==='scavenger'
        ?{temple:.25,zygoma:.45,jawAngle:.35,neckSinew:.35,deltoid:.4,triceps:.3,forearmRidge:.45,quadriceps:.2}
        :{temple:-.2,noseBridge:.3,noseTip:.25,cheekHollow:.35,muzzle:.12,jawAngle:.3,
          trapezius:.25,deltoid:.4,triceps:.3,oblique:.25,quadriceps:.3};
      const oldShape=cfg.shape,oldStamps=cfg.stamps;
      cfg.shape=k==='base'?{}:k==='anatomy'?{...looks[cfg.who],...detail}:{...looks[cfg.who]};
      cfg.stamps=[];
      try{sculpt();update();}
      catch(e){cfg.shape=oldShape;cfg.stamps=oldStamps;status(e.message,true);}
    });
    for(const [k,title] of Object.entries(engine.controls))range(cfg.shape,k,sculpt,title,[-1,1]);
    section('Локальная скульптура');
    toggle('Кисть по поверхности',brush.enabled,y=>{brush.enabled=y;pause();update();});
    if(brush.enabled){
      range(brush,'radius',()=>{},'Радиус, мм',[12,250,1]);
      range(brush,'amount',()=>{},'Сдвиг, мм',[-26,26,1]);
      toggle('Симметрия по X',brush.mirror,y=>brush.mirror=y);
      group({undo:'Отменить штрих',clean:'Очистить'},'',k=>{
        if(k==='undo')cfg.stamps.pop();else cfg.stamps=[];
        sculpt();
      });
      node(panel,'p','Щелчок по сетке меняет объём. Отрицательный сдвиг создаёт углубление. Для вращения выключите кисть.');
    }
  }else if(tab==='outfit'){
    if(cfg.who==='scavenger'){
      section('Слои существа');
      group({all:'Все',skin:'Только тело',undress:'Без одежды'},'',k=>replace({
        hidden:engine.parts.filter(n=>n!=='Organic'&&(k==='skin'||(k==='undress'&&/^(Scavenger|Cowl)/.test(n))))
      }));
      for(const name of engine.parts.filter(n=>n!=='Organic').reverse()){
        toggle(labels[name]||name,!cfg.hidden.includes(name),y=>replace({
          hidden:y?cfg.hidden.filter(n=>n!==name):[...cfg.hidden,name]
        }));
      }
    }else{
      section('Комплект');
      group({base:'База',field:'Полевой',patrol:'Дозор'},'',k=>replace({
        equipment:{...outfits[k]},clip:k==='base'?'Stand':'StandBlade'
      }));
      for(const [k,items] of Object.entries(slots)){
        choices(node(row(wardrobeLabels[k]),'select'),Object.fromEntries(items.map(n=>[n,labels[n]||n])),
          cfg.equipment[k]||'default',id=>replace({equipment:{...cfg.equipment,[k]:id}}));
      }
      node(panel,'p','Крой и покрытие тела рассчитываются существующей системой Astra. Процедурный плащ в GLB сохраняет форму текущего кадра.');
    }
  }else if(tab==='pbr'){
    section('Поверхность');
    if(!engine.materials.includes(mat))mat=cfg.who==='scavenger'?'spatial_scavenger':cfg.who==='male'?'outlaw':'female';
    const select=node(panel,'select');select.style.width='100%';
    choices(select,Object.fromEntries(engine.materials.map(n=>[n,labels[n]||n])),mat,v=>{mat=v;update();});
    const options={...paintDefaults,...cfg.materials[mat]};
    const paint=()=>{cfg.materials[mat]=options;engine.paint(cfg);render();};
    color(options,'tint',paint);
    for(const k of ['normal','roughness','metalness'])range(options,k,paint);
    if(skinMaterials.includes(mat))range(options,'skinScatter',paint);
    section('Карты PBR');
    const material=engine.meshes.find(m=>m.material.name===mat).material;
    if(material.map){
      choices(node(row('Микрорельеф'),'select'),{off:'Исходный',textile:'Ткань',leather:'Кожа'},options.finish,
        v=>{options.finish=v;paint();update();});
    }
    for(const slot of maps){
      const texture=material[slot],wrap=row(labels[slot]);
      const upload=node(wrap,'button',texture?texture.image.width+' px  ↑':'Добавить');
      upload.onclick=e=>{
        e.preventDefault();
        pick('image/png,image/jpeg,image/webp',file=>run('Проверка текстуры…',async()=>{
          if(file.size>16777216)throw Error('Размер файла превышает 16 МБ');
          const url=URL.createObjectURL(file);
          try{
            const tex=await new T.TextureLoader().loadAsync(url);
            if(Math.max(tex.image.width,tex.image.height)>2048){tex.dispose();throw Error('Максимальный размер 2048 px');}
            engine.applyMap(mat,slot,tex);paint();update();
            status('Карта применена. GLB включает карты, JSON хранит только настройки.');
          }finally{URL.revokeObjectURL(url);}
        }));
      };
      if(engine.textures.has(mat+'/'+slot))node(wrap,'button','×').onclick=e=>{
        e.preventDefault();engine.applyMap(mat,slot,null);paint();update();
      };
    }
    node(panel,'p','UV текущей сетки. Нормали OpenGL (+Y), шероховатость в G, металл в B, AO в R.');
    section('Контактное затенение');
    group({bake:'Запечь AO',off:'Снять'},cfg.ao?'bake':'off',k=>{
      if(k==='off'){invalidate();update();}
      else run('Расчёт затенения…',async()=>{await ambient();update();});
    });
    node(panel,'p','16 лучей на вершину в исходной позе. Изменение формы или комплекта сбрасывает запекание.');
  }else if(tab==='reference'){
    section('Image-to-Character · I1');
    node(panel,'p','Фигура целиком, в спокойной стойке, без обрезки; прозрачный PNG или однотонный фон. Файл остаётся на устройстве.');
    node(panel,'button','Загрузить изображение','reference-upload').onclick=()=>pick('image/png,image/jpeg,image/webp',file=>run('Выделение силуэта…',async()=>{
      const next=await readReference(file);reference=next;fitResult=null;update();
      status('Силуэт выделен. Выберите ракурс и запустите подбор.');
    }));
    if(reference){
      const img=node(panel,'img','','reference-preview');img.src=reference.preview;img.alt='Загруженный референс';
      node(panel,'p',reference.name);
      const angles={front:'Спереди',quarter:'¾',side:'Сбоку'};
      group(angles,referenceYaw===0?'front':referenceYaw===35?'quarter':'side',k=>{
        referenceYaw={front:0,quarter:35,side:90}[k];fitResult=null;update();
      });
      node(panel,'p','Подбор заменяет текущую конфигурацию. Перед запуском сохраните проект и GLB, если редактировали модель.');
      node(panel,'button','Собрать по силуэту','reference-fit').onclick=()=>run('Сравнение реальных 3D-моделей…',async()=>{
        const previous=structuredClone(cfg),oldMode=mode;
        const candidates=[];
        for(const who of Object.keys(subjects)){
          for(const outfit of who==='scavenger'?['field']:['base','field','patrol']){
            const c=preset(who);
            Object.assign(c,{yaw:referenceYaw,zoom:1,focus:'all',quality:'mobile',shadow:0,ao:0,phase:.28});
            if(who!=='scavenger'){c.equipment={...outfits[outfit]};c.clip=outfit==='base'?'Stand':'StandBlade';}
            candidates.push(c);
          }
        }
        try{
          const result=await fitReference(engine,reference.target,candidates,n=>progress('Сравнение силуэтов · '+n));
          const next=validate({...result.cfg,title:'Персонаж по референсу',shadow:.46});
          await mount(next,true);
          fitResult={score:result.score,baseline:result.baseline,attempts:result.attempts};
          mode='beauty';update();
          status('Подбор завершён. Оценка силуэта не является оценкой сходства лица.');
        }catch(e){
          await engine.mount(previous);cfg=previous;mode=oldMode;
          if(previous.ao)await ambient(previous.ao);
          update();throw e;
        }
      });
      if(fitResult){
        node(panel,'p','Перекрытие силуэтов (IoU): '+(fitResult.score*100).toFixed(1)+'% · до подгонки '+(fitResult.baseline*100).toFixed(1)+'% · сравнений '+fitResult.attempts);
        node(panel,'button','Сохранить рецепт','reference-save').onclick=()=>
          download(new Blob([JSON.stringify(cfg,null,2)],{type:'application/json'}),'recipe.json');
      }
    }
    node(panel,'p','I1 подбирает существующую основу и комплект по силуэту, затем пробует четыре параметра формы. Не распознаёт лицо, одежду или оружие семантически, не создаёт новую геометрию.');
  }else{
    section('Свет на модели');
    group({graphite:'Графит',ember:'Уголь',bone:'Кость'},'',k=>{Object.assign(cfg,lighting[k]);update();});
    color(cfg,'key');for(const k of ['angle','elevation','power'])range(cfg,k);
    color(cfg,'rim');for(const k of ['edge','env','exposure','shadow'])range(cfg,k);
    group({mobile:'Mobile',high:'High'},cfg.quality,k=>{cfg.quality=k;update();});
    node(panel,'p','High включает тени от сетки. Mobile сохраняет мягкую тень у ног.');
    section('Камера');range(cfg,'yaw');range(cfg,'zoom');
  }
  section('Название для листа');
  const title=node(panel,'input');title.type='text';title.maxLength=64;title.value=cfg.title;
  title.oninput=()=>{$('label').textContent=cfg.title=title.value;};
  panel.scrollTop=scroll;canvas.classList.toggle('brush',brush.enabled);render();
}
let start=null;
canvas.onpointerdown=e=>{
  if(busy)return;
  if(brush.enabled){
    try{
      if(cfg.stamps.length>=48)throw Error('Лимит 48 штрихов');
      const box=canvas.getBoundingClientRect();
      const p=new T.Vector2((e.clientX-box.left)*2/box.width-1,1-(e.clientY-box.top)*2/box.height);
      const group=stamp(engine.meshes,engine.camera,p,brush.radius,brush.amount,brush.mirror);
      cfg.stamps.push(group);
      try{sculpt();}catch(err){cfg.stamps.pop();throw err;}
    }catch(err){status(err.message,true);}
    return;
  }
  canvas.setPointerCapture(e.pointerId);start={x:e.clientX,yaw:cfg.yaw};
};
canvas.onpointermove=e=>{
  if(!start||busy)return;
  cfg.yaw=((start.yaw+(e.clientX-start.x)*.59+180)%360+360)%360-180;syncCamera();render();
};
canvas.onlostpointercapture=()=>{start=null;};
canvas.onwheel=e=>{e.preventDefault();cfg.zoom=T.MathUtils.clamp(cfg.zoom*Math.exp(-e.deltaY*.001),.6,2.4);syncCamera();render();};
$('phase').oninput=e=>{pause();cfg.phase=+e.target.value;render();};
$('play').onclick=()=>{
  if(playing){pause();return;}
  playing=true;$('play').textContent='Ⅱ';
  const duration=1000*(engine.animations.find(c=>c.name===cfg.clip).duration||1.8);
  const t0=performance.now()-duration*cfg.phase;
  const serial=++revision;
  function tick(t){
    if(!playing||serial!==revision){if(serial!==revision&&playing)pause();return;}
    cfg.phase=Math.max(0,(t-t0)/duration)%1;render();playId=requestAnimationFrame(tick);
  }
  playId=requestAnimationFrame(tick);
};
$('reset').onclick=()=>run('Сброс…',()=>mount(preset(cfg.who),true));
$('save').onclick=()=>{
  download(new Blob([JSON.stringify(cfg,null,2)],{type:'application/json'}),'project.json');
  status('JSON хранит форму и параметры. Собственные изображения сохраните отдельно или экспортируйте GLB.');
};
$('open').onclick=()=>pick('.json',file=>run('Чтение проекта…',async()=>{
  if(file.size>200000)throw Error('Слишком большой JSON');
  await mount(validate(JSON.parse(await file.text())),true);
}));
$('frame').onclick=()=>run('Рендер кадра…',async()=>{
  const src=engine.render(cfg,1536,1920,mode);
  download(await png(src),'view.png');
});
$('sheet').onclick=()=>run('Построение листа 2400 × 1500…',async()=>{
  download(await png(sheet(engine,cfg)),'sheet.png');
});
$('export').onclick=()=>run('Экспорт модели…',async()=>{
  const data=await makeGLB(engine,cfg);
  progress('Повторное открытие и проверка анимаций…');
  const report=await checkGLB(data,engine);
  window.studio.lastExport=report;
  download(new Blob([data],{type:'model/gltf-binary'}),'model.glb');
  status('GLB проверен  ·  '+(data.byteLength/1048576).toFixed(1)+' МБ  ·  '+report.clips+' аним.');
});
new ResizeObserver(render).observe(canvas);
window.studio={engine,preset,get cfg(){return cfg;},get busy(){return busy;},get referenceFit(){return fitResult;},mount,render,pause};
run('Подготовка модели…',()=>mount(cfg));
