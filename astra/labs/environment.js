import {createBackdropDepth,coverUV} from './depth-backdrop.js';
import {analyzeScene,normalizeRecipe,depthPixels} from './environment-ingest.js';
import {validateRegions,ellipseFromDrag,viewportRegions,suggestWater} from './environment-surfaces.js';
import {validateLayers,rasterizeLayers} from './environment-layers.js';
import {decodeSafeImage} from './safe-image.js';
import {analyzeImage,analyzeLight} from './light-analysis.js';
import {createFrameBudget,benchmark} from './frame-budget.js';
import {reviewPreset} from './review-preset.js';
import {createDeviceReview} from './device-review.js';
import {readBackground,saveBackground,clearBackground} from './background-cache.js';
import {createSceneMaterials} from './scene-materials.js';
import {createMaterialDevicePair} from './material-device-pair.js';
import {createCinematicGrade} from './cinematic-grade.js';
import {createCinematicBloom} from './cinematic-bloom.js';
import {createExposure} from './cinematic-exposure.js';
import {motionSettings,replayAt,createFrameProfile} from './render-core.js';
const $=id=>document.getElementById(id);
const {prepare,catalog,wardrobe,opponent}=window.Astra.lab;
const host=$('stage'),status=$('status');
const depthStatus=$('depth-status');
let depthError=null,backdrop={load:async()=>{},loadDepth:async()=>{throw Error('Глубина недоступна');},clearDepth(){},paint(){},ready:false,custom:false,canvas:null};
function initDepth(){
  try{backdrop=createBackdropDepth(host);}
  catch(e){depthError=e;depthStatus.textContent='Глубина недоступна · обычный фон';console.warn('Astra depth init',e);}
}
const deviceReview=createDeviceReview();let deviceLastUpdate=0;
const budget=createFrameBudget();let previousPaint=null,lastStats=0,stopped=false;
let backgroundURL=null,lightProfile=null,lightSerial=0;
let stage,request,blob=null,paused=false,busy=false,frame=0,last=0,clock=0;
const layerLab=document.body.dataset.lab==='environment-ingest-i3';
const surfaceLab=layerLab||document.body.dataset.lab==='environment-ingest-i2';
const ingestLab=surfaceLab||document.body.dataset.lab==='environment-ingest-i1';
const renderCoreLab=document.body.dataset.lab==='render-core-r1';
const labKind=ingestLab||renderCoreLab?'cinematic-c5':document.body.dataset.lab;
const c5Lab=labKind==='cinematic-c5';
const rcProfile=renderCoreLab?createFrameProfile():null;
const rcMotion=()=>renderCoreLab?motionSettings({enabled:$('rc-breath').checked,amount:+$('rc-breath-amount').value,support:$('rc-support').checked,supportAmount:+$('rc-support-amount').value,mode:$('rc-mode').value,direction:$('rc-direction').value,result:$('rc-result').value}):null;
function showRC(){if(!rcProfile)return;const q=rcProfile.stats();$('rc-profile').textContent=q.samples+' кадров · '+Object.entries(q.parts).map(([k,v])=>({depth:'Фон',setup:'Настройка',scene:'3D',grade:'Цвет',total:'Всего'}[k]||k)+' '+v.medianMs.toFixed(2)+' / '+v.p95Ms.toFixed(2)+' мс').join(' · ')+' (медиана / P95 CPU)';}
let ingestSource=null,ingestRecipe=null,ingestImage=null,ingestSerial=0;
let wetDraft=[],wetCandidates=[],wetApplied=[],wetDrag=null;
let layerDraft=[],layerPoints=[],layerSelected=-1;
function makeLayerMap(w,h,ground,layers=layerDraft){return rasterizeLayers(w,h,layers,depthPixels(w,h,ground));}
function showLayerMap(){if(!layerLab||!ingestRecipe)return;const c=$('layer-map-preview'),s=256/Math.max(ingestRecipe.source.width,ingestRecipe.source.height);c.width=Math.max(2,Math.round(ingestRecipe.source.width*s));c.height=Math.max(2,Math.round(ingestRecipe.source.height*s));const g=c.getContext('2d'),im=g.createImageData(c.width,c.height);im.data.set(makeLayerMap(c.width,c.height,+$('ingest-ground').value).depth);g.putImageData(im,0,0);}
function layerUI(){if(!layerLab)return;const sel=$('layer-list');sel.replaceChildren(new Option('Выберите слой',''));layerDraft.forEach((l,i)=>sel.add(new Option((i+1)+' · '+l.kind+' · '+l.depth.toFixed(2),String(i))));sel.value=layerSelected<0?'':String(layerSelected);$('layer-info').textContent=layerDraft.length+' / 24 слоёв · '+layerPoints.length+' точек';for(const id of ['layer-update','layer-up','layer-down','layer-remove'])$(id).disabled=layerSelected<0;$('layer-add').disabled=!ingestRecipe||layerPoints.length<3||layerDraft.length>=24;$('layer-map').disabled=!ingestRecipe;}
function changeLayers(){if(ingestRecipe)ingestRecipe={...ingestRecipe,confirmed:false};layerUI();drawIngest();showLayerMap();}
function clearLayers(){layerDraft=[];layerPoints=[];layerSelected=-1;if(layerLab){layerUI();const c=$('layer-map-preview');c.getContext('2d').clearRect(0,0,c.width,c.height);}}
function wetChanged(){if(ingestRecipe)ingestRecipe={...ingestRecipe,confirmed:false};drawIngest();}
function wetViewport(){if(!surfaceLab||!ingestRecipe||ingestSource!==backgroundURL||!$('puddle-mask').checked)return [];const src=ingestRecipe.source;return viewportRegions(wetApplied,coverUV(host.clientWidth||1,host.clientHeight||1,src.width,src.height,+$('crop').value/100));}
function invalidateIngest(){if(!ingestLab)return;ingestSerial++;ingestSource=ingestRecipe=ingestImage=null;wetDraft=[];wetCandidates=[];wetApplied=[];wetDrag=null;clearLayers();if(surfaceLab){$('puddle-mask').checked=false;$('wet-info').textContent='Нет зон';}$('ingest-apply').disabled=$('ingest-save').disabled=true;$('ingest-info').textContent='Анализ нового изображения…';const c=$('ingest-preview');c.getContext('2d').clearRect(0,0,c.width,c.height);}
function drawIngest(){
 if(!ingestImage||!ingestRecipe)return;
 const c=$('ingest-preview'),g=c.getContext('2d'),w=c.width,h=c.height;
 g.drawImage(ingestImage,0,0,w,h);
 g.lineWidth=2;for(const [id,color] of [['ingest-ground','#51d4ee'],['ingest-floor','#8deb95']]){g.strokeStyle=color;g.beginPath();g.moveTo(0,h*+$(id).value);g.lineTo(w,h*+$(id).value);g.stroke();}
 g.fillStyle='#ffdc70';for(const p of ingestRecipe.highlights){g.beginPath();g.arc(p.x*w,p.y*h,4,0,Math.PI*2);g.fill();}
 if(layerLab){const path=points=>{g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x*w,y*h):g.moveTo(x*w,y*h));};layerDraft.forEach((l,i)=>{path(l.points);g.closePath();g.fillStyle='rgba(170,130,255,.15)';g.fill();g.strokeStyle=i===layerSelected?'#fff':'#c3a9ff';g.stroke();});if(layerPoints.length){path(layerPoints);g.strokeStyle='#ffbc55';g.stroke();g.fillStyle='#ffbc55';for(const [x,y] of layerPoints){g.beginPath();g.arc(x*w,y*h,3,0,Math.PI*2);g.fill();}}}
 if(surfaceLab){const ellipse=(r,solid)=>{g.beginPath();g.ellipse(r[0]*w,r[1]*h,r[2]*w,r[3]*h,0,0,Math.PI*2);g.strokeStyle=solid?'#55e4d5':'#e9bd67';g.setLineDash(solid?[]:[4,3]);if(solid){g.fillStyle='rgba(55,200,215,.18)';g.fill();}g.stroke();};for(const p of wetCandidates)ellipse(p.region,false);for(const r of wetDraft)ellipse(r,true);g.setLineDash([]);$('wet-info').textContent='Выбрано '+wetDraft.length+' / 12 · подсказок '+wetCandidates.length+' · применено '+wetApplied.length;}
}
function readIngest(){return {...ingestRecipe,groundStart:+$('ingest-ground').value,fighterFloor:+$('ingest-floor').value,depthStrength:+$('ingest-depth').value,...(surfaceLab?{wetRegions:wetDraft.map(r=>r.slice())}:{}),...(layerLab?{layers:validateLayers(layerDraft)}:{}),confirmed:false};}
async function analyzeIngest(url=backgroundURL){
 if(!ingestLab||!url)return;
 const serial=++ingestSerial;
 try{
  const img=await decodeSafeImage(url);if(serial!==ingestSerial||url!==backgroundURL)return;
  if(img.naturalWidth<16||img.naturalHeight<16||img.naturalWidth/img.naturalHeight<.3||img.naturalWidth/img.naturalHeight>3.5)throw Error('Для сцены нужны обычные пропорции изображения');
  const scale=Math.min(1,192/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
  c.width=Math.max(16,Math.round(img.naturalWidth*scale));c.height=Math.max(16,Math.round(img.naturalHeight*scale));
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,c.width,c.height);
  const data=g.getImageData(0,0,c.width,c.height).data,rec=analyzeScene(data,c.width,c.height,img.naturalWidth,img.naturalHeight);
  if(surfaceLab){wetCandidates=suggestWater(data,c.width,c.height,rec.groundStart);wetDraft=[];wetApplied=[];$('puddle-mask').checked=false;rec.wetRegions=[];}
  ingestImage=img;ingestSource=url;ingestRecipe=rec;if(layerLab){clearLayers();rec.layers=[];}
  $('ingest-ground').value=rec.groundStart;$('ingest-floor').value=rec.fighterFloor;$('ingest-depth').value=rec.depthStrength;
  const p=$('ingest-preview'),ps=480/Math.max(img.naturalWidth,img.naturalHeight);p.width=Math.round(img.naturalWidth*ps);p.height=Math.round(img.naturalHeight*ps);drawIngest();if(layerLab){layerUI();showLayerMap();}
  $('ingest-info').textContent=rec.source.width+' × '+rec.source.height+' · оценка выраженности границы '+Math.round(rec.confidence*100)+'% · нужна проверка';
  $('ingest-apply').disabled=$('ingest-save').disabled=false;
 }catch(e){if(serial===ingestSerial)$('ingest-info').textContent='Анализ: '+e.message;}
}
async function applyIngest(){
 if(!ingestRecipe||ingestSource!==backgroundURL||!backdrop.ready||busy)throw Error('Дождитесь загрузки изображения и глубины');
 const rec=readIngest(),normalized=normalizeRecipe(rec,ingestRecipe.source),url=backgroundURL,serial=ingestSerial;
 const wet=surfaceLab?validateRegions(rec.wetRegions,normalized.groundStart):[];
 // The recipe is in image coordinates; convert to the actual covered viewport.
 const uv=coverUV(host.clientWidth,host.clientHeight,rec.source.width,rec.source.height,+$('crop').value/100);
 const floor=(normalized.fighterFloor-uv[3])/uv[1];
 if(floor<.42||floor>.90)throw Error('Линия ног вне допустимой зоны кадра; измените кадрирование');
 const d=document.createElement('canvas'),ds=256/Math.max(rec.source.width,rec.source.height);d.width=Math.max(2,Math.round(rec.source.width*ds));d.height=Math.max(2,Math.round(rec.source.height*ds));
 const g=d.getContext('2d'),pixels=g.createImageData(d.width,d.height);pixels.data.set(layerLab?makeLayerMap(d.width,d.height,normalized.groundStart,rec.layers).depth:depthPixels(d.width,d.height,normalized.groundStart));g.putImageData(pixels,0,0);
 const png=await new Promise(resolve=>d.toBlob(resolve,'image/png'));if(!png)throw Error('Карта глубины не создана');
 const local=URL.createObjectURL(png);try{await backdrop.loadDepth(local);}finally{URL.revokeObjectURL(local);}
 if(serial!==ingestSerial||url!==backgroundURL||!backdrop.custom)throw Error('Источник изменился');
 if(surfaceLab){wetApplied=wet;wetDraft=wet.map(r=>r.slice());}
 $('floor').value=floor;$('depth-enabled').checked=true;$('depth-amount').value=normalized.depthStrength;$('depth-debug').checked=false;
 $('auto-light').checked=true;lightProfile=rec.light;$('puddle-mask').checked=surfaceLab&&wet.length>0;$('geometry-mode').value='off';
 ingestRecipe={...rec,...normalized,...(surfaceLab?{wetRegions:wet}:{}),confirmed:true};paintAt(clock);drawIngest();
 $('ingest-info').textContent='Сцена собрана · глубина приближённая · линия ног '+Math.round(floor*100)+'%';
 return ingestRecipe;
}
if(ingestLab){
 $('ingest-analyze').onclick=()=>analyzeIngest();
 for(const id of ['ingest-ground','ingest-floor','ingest-depth'])$(id).oninput=()=>{if(ingestRecipe)ingestRecipe={...ingestRecipe,confirmed:false};drawIngest();if(layerLab)showLayerMap();};
 $('ingest-apply').onclick=()=>applyIngest().catch(e=>{$('ingest-info').textContent=e.message;});
 $('ingest-save').onclick=()=>{if(!ingestRecipe)return;const rec={...readIngest(),confirmed:ingestRecipe.confirmed};try{normalizeRecipe(rec,ingestRecipe.source);if(surfaceLab)rec.wetRegions=validateRegions(rec.wetRegions,rec.groundStart);}catch(e){$('ingest-info').textContent=e.message;return;}const u=URL.createObjectURL(new Blob([JSON.stringify(rec,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='environment_recipe.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);};
 $('ingest-recipe').onchange=async e=>{try{const f=e.target.files[0];if(!f||!ingestRecipe||f.size>65536)throw Error('Сначала загрузите изображение; JSON до 64 КиБ');const raw=JSON.parse(await f.text()),rec=normalizeRecipe(raw,ingestRecipe.source);const loadedLayers=layerLab?validateLayers(raw.layers??[]):[];const loadedWet=surfaceLab?validateRegions(raw.wetRegions??[],rec.groundStart):[];if(surfaceLab)wetDraft=loadedWet;if(layerLab){layerDraft=loadedLayers;layerPoints=[];layerSelected=-1;}$('ingest-ground').value=rec.groundStart;$('ingest-floor').value=rec.fighterFloor;$('ingest-depth').value=rec.depthStrength;ingestRecipe={...ingestRecipe,confirmed:false};drawIngest();if(layerLab){layerUI();showLayerMap();}$('ingest-info').textContent='Рецепт загружен · подтвердите сборку';}catch(err){$('ingest-info').textContent=err.message;}finally{e.target.value='';}};
}
if(surfaceLab){
 const canvas=$('ingest-preview'),point=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};};
 canvas.onpointerdown=e=>{if(layerLab&&$('layer-tool').value==='polygon'){if(!ingestRecipe||!e.isPrimary||e.button!==0||layerPoints.length>=64)return;const p=point(e);layerPoints.push([Math.min(1,Math.max(0,p.x)),Math.min(1,Math.max(0,p.y))]);layerUI();drawIngest();e.preventDefault();return;}if(!ingestRecipe||wetDraft.length>=12||!e.isPrimary||e.button!==0)return;wetDrag=point(e);canvas.setPointerCapture(e.pointerId);e.preventDefault();};
 canvas.onpointerup=e=>{if(!wetDrag)return;try{wetDraft.push(ellipseFromDrag(wetDrag,point(e),+$('ingest-ground').value));wetChanged();}catch(err){$('wet-info').textContent=err.message;}finally{wetDrag=null;}};
 canvas.onpointercancel=()=>{wetDrag=null;};
 $('wet-suggest').onclick=()=>{for(const p of wetCandidates){if(wetDraft.length>=12)break;try{const r=validateRegions([p.region],+$('ingest-ground').value)[0];if(!wetDraft.some(q=>q.every((x,j)=>x===r[j])))wetDraft.push(r);}catch{}}wetChanged();};
 $('wet-undo').onclick=()=>{wetDraft.pop();wetChanged();};
 $('wet-clear').onclick=()=>{wetDraft=[];wetChanged();};
}
if(layerLab){
 const act=fn=>()=>{try{fn();}catch(e){$('layer-info').textContent=e.message;}};
 $('layer-add').onclick=act(()=>{layerDraft=validateLayers([...layerDraft,{kind:$('layer-kind').value,depth:+$('layer-depth').value,points:layerPoints}]);layerPoints=[];layerSelected=layerDraft.length-1;changeLayers();});
 $('layer-point-undo').onclick=()=>{layerPoints.pop();layerUI();drawIngest();};
 $('layer-cancel').onclick=()=>{layerPoints=[];layerUI();drawIngest();};
 $('layer-list').onchange=()=>{layerSelected=$('layer-list').value===''?-1:+$('layer-list').value;if(layerSelected>=0){const l=layerDraft[layerSelected];$('layer-kind').value=l.kind;$('layer-depth').value=l.depth;}layerUI();drawIngest();};
 $('layer-update').onclick=act(()=>{if(layerSelected<0)return;layerDraft=validateLayers(layerDraft.map((l,i)=>i===layerSelected?{...l,kind:$('layer-kind').value,depth:+$('layer-depth').value}:l));changeLayers();});
 const move=d=>{const n=layerSelected+d;if(layerSelected<0||n<0||n>=layerDraft.length)return;[layerDraft[n],layerDraft[layerSelected]]=[layerDraft[layerSelected],layerDraft[n]];layerSelected=n;changeLayers();};
 $('layer-up').onclick=()=>move(1);$('layer-down').onclick=()=>move(-1);
 $('layer-remove').onclick=()=>{if(layerSelected<0)return;layerDraft.splice(layerSelected,1);layerSelected=-1;changeLayers();};
 $('layer-map').onclick=act(()=>{if(!ingestRecipe)return;showLayerMap();$('layer-map-preview').toBlob(b=>{if(!b)return;const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='environment_depth.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);},'image/png');});
 layerUI();
}
const masterEnabled=()=>!c5Lab||$('c5-enabled').checked;
const focusLab=['cinematic-c4','cinematic-c5'].includes(labKind);
const focusOptions=()=>focusLab?{enabled:$('c4-enabled').checked,plane:+$('c4-plane').value,band:+$('c4-band').value,radius:+$('c4-radius').value}:null;
function showFocus(){if(!focusLab)return;const q=backdrop.focusStats?.();$('c4-info').textContent=q?.active?'Фокус активен · '+(q.custom?'карта глубины':'приближённая глубина'):'Фокус отключён';}
const exposure=['cinematic-c3','cinematic-c4','cinematic-c5'].includes(labKind)?createExposure():null;
const exposureOptions=()=>exposure?{enabled:$('c3-enabled').checked,amount:+$('c3-amount').value}:null;
function syncExposure(){if(exposure)exposure.configure(exposureOptions());}
function showExposure(){if(!exposure)return;const q=exposure.stats();$('c3-info').textContent=(q.enabled?'Поправка '+q.applied.toFixed(2)+' · цель '+q.target.toFixed(2):'Адаптация выключена')+' · '+({background:'фон',frame:'кадр',none:'нет замера'}[q.source]||q.source);}
const cinematic=['cinematic','cinematic-c2','cinematic-c3','cinematic-c4','cinematic-c5'].includes(labKind)?createCinematicGrade(host,$('c1-matrix')):null;
const bloom=['cinematic-c2','cinematic-c3','cinematic-c4','cinematic-c5'].includes(labKind)?createCinematicBloom(host,{extract:['r','g','b'].map(k=>$('c2-'+k)),strength:['r','g','b'].map(k=>$('c2-s'+k)),blur:$('c2-blur')}):null;
const bloomOptions=()=>bloom?{enabled:$('c2-enabled').checked,threshold:+$('c2-threshold').value,strength:+$('c2-strength').value,radius:+$('c2-radius').value}:null;
const m5=['material-scene','cinematic','cinematic-c2','cinematic-c3','cinematic-c4','cinematic-c5'].includes(labKind)?createSceneMaterials():null;
const gradeOptions=()=>cinematic?{enabled:$('c1-enabled').checked,contrast:+$('c1-contrast').value,saturation:+$('c1-saturation').value,exposure:+$('c1-exposure').value,warmth:+$('c1-warmth').value,lift:+$('c1-lift').value}:null;
function effectiveGrade(){if(!masterEnabled())return {enabled:false};const g=gradeOptions();if(!g||!exposure)return g;syncExposure();const ev=exposure.stats().applied;return ev===0?g:{...(g.enabled?g:{}),enabled:true,exposure:(g.enabled?g.exposure:0)+ev};}
function syncGrade(){if(cinematic)cinematic.configure(effectiveGrade());if(bloom){bloom.configure({...bloomOptions(),enabled:masterEnabled()&&bloomOptions().enabled});const filter=[bloom.stats().active?'url(#astra-c2-bloom)':'',cinematic.stats().active?'url(#astra-c1-grade)':''].filter(Boolean).join(' ')||'none';if(host.style.filter!==filter)host.style.filter=filter;}}
let pairedReport=null,m5Ready=false;
const devicePair=m5?createMaterialDevicePair():null;
let pairPrevious=false,pairClock=0,pairLastPhase=null,pairLastUI=0,pairTarget='materials';
function pairControl(){return $(pairTarget==='cinematic'?'c5-enabled':'m5-enabled');}
function showC5(){if(c5Lab)$('c5-info').textContent=masterEnabled()?'Профиль C1–C4 включён':'Исходная сцена · C1–C4 отключены';}
function pairSignature(){const s=JSON.parse(reviewSignature());if(pairTarget==='cinematic')delete s.cinematicEnabled;else delete s.materials.enabled;return JSON.stringify({...s,moisture:m5.stats().moisture});}
function showPair(){if(!devicePair)return;const r=devicePair.result;$('m5-device-pair').textContent=devicePair.active?'Отменить A/B':'A/B · 2 × 20 с';$('m5-device-save').disabled=r?.status!=='complete';$('m5-device-info').textContent=devicePair.active?(devicePair.phase==='baseline'?'Исходные':'Улучшенные')+' · '+(devicePair.warming?'прогрев':Math.floor(devicePair.elapsed/1000)+' / 20 с'):r?.status==='complete'?'Отправлено '+r.baseline.submittedFramesPerSecond+' → '+r.enhanced.submittedFramesPerSecond+' кадр/с · P95 '+r.baseline.p95IntervalMs+' → '+r.enhanced.p95IntervalMs+' мс':r?.status==='cancelled'?'Отменено: '+r.reason:'Сравнение частоты отправки кадров при одинаковой влажности.';}
function restorePair(){if(!devicePair)return;pairControl().checked=pairPrevious;syncM5();syncGrade();showC5();pairLastPhase=null;previousPaint=null;showPair();}
function cancelPair(reason){if(devicePair?.active){devicePair.cancel(reason);restorePair();}}
function samplePair(t){if(!devicePair?.active)return;
 if(pairControl().checked!==(devicePair.phase==='enhanced')){cancelPair('Изменён режим сравнения');return;}
 devicePair.sample(t,pairSignature());
 if(!devicePair.active){restorePair();return;}
 if(devicePair.phase!==pairLastPhase){pairLastPhase=devicePair.phase;pairClock=0;pairControl().checked=pairLastPhase==='enhanced';syncM5();syncGrade();showC5();}
 if(t-pairLastUI>=250){pairLastUI=t;showPair();}
}
const m5Options=()=>m5?{enabled:$('m5-enabled').checked,detail:+$('m5-detail').value,grime:+$('m5-grime').value,exposure:+$('m5-exposure').value}:null;
function syncM5(){if(m5)m5.configure(m5Options());}
function showM5(){if(!m5)return;const q=m5.stats();$('m5-info').textContent=(q.enabled?'Astra M1–M4':'Исходные материалы')+' · влага '+Math.round(q.moisture.absorbed*100)+'% · плёнка '+Math.round(q.moisture.film*100)+'%';}
const settings=()=>({enabled:$('enabled').checked,fog:+$('fog').value,rays:+$('rays').value,glow:+$('glow').value,motion:$('motion').checked,reflection:+$('reflection').value,roughness:+$('roughness').value,reflectionQuality:$('quality').value==='mobile'?'mobile':'high',rain:+$('rain').value,smoke:+$('smoke').value,ash:+$('ash').value,embers:+$('embers').value,wind:+$('wind').value,volumeSmoke:+$('volume-smoke').value,volumeBeam:+$('volume-beam').value,geometryMode:$('geometry-mode').value,propX:+$('prop-x').value,propZ:+$('prop-z').value,weatherInteraction:$('weather-interaction').checked,surfaceWetness:+$('surface-wetness').value,fixtureLight:+$('fixture-light').value,puddleMask:surfaceLab||$('puddle-mask').checked,...(surfaceLab?{customWetRegions:wetViewport()}:{}),puddleAmount:+$('puddle-amount').value,autoLight:$('auto-light').checked,lightMix:+$('light-mix').value,lightProfile});
async function refreshLight(url){
  const n=++lightSerial;lightProfile=null;if(exposure){exposure.meter(null);showExposure();}
  $('light-info').textContent='Анализ цвета и яркости…';
  try{
    const p=await analyzeImage(url);if(n!==lightSerial)return;
    lightProfile=p;if(exposure){syncExposure();exposure.meter(p,'background');showExposure();}
    $('light-info').textContent='Ключ '+p.key+' · Заполнение '+p.fill+' · Контур '+p.rim+' · Направление '+(p.direction<-.15?'слева':p.direction>.15?'справа':'центр')+' · Выраженность '+Math.round(p.confidence*100)+'%';
    for(const k of ['key','fill','rim','ground'])$('swatch-'+k).style.backgroundColor=p[k];
    paintAt(clock);
  }catch(e){if(n===lightSerial)$('light-info').textContent='Анализ недоступен: '+e.message;}
}
function background(){
  const url=blob||catalog.arenas[$('background').value].map;
  host.style.backgroundImage='url("'+url+'")';host.style.backgroundPosition='50% '+$('crop').value+'%';
  if(url!==backgroundURL){
    backgroundURL=url;depthError=null;$('depth-file').value='';invalidateIngest();
    refreshLight(url);
    depthStatus.textContent='Подготовка глубины…';
    backdrop.load(url).then(()=>{if(url===backgroundURL){depthStatus.textContent=backdrop.ready?'Глубина готова':'Глубина недоступна · обычный фон';if(ingestLab)analyzeIngest(url);}}).catch(e=>{if(url===backgroundURL){depthError=e;depthStatus.textContent='Глубина недоступна · обычный фон';console.warn('Astra depth load',e);}});
  }
}
function depthSettings(){return {enabled:$('depth-enabled').checked,amount:surfaceLab&&wetApplied.length&&$('puddle-mask').checked?0:+$('depth-amount').value,x:+$('camera-x').value,y:+$('camera-y').value,crop:+$('crop').value/100,debug:$('depth-debug').checked,quality:$('quality').value==='mobile'?'mobile':'high',...(focusLab?{focus:focusOptions()}: {})};}
$('depth-file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>16*1024*1024){status.textContent='Карта глубины: PNG/JPEG/WebP до 16 МиБ';return;}
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();if(img.naturalWidth*img.naturalHeight>16000000)throw Error('Карта слишком большая');await backdrop.loadDepth(url);status.textContent='Карта глубины загружена';}
  catch(e){status.textContent=e.message;}finally{URL.revokeObjectURL(url);}
};
$('depth-clear').onclick=()=>{backdrop.clearDepth();$('depth-file').value='';};
function paintAt(t){
  if(!stage||!request?.ready||busy)return;
  rcProfile?.start();
  request.environmentFloor=+$('floor').value;
  request.environmentSpan=+$('frame-span').value;
  request.renderScale=budget.stats().scale;
  const depth=depthSettings();if(c5Lab&&depth.focus&&!masterEnabled())depth.focus={...depth.focus,enabled:false};
  try{backdrop.paint(depth);}catch(e){depthError=e;depthStatus.textContent='Глубина отключена · обычный фон';if(backdrop.canvas)backdrop.canvas.hidden=true;$('depth-enabled').checked=false;console.warn('Astra depth paint',e);}
  const depthActive=depth.enabled&&backdrop.ready&&!depthError;
  request.environmentCamera={x:depthActive?depth.x*depth.amount:0,y:depthActive?depth.y*depth.amount:0};
  rcProfile?.mark('depth');
  const e=settings();stage.setEnvironment(e);
  if(m5){syncM5();m5.paint(stage,e);}
  const motion=rcMotion();if(renderCoreLab)request.motion=motion;
  rcProfile?.mark('setup');
  if(renderCoreLab){const replay=replayAt(t,motion);stage.paint(t,replay.event,replay.t,replay.contact);}else stage.paint(t);
  rcProfile?.mark('scene');syncGrade();rcProfile?.mark('grade');rcProfile?.end();
}
function reviewSignature(){
 return JSON.stringify({...(renderCoreLab?{motion:rcMotion()}:{}),cinematicEnabled:c5Lab?masterEnabled():null,adaptation:exposure?.stats()??null,bloom:bloomOptions(),grade:gradeOptions(),materials:m5Options(),settings:settings(),depth:depthSettings(),location:$('background').value,background:backgroundURL,aspect:$('aspect').value,floor:+$('floor').value,span:+$('frame-span').value,quality:$('quality').value,mode:budget.stats().mode,scale:budget.stats().scale,w:host.clientWidth,h:host.clientHeight,paused,reviewTier,layout:stage?.getGeometryLayout()??[]});
}
function showDeviceReview(){
 const r=deviceReview.result;
 $('device-save').disabled=!r||r.status!=='complete';
 $('device-start').textContent=deviceReview.active?'Отменить замер':'Замер 20 с';
 $('device-info').textContent=deviceReview.active?'Замер '+Math.floor(deviceReview.elapsed/1000)+' / 20 с':r?.status==='complete'?
   'Отправлено '+r.submittedFramesPerSecond+' кадр/с · P95 '+r.p95IntervalMs+' мс · длинных интервалов '+r.lateIntervals+'/'+r.intervalCount:
   r?.status==='cancelled'?'Замер отменён: '+r.reason:'Замер частоты отправки кадров (не FPS дисплея).';
}
$('device-start').onclick=()=>{
 if(devicePair?.active){cancelPair('Запущен одиночный замер');}
 if(deviceReview.active){deviceReview.cancel('Остановлено пользователем');showDeviceReview();return;}
 if(!stage||!request?.ready||busy||stopped||paused||document.hidden){$('device-info').textContent='Нужна активная анимированная сцена';return;}
 if(budget.stats().mode==='auto'){$('device-info').textContent='Для сравнения выберите фиксированный режим Full, Balanced или Low';return;}
 const signature=reviewSignature(),b=budget.stats(),r=stage.renderStats();
 deviceReview.start({signature,tier:reviewTier,fpsCap:b.fpsCap,scale:b.scale,width:r.width,height:r.height,
 location:$('background').value,localBackground:!!blob,depthFallback:!backdrop.ready||!!depthError,viewport:{width:innerWidth,height:innerHeight},
 devicePixelRatio:window.devicePixelRatio,...(renderCoreLab?{motion:rcMotion()}:{}),cinematicEnabled:c5Lab?masterEnabled():null,adaptation:exposure?.stats()??null,bloom:bloomOptions(),grade:gradeOptions(),materials:m5?.stats()??null,settings:settings(),depth:depthSettings(),startedAt:new Date().toISOString()});
 showDeviceReview();
};
$('device-save').onclick=()=>{
 const r=deviceReview.result;if(r?.status!=='complete')return;
 // Do not export the local blob URL / internal signature.
 const {signature,...meta}=r.meta;
 const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,...r,meta},null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='astra-device-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelPair('Вкладка скрыта');if(deviceReview.active){deviceReview.cancel('Вкладка скрыта');showDeviceReview();}}});
function tick(t){
  if(stopped)return;
  if(!last)last=t;
  if(!paused&&!document.hidden){const dt=Math.min(100,t-last);clock+=dt;if(exposure&&!devicePair?.active&&!deviceReview.active&&!busy&&request?.ready){syncExposure();exposure.step(dt/1000);}if(devicePair?.active){pairClock+=dt;}else if(m5&&!busy&&request?.ready){syncM5();m5.advance(dt/1000,settings());}}
  last=t;
  if(!document.hidden&&!busy&&request?.ready&&budget.accept(t)){
    if(previousPaint!==null)budget.observe(t-previousPaint);
    previousPaint=t;paintAt(devicePair?.active?pairClock:clock);samplePair(t);
    if(deviceReview.active){deviceReview.sample(t,reviewSignature());if(!deviceReview.active||t-deviceLastUpdate>=250){deviceLastUpdate=t;showDeviceReview();}}
    if(t-lastStats>500){
      const b=budget.stats(),r=stage.renderStats();
      $('performance-info').textContent='Масштаб '+Math.round(b.scale*100)+'% · '+r.width+' × '+r.height+' · Интервал '+(b.medianMs===null?'—':b.medianMs.toFixed(1)+' мс')+' · '+r.calls+' вызовов основного прохода';
      showM5();showExposure();showFocus();showC5();showRC();lastStats=t;
    }
  }else if(document.hidden||busy){cancelPair('Сцена недоступна');previousPaint=null;if(deviceReview.active){deviceReview.cancel('Сцена недоступна');showDeviceReview();}}
  frame=requestAnimationFrame(tick);
}
$('performance-mode').onchange=()=>{budget.setMode($('performance-mode').value);previousPaint=null;paintAt(clock);};
$('benchmark').onclick=()=>{
  cancelPair('Запущен отдельный benchmark');
  if(deviceReview.active){deviceReview.cancel('Запущен отдельный benchmark');showDeviceReview();}
  if(busy||!request?.ready)return;
  try{
    const result=benchmark(stage,paintAt);
    $('benchmark-info').textContent='12 кадров: CPU '+result.submissionMedianMs.toFixed(1)+' мс · завершение '+result.completionMedianMs.toFixed(1)+' мс · P95 '+result.completionP95Ms.toFixed(1)+' мс · '+result.pixels+' пикселей';
  }catch(e){$('benchmark-info').textContent=e.message;}finally{paintAt(clock);previousPaint=null;}
};
async function mount(){
  if(busy)return;busy=true;status.textContent='Подготовка сцены…';
  try{
    const quality=$('quality').value;
    request={host,view:'battle',motionAudit:renderCoreLab,motionLab:renderCoreLab,materialLab:!!m5,microDetailLab:!!m5,location:catalog.arenas[$('background').value],
      foe:opponent('sentinel'),set:wardrobe({sex:'male',equipment:{armor:'tacticalArmor',weapon:'arcBlade',legs:'survivor_legs',hands:'survivor_hands',feet:'survivor_feet'}}),
      environment:settings(),environmentFloor:+$('floor').value,
      atmosphere:quality==='off'?null:{preset:'clinic',quality}};
    if(!request.set||!request.foe)throw Error('Не найдены модели в каталоге');
    await stage.mount(request);status.textContent=renderCoreLab?'3D-сцена готова · Render Core R1 (эксперимент)':c5Lab?'3D-сцена готова · Cinematic C5':focusLab?'3D-сцена готова · Cinematic C4':exposure?'3D-сцена готова · Cinematic C3':bloom?'3D-сцена готова · Cinematic C2':cinematic?'3D-сцена готова · Cinematic C1':m5?'3D-сцена готова · Material Scene M5':'3D-сцена готова · Environment A12.3';
  }catch(e){status.textContent='3D: '+e.message;console.error(e);}
  finally{busy=false;paintAt(clock);}
}
function release(){if(blob){URL.revokeObjectURL(blob);blob=null;}}
let startupComplete=false,backgroundSerial=0,cacheQueue=Promise.resolve();
function cacheWrite(task){
 const next=cacheQueue.then(task,task);cacheQueue=next.catch(()=>{});return next;
}
async function validateBackground(file){
 if(!(file instanceof Blob)||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>16*1024*1024)throw Error('PNG/JPEG/WebP до 16 МиБ');
 const url=URL.createObjectURL(file);
 try{const img=await decodeSafeImage(url);if(img.naturalWidth*img.naturalHeight>16000000)throw Error('Слишком большое изображение');return url;}
 catch(e){URL.revokeObjectURL(url);throw e;}
}
async function importBackground(e){
 const file=e.target.files[0];if(!file)return;
 const serial=++backgroundSerial,location=$('background').value;
 try{
  const url=await validateBackground(file);
  if(serial!==backgroundSerial){URL.revokeObjectURL(url);return;}
  release();blob=url;background();
  status.textContent='Локальный фон: '+file.name;
  $('background-cache-info').textContent='Локальный фон: '+file.name;
  try{await cacheWrite(()=>saveBackground(file,location));if(serial===backgroundSerial)$('background-cache-info').textContent='Сохранено в браузере: '+file.name;}
  catch(e){if(serial===backgroundSerial)$('background-cache-info').textContent='Фон загружен, но сохранение недоступно';}
 }catch(e){if(serial===backgroundSerial){$('background-cache-info').textContent=e.message;status.textContent=e.message;}}
}
$('file').onchange=importBackground;if(ingestLab)$('ingest-file').onchange=importBackground;
async function forgetBackground(){
 const serial=++backgroundSerial;release();$('file').value='';background();
 $('background-cache-info').textContent='Стандартный фон';
 try{await cacheWrite(clearBackground);}
 catch(e){if(serial===backgroundSerial)$('background-cache-info').textContent='Фон сброшен, но очистка хранилища недоступна';}
}
$('background-clear').onclick=forgetBackground;
$('background').onchange=()=>{forgetBackground();mount();};
async function restoreBackground(){
 const serial=backgroundSerial;
 try{
  const saved=await readBackground();if(!saved||serial!==backgroundSerial)return;
  const url=await validateBackground(saved.file);
  if(serial!==backgroundSerial){URL.revokeObjectURL(url);return;}
  const previous=$('background').value;
  if(Object.hasOwn(catalog.arenas,saved.location))$('background').value=saved.location;
  release();blob=url;background();
  if(previous!==$('background').value&&stage&&request?.ready)await mount();
  $('background-cache-info').textContent='Восстановлен из браузера: '+saved.name;
 }catch(e){if(serial===backgroundSerial)$('background-cache-info').textContent='Локальное хранилище недоступно · стандартный фон';}
}
$('crop').oninput=background;
$('frame-span').oninput=()=>paintAt(clock);
$('aspect').onchange=()=>{host.classList.toggle('portrait',$('aspect').value==='portrait');$('floor').value=$('aspect').value==='portrait'?'.66':'.79';paintAt(clock);};
const presets={clear:[0,0,0,0,0],rain:[.8,.15,0,0,.4],ruins:[0,.7,.5,.18,.25],fire:[0,.7,.3,.75,.3]};
$('weather-preset').onchange=()=>{const values=presets[$('weather-preset').value];if(values)for(const [i,k] of ['rain','smoke','ash','embers','wind'].entries())$(k).value=values[i];paintAt(clock);};
for(const k of ['rain','smoke','ash','embers','wind'])$(k).oninput=()=>{$('weather-preset').value='custom';paintAt(clock);};
$('clinic-look').onclick=()=>{
  $('aspect').value='wide';host.classList.remove('portrait');
  const p={floor:.73,'frame-span':1.20,crop:60,'depth-amount':.15,'camera-x':0,'camera-y':0,fog:.30,rays:.15,glow:.12,reflection:.50,roughness:.80,'light-mix':.45,rain:0,smoke:0,ash:0,embers:0,wind:0};
  for(const [k,v] of Object.entries(p))$(k).value=v;
  $('enabled').checked=true;$('auto-light').checked=true;$('depth-debug').checked=false;
  $('weather-preset').value='clear';$('quality').value='high';background();mount();
};
let reviewTier=null;
async function applyReview(tier,art=false){
 if(busy||!stage||!request?.ready)return false;
 const p=reviewPreset(tier,art);
 if(m5){p.geometry='off';p.values={...p.values,floor:.82,'frame-span':1,'depth-amount':0};art=true;}
 $('aspect').value='wide';host.classList.remove('portrait');
 for(const [k,v] of Object.entries(p.values))$(k).value=v;
 $('enabled').checked=true;$('motion').checked=true;$('auto-light').checked=true;
 $('depth-enabled').checked=true;$('depth-debug').checked=false;
 $('geometry-mode').value=p.geometry;$('weather-interaction').checked=true;$('puddle-mask').checked=art;$('puddle-amount').value=.70;
 $('weather-preset').value='custom';$('quality').value=p.quality;
 $('performance-mode').value=p.performance;budget.setMode(p.performance);previousPaint=null;
 reviewTier=tier; background();await mount();
 $('review-info').textContent=art?'Художественный профиль · '+tier+' · без тестовых блоков':tier==='high'?'High · полный профиль сцены':'Mobile · облегчённый профиль сцены';
 return !!request?.ready;
}
$('review-high').onclick=()=>applyReview('high');
$('review-mobile').onclick=()=>applyReview('mobile');
$('review-art').onclick=()=>applyReview($('quality').value==='mobile'?'mobile':'high',true);
function setReviewView(value){
 document.body.classList.toggle('review-view',value);
 $('review-view').textContent=value?'Настройки':'Чистая арена';
 $('review-view').setAttribute('aria-pressed',String(value));paintAt(clock);
}
$('review-view').onclick=()=>setReviewView(!document.body.classList.contains('review-view'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')setReviewView(false);});
async function composeRaw(){
  if(!stage||!request?.ready||busy)throw Error('Сцена ещё загружается');
  // Decode before rendering; WebGL canvases must be copied in the same task as the render.
  const source=backgroundURL,img=await decodeSafeImage(source);
  if(source!==backgroundURL||busy)throw Error('Фон изменился');
  const canvas=document.createElement('canvas'),w=host.clientWidth,h=host.clientHeight;
  canvas.width=w;canvas.height=h;
  const g=canvas.getContext('2d');paintAt(clock);
  if(backdrop.canvas&&!backdrop.canvas.hidden)g.drawImage(backdrop.canvas,0,0,w,h);
  else{
    const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
    g.drawImage(img,(w-iw)/2,(h-ih)*Number($('crop').value)/100,iw,ih);
  }
  g.drawImage(stage.canvas,0,0,w,h);
  return canvas;
}
async function captureFrame(){
  const canvas=await composeRaw(),w=canvas.width,h=canvas.height,g=canvas.getContext('2d');
  if(bloom)bloom.capture(g,w,h);
  if(cinematic)cinematic.capture(g,w,h);
  const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!png)throw Error('Не удалось сохранить PNG');
  return png;
}
$('capture').onclick=async()=>{
  try{const png=await captureFrame(),url=URL.createObjectURL(png),a=document.createElement('a');a.href=url;a.download='astra-arena.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);$('capture-info').textContent='Кадр сохранён';}
  catch(e){$('capture-info').textContent=e.message;}
};
$('volume-smoke').oninput=$('volume-beam').oninput=()=>paintAt(clock);
$('geometry-mode').onchange=$('prop-x').oninput=$('prop-z').oninput=()=>paintAt(clock);
$('layout-file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  if(!stage||!request?.ready)throw Error('Сначала дождитесь сцены');
  if(file.size>65536)throw Error('JSON до 64 КиБ');
  const data=JSON.parse(await file.text());
  const items=stage.setGeometryLayout(Array.isArray(data)?data:data.objects);
  $('geometry-mode').value='custom';
  $('geometry-info').textContent='Загружено объектов: '+items.length;
  paintAt(clock);
 }catch(e){$('geometry-info').textContent=e.message;}
};
$('weather-interaction').onchange=$('surface-wetness').oninput=$('fixture-light').oninput=()=>paintAt(clock);
$('puddle-mask').onchange=$('puddle-amount').oninput=()=>paintAt(clock);
$('quality').onchange=mount;
$('auto-light').onchange=()=>paintAt(clock);
$('light-mix').oninput=()=>paintAt(clock);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Продолжить':'Пауза';};
$('reset').onclick=()=>{reviewTier=null;$('review-info').textContent='Контрольный режим';setReviewView(false);$('enabled').checked=true;$('motion').checked=true;$('volume-smoke').value=0;$('volume-beam').value=0;$('geometry-mode').value='off';$('puddle-mask').checked=false;$('puddle-amount').value=.70;$('weather-interaction').checked=false;$('surface-wetness').value=.65;$('fixture-light').value=.35;$('prop-x').value=-.91;$('prop-z').value=.8;$('performance-mode').value='full';budget.setMode('full');$('frame-span').value=1;previousPaint=null;$('auto-light').checked=false;$('light-mix').value=.75;$('depth-enabled').checked=true;$('depth-amount').value=.45;$('camera-x').value=0;$('camera-y').value=0;$('depth-debug').checked=false;backdrop.clearDepth();$('depth-file').value='';$('fog').value=.65;$('rays').value=.45;$('glow').value=.35;$('weather-preset').value='clear';for(const k of ['rain','smoke','ash','embers','wind'])$(k).value=0;$('reflection').value=.60;$('roughness').value=.65;$('crop').value=60;$('floor').value=$('aspect').value==='portrait'?'.66':'.79';$('quality').value='high';background();mount();};
$('save').onclick=()=>{const data={version:1,cinematicEnabled:c5Lab?masterEnabled():null,adaptation:exposure?.stats()??null,bloom:bloomOptions(),grade:gradeOptions(),reviewTier,objects:stage?.getGeometryLayout()??[],performance:budget.stats(),location:$('background').value,localBackground:!!blob,aspect:$('aspect').value,floor:+$('floor').value,frameSpan:+$('frame-span').value,crop:+$('crop').value,quality:$('quality').value,depth:{...depthSettings(),custom:backdrop.custom},...settings()};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='astra-environment-a12.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
window.environmentLab={rcMotion,rcProfile,get wetRegions(){return wetDraft.map(r=>r.slice());},get ingestRecipe(){return ingestRecipe;},analyzeIngest,applyIngest,masterEnabled,focusOptions,cinematic,bloom,exposure,exposureOptions,effectiveGrade,bloomOptions,gradeOptions,sceneMaterials:m5,devicePair,showM5,get ready(){return startupComplete&&!!request?.ready&&!busy&&(!m5||m5Ready);},get stage(){return stage;},get depthError(){return depthError?.message||null;},get lightProfile(){return lightProfile;},paintAt,applyReview,setReviewView,get reviewTier(){return reviewTier;},get backdrop(){return backdrop;},captureFrame,performance:()=>budget.stats(),benchmark:()=>benchmark(stage,paintAt),stop(){cancelPair('Рендер остановлен');stopped=true;cancelAnimationFrame(frame);if(deviceReview.active){deviceReview.cancel('Рендер остановлен');showDeviceReview();}},settings};
host.style.backgroundImage='url("'+catalog.arenas[$('background').value].map+'")';
try{stage=await prepare(()=>request,(_,canvas)=>host.prepend(canvas),()=>{status.textContent='3D: потерян контекст WebGL';if(deviceReview.active){deviceReview.cancel('Потерян контекст WebGL');showDeviceReview();}});await mount();}
catch(e){status.textContent='3D: '+e.message;console.error(e);}
initDepth();await restoreBackground();background();
if(m5&&request?.ready){
 await applyReview('high',true);syncM5();m5.advance(12,settings());paintAt(clock);showM5();
 $('m5-device-pair').onclick=()=>{
  if(devicePair.active){cancelPair('Остановлено пользователем');paintAt(clock);return;}
  if(!m5Ready||busy||stopped||paused||document.hidden||budget.stats().mode==='auto'){$('m5-device-info').textContent='Нужна активная сцена и фиксированный режим рендера';return;}
  if(deviceReview.active){deviceReview.cancel('Запущено A/B');showDeviceReview();}
  pairTarget=c5Lab?$('c5-pair-target').value:'materials';pairPrevious=pairControl().checked;pairClock=0;pairLastPhase='baseline';pairControl().checked=false;syncM5();syncGrade();showC5();
  paintAt(0);const b=budget.stats(),r=stage.renderStats();
  devicePair.start({comparison:pairTarget,signature:pairSignature(),fpsCap:b.fpsCap,scale:b.scale,width:r.width,height:r.height,quality:$('quality').value,localBackground:!!blob,viewport:{width:innerWidth,height:innerHeight},devicePixelRatio:window.devicePixelRatio,...(renderCoreLab?{motion:rcMotion()}:{}),adaptation:exposure?.stats()??null,bloom:bloomOptions(),grade:gradeOptions(),settings:settings(),materials:{...m5.stats(),enabled:pairTarget==='materials'?undefined:m5.stats().enabled},cinematicEnabled:pairTarget==='cinematic'?undefined:masterEnabled(),focus:focusOptions(),startedAt:new Date().toISOString()});showPair();
 };
 $('m5-device-save').onclick=()=>{const r=devicePair.result;if(r?.status!=='complete')return;const u=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=pairTarget==='cinematic'?'astra-c5-device-ab.json':'astra-m5-device-ab.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);};
 $('m5-original').onclick=()=>{cancelPair('Изменены материалы');$('m5-enabled').checked=false;paintAt(clock);showM5();};
 $('m5-enhanced').onclick=()=>{cancelPair('Изменены материалы');$('m5-enabled').checked=true;paintAt(clock);showM5();};
 for(const id of ['m5-enabled','m5-detail','m5-grime','m5-exposure'])$(id).oninput=()=>{cancelPair('Изменены материалы');paintAt(clock);showM5();};
 $('m5-advance').onclick=()=>{cancelPair('Изменена влажность');if(deviceReview.active){deviceReview.cancel('Изменена влажность');showDeviceReview();}syncM5();m5.advance(10,settings());paintAt(clock);showM5();};
 $('m5-dry').onclick=()=>{cancelPair('Сброс влажности');if(deviceReview.active){deviceReview.cancel('Сброс влажности');showDeviceReview();}m5.reset();paintAt(clock);showM5();};
 $('m5-compare').onclick=()=>{cancelPair('Запущен короткий A/B');
  if(busy||!request?.ready)return;
  if(deviceReview.active){deviceReview.cancel('Запущено сравнение A/B');showDeviceReview();}
  const previous=$('m5-enabled').checked;
  try{
   const compare=enabled=>{$('m5-enabled').checked=enabled;paintAt(clock);return benchmark(stage,paintAt,12);};
   const a=compare(false),b=compare(true);
   pairedReport={version:'M5',adaptation:exposure?.stats()??null,bloom:bloomOptions(),grade:gradeOptions(),environment:settings(),materials:m5.stats(),localBackground:!!blob,quality:$('quality').value,mode:budget.stats().mode,baseline:a,enhanced:b,completionDeltaMs:b.completionMedianMs-a.completionMedianMs};
   $('m5-bench-info').textContent='Завершение кадра: '+a.completionMedianMs.toFixed(1)+' → '+b.completionMedianMs.toFixed(1)+' мс · Δ '+pairedReport.completionDeltaMs.toFixed(1)+' мс';
   $('m5-export').disabled=false;
  }catch(e){$('m5-bench-info').textContent=e.message;}
  finally{$('m5-enabled').checked=previous;paintAt(clock);showM5();previousPaint=null;last=0;}
 };
 $('m5-export').onclick=()=>{if(!pairedReport)return;const url=URL.createObjectURL(new Blob([JSON.stringify(pairedReport,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='astra-material-m5-comparison.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
}
if(cinematic){
 const changeGrade=()=>{cancelPair('Изменена цветокоррекция');if(deviceReview.active){deviceReview.cancel('Изменена цветокоррекция');showDeviceReview();}syncGrade();};
 $('c1-original').onclick=()=>{$('c1-enabled').checked=false;changeGrade();};
 $('c1-clinic').onclick=()=>{$('c1-enabled').checked=true;for(const [id,v] of Object.entries({contrast:1.08,saturation:.88,exposure:.03,warmth:-.25,lift:.025}))$('c1-'+id).value=v;changeGrade();};
 for(const id of ['enabled','contrast','saturation','exposure','warmth','lift'])$('c1-'+id).oninput=changeGrade;
 syncGrade();
}
if(bloom){
 const changeBloom=()=>{cancelPair('Изменено свечение');if(deviceReview.active){deviceReview.cancel('Изменено свечение');showDeviceReview();}syncGrade();};
 $('c2-off').onclick=()=>{$('c2-enabled').checked=false;changeBloom();};
 $('c2-clinic').onclick=()=>{$('c2-enabled').checked=true;for(const [id,v] of Object.entries({threshold:.62,strength:.22,radius:4}))$('c2-'+id).value=v;changeBloom();};
 for(const id of ['enabled','threshold','strength','radius'])$('c2-'+id).oninput=changeBloom;
 syncGrade();
}
if(exposure){
 const changeExposure=()=>{cancelPair('Изменена адаптация');if(deviceReview.active){deviceReview.cancel('Изменена адаптация');showDeviceReview();}syncExposure();syncGrade();showExposure();};
 for(const id of ['enabled','amount'])$('c3-'+id).oninput=changeExposure;
 $('c3-background').onclick=()=>{changeExposure();exposure.meter(lightProfile,'background');showExposure();};
 $('c3-settle').onclick=()=>{changeExposure();exposure.settle();syncGrade();showExposure();};
 $('c3-meter').onclick=async()=>{
  changeExposure();$('c3-meter').disabled=true;const source=backgroundURL,serial=lightSerial;
  try{
   const raw=await composeRaw(),c=document.createElement('canvas');c.width=64;c.height=36;
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(raw,0,0,64,36);
   const p=analyzeLight(ctx.getImageData(0,0,64,36).data,64,36);
   if(source!==backgroundURL||serial!==lightSerial)throw Error('Фон изменился');
   changeExposure();exposure.meter(p,'frame');showExposure();
  }catch(e){$('c3-info').textContent=e.message;}finally{$('c3-meter').disabled=false;}
 };
 syncExposure();syncGrade();showExposure();
}
if(focusLab){
 const changeFocus=()=>{cancelPair('Изменён фокус');if(deviceReview.active){deviceReview.cancel('Изменён фокус');showDeviceReview();}paintAt(clock);showFocus();};
 $('c4-off').onclick=()=>{$('c4-enabled').checked=false;changeFocus();};
 $('c4-soft').onclick=()=>{$('c4-enabled').checked=true;$('depth-enabled').checked=true;$('c4-plane').value=.78;$('c4-band').value=.3;$('c4-radius').value=3;changeFocus();};
 for(const id of ['enabled','plane','band','radius'])$('c4-'+id).oninput=changeFocus;
 showFocus();
}
if(c5Lab){
 const changeC5=()=>{cancelPair('Изменён кинематографический профиль');if(deviceReview.active){deviceReview.cancel('Изменён кинематографический профиль');showDeviceReview();}paintAt(clock);showC5();showFocus();};
 $('c5-original').onclick=()=>{cancelPair('Изменён профиль');$('c5-enabled').checked=false;changeC5();};
 $('c5-clinic').onclick=()=>{cancelPair('Изменён профиль');$('c5-enabled').checked=true;$('c1-clinic').click();$('c2-clinic').click();$('c3-enabled').checked=true;$('c3-amount').value=.65;$('c4-enabled').checked=false;syncExposure();changeC5();};
 $('c5-enabled').oninput=()=>{const v=$('c5-enabled').checked;cancelPair('Изменён профиль');$('c5-enabled').checked=v;changeC5();};
 $('c5-pair-target').onchange=()=>cancelPair('Изменена цель сравнения');
 showC5();
}
if(renderCoreLab){
 const change=()=>{cancelPair('Изменены движения');if(deviceReview.active){deviceReview.cancel('Изменены движения');showDeviceReview();}rcProfile.reset();paintAt(clock);showRC();};
 for(const id of ['rc-mode','rc-direction','rc-result','rc-breath','rc-breath-amount','rc-support','rc-support-amount'])$(id).oninput=change;
 $('rc-profile-reset').onclick=()=>{rcProfile.reset();showRC();};
 $('rc-profile-save').onclick=()=>{const data={version:'RC1',motion:rcMotion(),profile:rcProfile.stats(),render:stage.renderStats(),quality:$('quality').value,performance:budget.stats(),environment:settings(),materials:m5.stats(),cinematic:masterEnabled()};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='astra-rc1-cpu.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
}

const entry=new URLSearchParams(location.search).get('review');
if(entry==='art'||entry==='art-mobile')await applyReview(entry==='art-mobile'?'mobile':'high',true);
startupComplete=true;m5Ready=true;frame=requestAnimationFrame(tick);
