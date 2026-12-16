import {benchmark} from './frame-budget.js';
const $=id=>document.getElementById(id);
const {prepare,catalog,wardrobe,opponent}=Astra.lab;
const host=$('stage'),status=$('status');
let stage,request,ready=false,moving=false,frame=0,last=0;
const options=()=>({enabled:$('enabled').checked,wet:+$('wetness').value,dirt:+$('dirt').value,strength:+$('strength').value});
const microOptions=()=>({enabled:$('micro-enabled').checked,strength:+$('micro-strength').value,grime:+$('micro-grime').value});
const filmOptions=(t=9200)=>({enabled:$('film-enabled').checked,amount:+$('film-amount').value,runoff:+$('film-runoff').value,time:t/1000});
function paint(t=9200){
 if(!ready)return;
 stage.setMaterialOptions(options());stage.setMicroDetail(microOptions());
 stage.setWaterFilm(filmOptions(t));stage.paint(t);
}
function report(){
 if(!ready)return;
 const film=stage.waterFilmStats();$('film-info').textContent=(film.enabled?'M3 включён':'M3 выключен')+' · '+film.count+' материалов';
 const m2=stage.microDetailStats();$('micro-info').textContent=(m2.enabled?'M2 включён':'M2 выключен')+' · '+m2.count+' материалов';
 const materials=stage.materialStats(),counts={};
 for(const m of materials)counts[m.group]=(counts[m.group]||0)+1;
 $('summary').textContent=materials.length+' материалов · '+Object.entries(counts).map(([k,v])=>k+': '+v).join(' · ');
 $('materials').replaceChildren(...materials.map(m=>{
  const p=document.createElement('p');p.textContent=m.name+' · '+m.group+' · шерох. '+m.roughness.toFixed(2)+' / '+m.original.roughness.toFixed(2);return p;
 }));
}
function change(){paint();report();}
function preset(enabled,wet,dirt){
 $('enabled').checked=enabled;$('wetness').value=wet;$('dirt').value=dirt;$('strength').value=1;change();
}
$('original').onclick=()=>preset(false,0,0);
$('dry').onclick=()=>preset(true,0,0);
$('wet').onclick=()=>preset(true,1,0);
$('dirty').onclick=()=>preset(true,1,.8);
for(const id of ['enabled','wetness','dirt','strength'])$(id).oninput=change;
function microPreset(enabled,strength,grime){
 $('micro-enabled').checked=enabled;$('micro-strength').value=strength;$('micro-grime').value=grime;change();
}
$('micro-only').onclick=()=>microPreset(true,1,0);
$('grime-only').onclick=()=>microPreset(true,0,1);
$('micro-combined').onclick=()=>microPreset(true,.8,.6);
$('micro-off').onclick=()=>microPreset(false,0,0);
for(const id of ['micro-enabled','micro-strength','micro-grime'])$(id).oninput=change;
function filmPreset(enabled,amount,runoff){
 $('film-enabled').checked=enabled;$('film-amount').value=amount;$('film-runoff').value=runoff;change();
}
$('film-on').onclick=()=>filmPreset(true,.8,.7);
$('film-off').onclick=()=>filmPreset(false,0,0);
for(const id of ['film-enabled','film-amount','film-runoff'])$(id).oninput=change;
function tick(t){frame=requestAnimationFrame(tick);if(ready&&moving&&t-last>=16){last=t;paint(t);}}
$('pause').onclick=()=>{moving=!moving;$('pause').textContent=moving?'Стоп':'Движение';if(!moving)paint();};
async function mount(){
 ready=false;status.textContent='Подготовка моделей…';
 request={host,view:'battle',materialLab:true,microDetailLab:true,location:catalog.arenas.clinic,
  set:wardrobe({sex:'male',equipment:{armor:'tacticalArmor',weapon:'arcBlade',legs:'survivor_legs',hands:'survivor_hands',feet:'survivor_feet'}}),
  foe:opponent('sentinel'),environmentFloor:.79,environmentSpan:1,
  atmosphere:$('light').value==='clinic'?{preset:'clinic',quality:'high'}:null};
 await stage.mount(request);ready=!!request.ready;change();status.textContent='3D-сцена готова · Material M3';
}
$('light').onchange=()=>mount().catch(e=>{status.textContent=e.message;});
$('benchmark').onclick=()=>{if(!ready)return;moving=false;$('pause').textContent='Движение';try{
 const r=benchmark(stage,paint);$('benchmark-info').textContent='12 кадров: CPU '+r.submissionMedianMs.toFixed(1)+' мс · завершение '+r.completionMedianMs.toFixed(1)+' мс · P95 '+r.completionP95Ms.toFixed(1)+' мс';paint();
 }catch(e){$('benchmark-info').textContent=e.message;}};
$('save').onclick=()=>{if(!ready)return;const u=URL.createObjectURL(new Blob([JSON.stringify({version:'M3',film:filmOptions(),micro:microOptions(),options:options(),materials:stage.materialStats(),render:stage.renderStats()},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='astra-material-m3.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);};
window.materialLab={get ready(){return ready;},get stage(){return stage;},paint,preset,options,microPreset,microOptions,filmPreset,filmOptions,benchmark:()=>benchmark(stage,paint),stop(){moving=false;cancelAnimationFrame(frame);}};
host.style.backgroundImage='url("'+catalog.arenas.clinic.map+'")';
try{stage=await prepare(()=>request,(_,canvas)=>host.prepend(canvas),()=>{ready=false;status.textContent='Потерян контекст WebGL';});await mount();frame=requestAnimationFrame(tick);}
catch(e){status.textContent=e.message;console.error(e);}
