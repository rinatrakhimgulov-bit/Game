(() => {
'use strict';
const E=Stage.E,$=id=>document.getElementById(id);
const contact=.37,heroX=-.72,foeX=.68,foeZ=.55;
const ease=p=>{p=Math.max(0,Math.min(1,p));return p*p*(3-2*p);};
const keys=(p,frames)=>{for(let i=1;i<frames.length;i++)if(p<=frames[i][0]){
 const [x,a]=frames[i-1],[y,b]=frames[i];return a+(b-a)*ease((p-x)/(y-x));
}return frames.at(-1)[1];};
const names={parry:'Точный блок!',block:'Блок',enemyHit:'Падальщик попал',heroHit:'Попадание',interrupt:'Замах сорван',counter:'Контрудар'};
let scene,cam,renderer,hero,foe,s,t=0,lastWall=0,stopUntil=0,marked=null,paused=false,ready=false,events=[];
const maxHero=100,maxFoe=130;
function reset(){
 if(!ready)return;
 s=Fight.newFight();t=0;lastWall=performance.now();stopUntil=0;marked=null;paused=false;events=[];$('log').textContent='';$('pause').textContent='Пауза';
}
function press(kind){
 if(!ready||paused||!s)return;
 Fight.input(s,kind,t);ui();
}
function ui(){
 if(!s)return;
 const e=s.enemyAttack, time=e&&!e.resolved?e.at-t:0;
 $('herohp').textContent=s.heroHP+' / '+maxHero;$('enemyhp').textContent=s.foeHP+' / '+maxFoe;
 $('herobar').value=s.heroHP;$('enemybar').value=s.foeHP;
 let message='Выбери момент для атаки';
 let mode='neutral';
 if(s.winner){message=s.winner==='hero'?'Победа':'Поражение';mode=s.winner;}
 else if(paused){message='Пауза';mode='neutral';}
 else if(time>0){
   if(time<=180){message='БЛОК СЕЙЧАС';mode='block';}
   else{message=e.type==='heavy'?'Сильный замах · не сбивается':'Быстрый замах · можно сбить';mode=e.type;}
 }else if(s.counterUntil>t){message='ОКНО КОНТРУДАРА';mode='counter';}
 else if(s.last&&t-s.last.t<500){message=names[s.last.kind]+(s.last.damage?'  −'+s.last.damage:'');mode=s.last.kind;}
 else if(t<s.guardUntil)message='В защите';
 else if(s.heroAttack)message=s.heroAttack.type==='heavy'?'Тяжёлый удар':'Атака';
 $('arena').dataset.cue=mode;if($('turn').textContent!==message)$('turn').textContent=message;
 $('threat').value=time>0?Math.max(0,1-time/e.startup):s.counterUntil>t?(s.counterUntil-t)/825:0;
 for(const b of document.querySelectorAll('[data-move]')){
  const g=b.dataset.move==='guard';
  b.disabled=Boolean(paused||s.winner||s.heroAttack||t<s.lockUntil||(g?(t<s.guardUntil||t<s.guardAt+580):t<s.guardUntil));
 }
}
const phase=(a,impact,duration)=>{
 if(!a)return 0;
 return t<a.at?impact*Math.max(0,(t-a.start)/(a.at-a.start)):impact+(1-impact)*Math.min(1,Math.max(0,(t-a.at)/(duration??(a.end-a.at))));
};
function descriptor(a,side){
 return a?{kind:'attack',actor:side,target:side==='hero'?'enemy':'hero',direction:a.type==='quick'?'up':'center',hit:!a.result||!['parry','block'].includes(a.result.kind),combo:a.type==='counter',hp:{hero:s.heroHP,enemy:s.foeHP}}:null;
}
function render(wall){
 const host=$('arena'),w=host.clientWidth,h=host.clientHeight;
 if(host.dataset.w!==String(w)||host.dataset.h!==String(h)){
  host.dataset.w=w;host.dataset.h=h;renderer.setSize(w,h,false);
  const height=Math.max(2.15,3.54*h/w);
  Object.assign(cam,{left:-1.77,right:1.77,top:height*.78,bottom:-height*.22});
  cam.updateProjectionMatrix();
 }
 const a=s.heroAttack,b=s.enemyAttack, eventH=descriptor(a,'hero'),eventE=descriptor(b,'enemy'),p=phase(a,contact),q=phase(b,contact,b?.recovery);
 const age=s.last?t-s.last.t:Infinity;
 const impulse=Math.max(0,1-age/140)*(s.last?.kind==='parry'?.020:.043);
 const side=s.last?.actor==='enemy'?-1:1;
 cam.position.set(side*impulse,.93+impulse*.24,9);
 cam.lookAt(side*impulse*.32,0,.12);
 const recentHero=s.last?.actor==='hero'&&age<335, recentFoe=s.last?.actor==='enemy'&&age<335;
 const recoil=age<335?Math.sin(Math.PI*Math.min(1,Math.max(0,age/335)))*.10:0;
 let dx=a?Stage.step(p,contact,eventH.combo).x:0;
 const foeReach=b?.type==='heavy'?.56:.48;
 let ex=b?foeReach*Stage.approach(q,contact):0;
 if(dx+ex>.80){const k=.80/(dx+ex);dx*=k;ex*=k;}
 const hx=heroX+dx-(recentFoe&&s.last.kind==='enemyHit'?recoil:0);
 const fx=foeX-ex+(recentHero?recoil:0);
 const synthetic=(entry,hit=true)=>({kind:'attack',actor:entry.actor,target:entry.actor==='hero'?'enemy':'hero',direction:entry.type==='quick'?'up':'center',hit,hp:entry.hp});
 const bodyH=eventH??(recentFoe?synthetic(s.last,s.last.kind==='enemyHit'):null);
 const parried=b?.result?.kind==='parry';
 const parryBlend=parried?ease(age/180):0;
 const bodyE=parryBlend>.98?null:eventE??(recentHero?synthetic(s.last):null);
 const react=contact+(1-contact)*Math.min(1,Math.max(0,age/335));
 const outcome=s.winner&&age>325?{winner:s.winner}:undefined;
 hero.pose(t/1000,true,bodyH,eventH?p:bodyH?react:0,contact,outcome,hx);
 if(t<s.guardUntil)hero.cover(ease((t-s.guardAt)/72)*ease((s.guardUntil-t)/65));
 else if(recentFoe&&(s.last.kind==='parry'||s.last.kind==='block'))hero.cover(1-ease(age/170));
 foe.pose(t/1000,true,bodyE,eventE?Math.min(1,q+parryBlend*.25):bodyE?react:0,contact,outcome,fx);
 if(s.last&&s.last.damage>0&&age<170)
  E.strikeLine(host,cam,hero,foe,synthetic(s.last),contact+(age/170)*.49,contact,t,false);
 else E.strikeLine(host,cam,hero,foe,null,0,contact,t,false);
 renderer.render(scene,cam);
}
function frame(wall){
 requestAnimationFrame(frame);
 const delta=Math.min(34,Math.max(0,wall-lastWall));lastWall=wall;
 if(!paused&&wall>=stopUntil){
   Fight.advance(s,t+delta); t=s.time;
   if(s.last&&s.last!==marked){
     marked=s.last;
     // Keep the contact frame exact even if the display skipped over the hit timestamp.
     stopUntil=wall+(s.last.kind==='parry'?75:s.last.kind==='block'?30:58);
     events.unshift(names[s.last.kind]+(s.last.damage?' · −'+s.last.damage:''));
     $('log').textContent=events.slice(0,4).join('  ·  ');
   }
 }
 render(wall);ui();
}
async function unpack(name){
 const raw=atob($('bin-'+name).textContent.trim());
 return await new Response(new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
async function boot(){
 scene=new E.Scene();cam=new E.Camera(-1.77,1.77,1.7,-.5,.1,25);
 renderer=new E.Renderer({alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(1.8,window.devicePixelRatio||1));renderer.domElement.className='viewport';$('arena').prepend(renderer.domElement);
 scene.add(new E.Hemisphere(0xdce9ff,0x806f58,2.1));
 for(const [x,y,z,base,intensity] of [[-3,4,4,0xffd0a6,2.55],[3,3,-3,0x84b9ff,2.5]]){
  const light=new E.Light(base,intensity);light.position.set(x,y,z);scene.add(light);
 }
 const mesh=new E.Mesh(new E.Plane(80,80),new E.Material({color:0x273139}));mesh.rotation.x=-Math.PI/2;mesh.position.y=-.018;scene.add(mesh);
 const [heroData,foeData,blade]=await Promise.all(['hero','foe','blade'].map(unpack));
 const assets=new Map([['hero',heroData],['foe',foeData],['blade',blade]]);
 const loader={loadAsync(url){const buffer=assets.get(url);if(!buffer)throw Error('Missing asset '+url);return new E.Loader().parseAsync(buffer,'');}};
 const [h,f]=await Promise.all([E.loadActor(loader,{model:'hero',rig:'r8human'}),E.loadActor(loader,{model:'foe',rig:'r8monster'})]);
 hero=(await h.prepare({prop:'blade'}))();foe=(await f.prepare({}))();
 foe.root.position.z=foeZ;scene.add(hero.root,foe.root);
 ready=true;reset();
 document.body.dataset.ready='true';$('loading').hidden=true;
 for(const btn of document.querySelectorAll('[data-move]'))btn.onclick=()=>press(btn.dataset.move);
 $('reset').onclick=reset;$('pause').onclick=()=>{if(!s.winner){paused=!paused;$('pause').textContent=paused?'Продолжить':'Пауза';ui();}};
 document.addEventListener('keydown',e=>{const k={j:'quick',k:'heavy',l:'guard',о:'quick',л:'heavy',д:'guard'}[e.key.toLowerCase()];if(k&&!e.repeat)press(k);});
 window.__arenaState=()=>({t,hero:s.heroHP,foe:s.foeHP,h:s.heroAttack?.type,e:s.enemyAttack?.type,at:s.enemyAttack?.at,last:s.last?.kind,winner:s.winner,paused});
 render(lastWall);ui();requestAnimationFrame(frame);
}
boot().catch(e=>{document.body.dataset.ready='error';$('loading').textContent='Не удалось запустить 3D: '+e.message;console.error(e);});
})();
