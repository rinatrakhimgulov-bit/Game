const $=id=>document.getElementById(id);
const {prepare,catalog,wardrobe,opponent}=Astra.lab;
const host=$('stage');let stage,request,ready=false,playing=false,standing=true,last=0,frame=0,report=null,liveIdle=false,idleTime=0;
const controls=()=>({actor:$('actor').value,direction:$('direction').value,result:$('result').value,contact:+$('contact').value});
function sample(t,options=controls(),clock=9200){
 if(!ready)return null;
 const event=options.standing?null:{actor:options.actor,kind:'attack',direction:options.direction,hit:options.result==='hit',blocked:options.result==='block',hp:{hero:100,enemy:100}};
 request.motion={enabled:$('me1-enabled').checked,amount:+$('me1-amount').value,support:$('me2-enabled').checked,supportAmount:+$('me2-amount').value};
 stage.paint(clock,event,t,options.contact);
 return stage.motionStats();
}
function draw(){
 if(!ready)return;
 const t=+$('phase').value,q=sample(t,{...controls(),standing},standing?(liveIdle?idleTime:+$('me1-clock').value)*1000:9200);
 $('telemetry').textContent=(standing?'Стойка':'Фаза '+t.toFixed(3))+' · '+JSON.stringify(q);
}
function stop(){liveIdle=false;playing=false;last=0;$('play').textContent='Воспроизвести';}
function tick(t){frame=requestAnimationFrame(tick);if((!playing&&!liveIdle)||!ready||document.hidden){last=0;return;}
 if(liveIdle){if(!last)last=t;idleTime+=Math.min(.1,(t-last)/1000);last=t;$('me1-clock').value=idleTime%3.8;draw();return;}
 if(!last)last=t;const p=Math.min(1,+$('phase').value+Math.min(.1,(t-last)/1000)/1.2);last=t;$('phase').value=p;draw();if(p>=1)stop();}
async function mount(){
 stop();ready=false;$('status').textContent='Подготовка моделей…';
 request={host,view:'battle',motionAudit:true,motionLab:true,location:catalog.arenas.clinic,set:wardrobe({sex:$('sex').value,equipment:{armor:'tacticalArmor',weapon:'arcBlade',legs:'survivor_legs',hands:'survivor_hands',feet:'survivor_feet'}}),foe:opponent('sentinel'),environmentFloor:.82,environmentSpan:1,atmosphere:{preset:'clinic',quality:'high'},environment:{enabled:false}};
 await stage.mount(request);ready=!!request.ready;standing=true;draw();$('status').textContent='Диагностическая арена готова';
}
function audit(){
 stop();const o=controls(),rows=[];
 for(let i=0;i<=120;i++){const t=i/120;rows.push({phase:t,...sample(t,o)});}
 const contact={phase:o.contact,...sample(o.contact,o)};
 report={version:1,sex:$('sex').value,options:o,samples:rows,contact,scope:'Rendered runtime joint coordinates; not physical collision'};
 $('save').disabled=false;draw();return report;
}
$('play').onclick=()=>{if(!ready)return;if(playing){stop();return;}standing=false;$('phase').value=0;playing=true;last=0;$('play').textContent='Стоп';};
$('me1-live').onclick=()=>{stop();standing=true;idleTime=+$('me1-clock').value;liveIdle=true;last=0;};
for(const id of ['me1-enabled','me1-amount','me1-clock'])$(id).oninput=()=>{stop();standing=true;draw();};
for(const id of ['me2-enabled','me2-amount'])$(id).oninput=()=>{stop();draw();};
$('idle').onclick=()=>{stop();standing=true;draw();};
$('hit').onclick=()=>{stop();standing=false;$('phase').value=$('contact').value;draw();};
for(const id of ['actor','direction','result','phase','contact'])$(id).oninput=()=>{stop();standing=false;draw();};
$('sex').onchange=()=>mount().catch(e=>{$('status').textContent=e.message;});
$('audit').onclick=()=>{if(ready)audit();};
$('save').onclick=()=>{if(!report)return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='astra-motion-runtime-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);};
window.motionLab={get ready(){return ready;},get stage(){return stage;},sample,audit,stop(){stop();cancelAnimationFrame(frame);}};
host.style.backgroundImage='url("'+catalog.arenas.clinic.map+'")';
try{stage=await prepare(()=>request,(_,canvas)=>host.prepend(canvas),()=>{ready=false;$('status').textContent='Потерян контекст WebGL';});await mount();frame=requestAnimationFrame(tick);}
catch(e){$('status').textContent=e.message;console.error(e);}
