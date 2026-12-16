import {takeBakedDetail} from './detail-bake-handoff.js';
import {assembleCharacter,disposeCharacter,exportCharacterGLB,listSockets,readCharacterGLB} from './character-assembly.js';

export function mountCharacterAssembly({download,show,hide,play}){
 const $=id=>document.getElementById(id);
 const rig=$('neo-rig'),rows=$('neo-parts'),status=$('neo-assembly-status'),clips=$('neo-assembly-clips');
 let sockets=[],epoch=0,base=null,result=null,busy=false,index=0;
 const ask=fn=>async()=>{if(busy)return;busy=true;try{await fn();}catch(e){status.textContent=e.message;}finally{busy=false;}};
 function invalidate(){epoch++;hide();if(result)disposeCharacter(result.group);result=null;clips.replaceChildren();$('neo-assembly-save').disabled=true;$('neo-assembly-play').disabled=true;}
 function fill(select,prior){
  select.replaceChildren(...sockets.map(s=>new Option(s,s)));
  if(sockets.includes(prior))select.value=prior;
 }
 function row(id='part'+(++index),socket='',useRoot=false,file=null){
  const el=document.createElement('fieldset');el.className='neo-part-row';
  const name=document.createElement('input');name.type='text';name.value=id;name.setAttribute('aria-label','ID детали');
  const slot=document.createElement('select');slot.setAttribute('aria-label','Кость или слот детали');fill(slot,socket);
  const input=document.createElement('input');input.type='file';input.accept='.glb,model/gltf-binary';input.className='neo-visible-input';input.setAttribute('aria-label','Файл детали GLB');
  const root=document.createElement('input');root.type='checkbox';root.checked=useRoot;
  const label=document.createElement('label');label.append(root,' Начало детали вместо NEO_ATTACH');
  const note=document.createElement('small');note.textContent=file?.name||'';
  const remove=document.createElement('button');remove.type='button';remove.textContent='Убрать';
  const record={el,name,slot,root,file};
  input.onchange=()=>{record.file=input.files[0]??null;note.textContent=record.file?.name||'';invalidate();};
  name.onchange=slot.onchange=root.onchange=invalidate;
  remove.onclick=()=>{el.remove();invalidate();};
  el.append(name,slot,input,note,label,remove);el.neoPart=record;rows.append(el);
 }
 async function setRig(file){
  invalidate();const ticket=epoch;base=null;sockets=[];for(const el of rows.children)fill(el.neoPart.slot,'');
  if(!file)return;
  if(file.size>25*1024**2)throw Error('Основа: максимум 25 МиБ');
  const data=await file.arrayBuffer(),a=await readCharacterGLB(data);
  try{if(ticket!==epoch)return;
  base={file,data};sockets=listSockets(a);}finally{disposeCharacter(a.scene);}
  for(const el of rows.children)fill(el.neoPart.slot,'');
  if(!sockets.length)throw Error('В основе не найдено ни одной однозначной кости или точки крепления');
  status.textContent='Основа: '+file.name+' · точек крепления: '+sockets.length;
 }
 rig.onchange=ask(()=>setRig(rig.files[0]));
 $('neo-assembly-add').onclick=()=>{if(rows.children.length>=6){status.textContent='Не более 6 деталей.';return;}row();invalidate();};
 const specs=()=>[...rows.children].map(el=>{
  const p=el.neoPart;
  if(!p.file||!p.slot.value)throw Error('Укажите GLB и точку крепления для '+p.name.value);
  return {id:p.name.value,socket:p.slot.value,anchor:p.root.checked?'ROOT':'NEO_ATTACH',file:p.file};
 });
 async function build(){
  if(!base)throw Error('Сначала загрузите основу GLB.');
  const ticket=epoch,b=base,parts=specs();
  if(parts.some(p=>p.file.size>25*1024**2)||parts.reduce((s,p)=>s+p.file.size,b.file.size)>65*1024**2)throw Error('До 25 МиБ на файл, не более 65 МиБ на сборку.');
  status.textContent='Сборка…';
  const assembled=await assembleCharacter(b.data,await Promise.all(parts.map(async p=>({...p,data:await p.file.arrayBuffer()}))));
  if(ticket!==epoch){disposeCharacter(assembled.group);return null;}
  return assembled;
 }
 $('neo-assembly-build').onclick=ask(async()=>{
  const next=await build();if(!next)return;
  hide();if(result)disposeCharacter(result.group);result=next;
  clips.replaceChildren(new Option('Все клипы','*'),...result.animations.map(c=>new Option(c.name,c.name)));
  $('neo-assembly-save').disabled=false;$('neo-assembly-play').disabled=!result.animations.length;
  show(result);
  status.textContent='Готово: деталей '+result.report.length+' · клипов '+result.animations.length;
 });
 $('neo-assembly-play').onclick=()=>{if(result){show(result);play(clips.value);}};
 $('neo-assembly-back').onclick=()=>{invalidate();status.textContent='Параметры сборки сохранены в редакторе текущего сеанса.';};
 $('neo-assembly-save').onclick=ask(async()=>{
  if(!result)return;const fresh=await build();if(!fresh)return;
  try{const glb=await exportCharacterGLB(fresh);
   download(new Blob([glb],{type:'model/gltf-binary'}),'neo-character.glb');
   status.textContent='GLB: '+(glb.byteLength/1024**2).toFixed(2)+' МиБ.';
  }finally{disposeCharacter(fresh.group);}
 });
 $('neo-assembly-recipe').onclick=ask(async()=>{
  if(!base)throw Error('Сначала загрузите основу GLB.');
  const recipe={schema:'neo.character-assembly/1',rig:base.file.name,parts:specs().map(p=>({id:p.id,socket:p.socket,anchor:p.anchor,file:p.file.name}))};
  const known=new Map([[base.file.name,base.file]]);
  for(const p of specs()){if(known.has(p.file.name)&&known.get(p.file.name)!==p.file)throw Error('У файлов совпадают имена: '+p.file.name);known.set(p.file.name,p.file);}
  download(new Blob([JSON.stringify(recipe,null,2)],{type:'application/json'}),'neo-character.recipe.json');
 });
 $('neo-assembly-restore').onchange=ask(async()=>{
  const files=[...$('neo-assembly-restore').files],names=new Map();
  try{
   for(const f of files){if(names.has(f.name))throw Error('Повтор имени '+f.name);names.set(f.name,f);}
   const j=files.find(f=>f.name.endsWith('.json'));if(!j||j.size>32768)throw Error('Выберите рецепт JSON и все его GLB вместе.');
   const x=JSON.parse(await j.text());
   if(x.schema!=='neo.character-assembly/1'||!Array.isArray(x.parts)||x.parts.length>6||!names.has(x.rig))throw Error('Неверный рецепт или нет файла основы');
   if(x.parts.some(p=>!p||typeof p.id!=='string'||typeof p.socket!=='string'||!['ROOT','NEO_ATTACH'].includes(p.anchor)||!names.has(p.file)))throw Error('Не хватает файлов деталей или неверны слоты');
   await setRig(names.get(x.rig));
   if(!base||x.parts.some(p=>!sockets.includes(p.socket)))throw Error('Точки крепления не совпадают с рецептом');
   rows.replaceChildren();
   for(const p of x.parts)row(p.id,p.socket,p.anchor==='ROOT',names.get(p.file));
   index=x.parts.length;rig.value='';status.textContent='Рецепт загружен. Нажмите «Собрать».';
  }finally{$('neo-assembly-restore').value='';}
 });
 row();
 const url=globalThis.location?new URL(location.href):null,token=url?.searchParams.get('baked')??null;
 if(token!==null){
  const panel=$('character-assembly');if(panel)panel.open=true;
  const importDetail=ask(async()=>{
   try{
    const file=await takeBakedDetail(token);
    if(!file)throw Error('Передача уже использована или устарела. Вернитесь к запеканию или откройте сохранённый GLB.');
    const first=rows.children[0]?.neoPart;
    if(rows.children.length===1&&first&&!first.file){rows.replaceChildren();index=0;}
    row(undefined,'',false,file);invalidate();
    status.textContent='Деталь из запекания загружена. Выберите основу GLB и точку крепления.';
   }finally{
    url.searchParams.delete('baked');history.replaceState(history.state,'',url);
   }
  });
  // Lock the file inputs while the pending item is loaded, so a quick selection is not dropped.
  rig.disabled=true;$('neo-assembly-restore').disabled=true;$('neo-assembly-add').disabled=true;
  importDetail().finally(()=>{rig.disabled=false;$('neo-assembly-restore').disabled=false;$('neo-assembly-add').disabled=false;});
 }
}
