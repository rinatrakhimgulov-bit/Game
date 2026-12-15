const $=id=>document.getElementById(id);
const {prepare,catalog,wardrobe,opponent}=window.Astra.lab;
const host=$('stage'),status=$('status');
let stage,request,blob=null,paused=false,busy=false,frame=0,last=0,clock=0;
const settings=()=>({enabled:$('enabled').checked,fog:+$('fog').value,rays:+$('rays').value,glow:+$('glow').value,motion:$('motion').checked,reflection:+$('reflection').value,roughness:+$('roughness').value,reflectionQuality:$('quality').value==='mobile'?'mobile':'high'});
function background(){host.style.backgroundImage='url("'+(blob||catalog.arenas[$('background').value].map)+'")';host.style.backgroundPosition='50% '+$('crop').value+'%';}
function paintAt(t){
  if(!stage||!request?.ready||busy)return;
  request.environmentFloor=+$('floor').value;
  stage.setEnvironment(settings());
  stage.paint(t);
}
function tick(t){if(!last)last=t;if(!paused)clock+=Math.min(100,t-last);last=t;paintAt(clock);frame=requestAnimationFrame(tick);}
async function mount(){
  if(busy)return;busy=true;status.textContent='Подготовка сцены…';
  try{
    const quality=$('quality').value;
    request={host,view:'battle',location:catalog.arenas[$('background').value],
      foe:opponent('sentinel'),set:wardrobe({sex:'male',equipment:{armor:'tacticalArmor',weapon:'arcBlade',legs:'survivor_legs',hands:'survivor_hands',feet:'survivor_feet'}}),
      environment:settings(),environmentFloor:+$('floor').value,
      atmosphere:quality==='off'?null:{preset:'clinic',quality}};
    await stage.mount(request);status.textContent='3D-сцена готова · Environment A3';
  }catch(e){status.textContent='Ошибка: '+e.message;console.error(e);}
  finally{busy=false;paintAt(clock);}
}
function release(){if(blob){URL.revokeObjectURL(blob);blob=null;}}
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>16*1024*1024){status.textContent='PNG/JPEG/WebP до 16 МиБ';return;}
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();
    if(img.naturalWidth*img.naturalHeight>16000000)throw Error('Слишком большое изображение');
    release();blob=url;background();status.textContent='Локальный фон: '+file.name;
  }catch(e){URL.revokeObjectURL(url);status.textContent=e.message;}
};
$('background').onchange=()=>{release();$('file').value='';background();mount();};
$('crop').oninput=background;
$('aspect').onchange=()=>{host.classList.toggle('portrait',$('aspect').value==='portrait');$('floor').value=$('aspect').value==='portrait'?'.66':'.79';paintAt(clock);};
$('quality').onchange=mount;
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Продолжить':'Пауза';};
$('reset').onclick=()=>{$('enabled').checked=true;$('motion').checked=true;$('fog').value=.65;$('rays').value=.45;$('glow').value=.35;$('reflection').value=.60;$('roughness').value=.65;$('crop').value=60;$('floor').value=$('aspect').value==='portrait'?'.66':'.79';$('quality').value='high';background();mount();};
$('save').onclick=()=>{const data={version:1,location:$('background').value,localBackground:!!blob,aspect:$('aspect').value,floor:+$('floor').value,crop:+$('crop').value,quality:$('quality').value,...settings()};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='astra-environment-a3.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
window.environmentLab={get ready(){return !!request?.ready&&!busy;},get stage(){return stage;},paintAt,stop(){cancelAnimationFrame(frame);},settings};
background();
try{stage=await prepare(()=>request,(_,canvas)=>host.prepend(canvas),()=>{status.textContent='WebGL недоступен';});await mount();frame=requestAnimationFrame(tick);}
catch(e){status.textContent='Ошибка: '+e.message;console.error(e);}
