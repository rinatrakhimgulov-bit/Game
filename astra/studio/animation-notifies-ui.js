import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {readCharacterGLB,disposeCharacter} from './character-assembly.js';
import {notifyKinds,notifySchema,normalizeNotifies,crossingNotifies,normalizeNotifySheet} from './animation-notifies.mjs';

const $=id=>document.getElementById('notify-'+id);
const status=s=>$('status').textContent=s;
const scene=new T.Scene();scene.background=new T.Color('#141e28');
const camera=new T.PerspectiveCamera(36,1,.003,100), view=$('view');
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));view.append(renderer.domElement);
const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;
scene.add(new T.HemisphereLight(0xe4f0ff,0x535f70,2));
const key=new T.DirectionalLight(0xffffff,2.4);key.position.set(3,4,5);scene.add(key);
new ResizeObserver(()=>{
 const w=Math.max(view.clientWidth,1),h=Math.max(view.clientHeight,1);
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);
}).observe(view);

let asset=null,animation=null,mixer=null,action=null,hash='',events=new Map(),seq=0;
let position=0,absolute=0,active=false,fromStart=true,stamp=null,selected=null,loadEpoch=0;
const describe=e=>notifyKinds[e.kind]+' · '+e.label;
const timeLabel=t=>t.toLocaleString('ru-RU',{minimumFractionDigits:3,maximumFractionDigits:3})+' с';
const marks=()=>animation?events.get(animation.name)||[]:[];
$('kind').replaceChildren(...Object.entries(notifyKinds).map(([v,label])=>new Option(label,v)));
const stop=()=>{active=false;stamp=null;$('play').textContent='Воспроизвести';};
function pose(t){
 if(!animation)return;
 position=Math.max(0,Math.min(t,animation.duration));action.time=position;mixer.update(0);
 $('seek').value=position;$('clock').value=timeLabel(position)+' / '+timeLabel(animation.duration);
}
function seek(t,fromStartOnPlay=false){
 stop();absolute=t;fromStart=fromStartOnPlay;
 $('log').replaceChildren();pose(t);
}
function draw(){
 const list=$('list'),ruler=$('ruler');list.replaceChildren();ruler.replaceChildren();
 for(const event of marks()){
  const pin=document.createElement('i');pin.style.left=(100*event.time/animation.duration)+'%';ruler.append(pin);
  const li=document.createElement('li'),jump=document.createElement('button'),remove=document.createElement('button');
  li.append(timeLabel(event.time)+' · '+describe(event));
  jump.type=remove.type='button';jump.textContent='Выбрать';remove.textContent='Удалить';
  jump.setAttribute('aria-label','Выбрать '+event.label);remove.setAttribute('aria-label','Удалить '+event.label);
  jump.onclick=()=>{
   seek(event.time);selected=event.id;$('label').value=event.label;$('kind').value=event.kind;$('update').disabled=false;
  };
  remove.onclick=()=>{events.set(animation.name,marks().filter(e=>e.id!==event.id));if(selected===event.id){selected=null;$('update').disabled=true;}draw();};
  li.append(jump,remove);list.append(li);
 }
}
function select(){
 if(!asset)return;
 stop();mixer.stopAllAction();
 animation=asset.animations[Number($('clip').value)];
 action=mixer.clipAction(animation).reset().play();action.paused=true;action.setLoop(T.LoopOnce,1);
 $('seek').max=animation.duration;selected=null;$('update').disabled=true;seek(0,true);draw();
}
function release(){
 if(!asset)return;
 stop();mixer.stopAllAction();mixer.uncacheRoot(asset.scene);
 scene.remove(asset.scene);disposeCharacter(asset.scene);
 asset=null;animation=null;action=null;mixer=null;
}
function frame(now){
 if(active&&animation){
  const dt=stamp===null?0:Math.min(Math.max(0,(now-stamp)/1000),.1)*Number($('speed').value);
  stamp=now;const loop=$('loop').checked;
  const end=loop?absolute+dt:Math.min(absolute+dt,animation.duration);
  for(const event of crossingNotifies(marks(),animation.duration,fromStart?-1:absolute,end,loop)){
   const li=document.createElement('li');li.textContent=timeLabel(event.time)+' · '+describe(event);li.dataset.eventId=event.id;
   $('log').append(li);if($('log').children.length>24)$('log').firstElementChild.remove();
  }
  fromStart=false;absolute=end;pose(loop?end%animation.duration:end);
  if(!loop&&absolute>=animation.duration)stop();
 }
 orbit.update();renderer.render(scene,camera);
}
renderer.setAnimationLoop(frame);
$('file').onchange=async()=>{
 const file=$('file').files[0];if(!file)return;
 if(file.size>25*1024**2){status('GLB должен быть не больше 25 МиБ.');return;}
 const epoch=++loadEpoch;let next=null;
 try{
  status('Читаю GLB…');
  const bytes=await file.arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  next=await readCharacterGLB(bytes);
  if(epoch!==loadEpoch)return;
  const clips=next.animations;
  if(!clips.length||clips.length>64||clips.some(c=>!c.name||c.duration<.01||!Number.isFinite(c.duration))||new Set(clips.map(c=>c.name)).size!==clips.length)throw Error('Нужны 1–64 клипа с уникальными именами и длительностью от 0,01 с.');
  release();hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');events=new Map();
  asset=next;next=null;scene.add(asset.scene);mixer=new T.AnimationMixer(asset.scene);
  $('clip').replaceChildren(...clips.map((c,index)=>new Option(c.name,index)));
  for(const id of ['clip','controls','transport'])$(id).disabled=false;
  select();
  const bounds=new T.Box3().setFromObject(asset.scene), center=bounds.isEmpty()?new T.Vector3():bounds.getCenter(new T.Vector3()),d=Math.max(.01,bounds.getSize(new T.Vector3()).length());
  camera.near=d/1000;camera.far=d*30;camera.updateProjectionMatrix();
  orbit.target.copy(center);camera.position.copy(center).addScaledVector(new T.Vector3(.6,.65,1.8),d);orbit.update();
  status(file.name+' · клипов: '+clips.length);
 }catch(e){if(epoch===loadEpoch)status(e.message);}
 finally{if(next)disposeCharacter(next.scene);}
};
$('clip').onchange=select;
$('seek').oninput=()=>seek(+$('seek').value);
$('start').onclick=()=>seek(0,true);
$('loop').onchange=()=>{absolute=position;};
$('play').onclick=()=>{
 if(!animation)return;
 if(active){stop();return;}
 if(position>=animation.duration)seek(0,true);
 active=true;stamp=null;$('play').textContent='Пауза';
};
function changeMark(update){
 if(!animation||update&&!selected)return;
 try{
  const time=position,kind=$('kind').value,label=$('label').value.trim()||notifyKinds[kind];
  let id=selected;
  if(!update){do{id='e'+(++seq);}while(marks().some(e=>e.id===id));}
  const next=normalizeNotifies([...marks().filter(e=>!update||e.id!==selected),{id,time,kind,label}],animation.duration);
  events.set(animation.name,next);draw();
  status(update?'Метка обновлена.':'Метка добавлена.');
 }catch(e){status(e.message);}
}
$('add').onclick=()=>changeMark(false);$('update').onclick=()=>changeMark(true);
$('save').onclick=()=>{
 if(!asset)return;
 const clips=asset.animations.filter(c=>events.get(c.name)?.length).map(c=>({name:c.name,duration:c.duration,events:events.get(c.name)}));
 const json=JSON.stringify(normalizeNotifySheet({schema:notifySchema,assetHash:hash,clips},asset.animations,hash),null,2);
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
 a.href=url;a.download='neo-animation-notifies.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
$('json').onchange=async()=>{
 const file=$('json').files[0],ticket=loadEpoch;
 try{
  if(!asset||!file)return;
  if(file.size>1024*1024)throw Error('JSON до 1 МиБ.');
  const json=JSON.parse(await file.text());
  if(ticket!==loadEpoch)return;
  const valid=normalizeNotifySheet(json,asset.animations,hash);
  stop();events=new Map(valid.clips.map(c=>[c.name,c.events]));selected=null;$('update').disabled=true;draw();
  status('Разметка загружена · клипов: '+valid.clips.length);
 }catch(e){status(e.message);}
 finally{$('json').value='';}
};
