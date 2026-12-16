import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {recipe,stages,ranges,muscleNames} from './core/frame.js';
import {frame,skeleton} from './core/frame.js';
import {styleLabels} from './core/style.js';
import {FACE_RANGES,FACE_LABELS,normalizeFace} from './cranioface.js';
import {FIT_RANGES,FIT_LABELS,normalizeFit} from './head-fit.js';
import {LABELS} from './recipe.js';

const $=id=>document.getElementById(id);
const titles=['Каркас','Объёмы','Анатомия','Мутация'];
const notes=[
  'Настройте пропорции, изгиб позвоночника и положение суставов. Здесь показаны опорные формы костей.',
  'Проверьте грудную клетку, таз и сужение конечностей к суставам до добавления мышц.',
  'Меняйте объём групп по отдельности. Включите «Слои», чтобы увидеть мышечные объёмы на каркасе. Выберите группу под моделью для изоляции.',
  'Деформации действуют только на этом этапе. Вернитесь к анатомии для сравнения исходных пропорций.'
];
const groups={anatomy:'Пропорции',posture:'Осанка и суставы',muscles:'Мышечные группы',mutations:'Деформации',bias:'Смещение брюшка мышцы',breadth:'Ширина относительно глубины',style:'Художественная форма NEO',face:'Анатомия головы H1',fit:'Анатомическая поверхность H4'};
const labels={...LABELS,...styleLabels,...FACE_LABELS,...FIT_LABELS,upperArm:'Доля плеча в длине руки',femur:'Доля бедра по высоте',clavicleLift:'Подъём плеч',thoracicBend:'Грудной изгиб',lean:'Наклон корпуса',kneeForward:'Вынос колена',elbowFlex:'Сгиб локтя, рад',ribWidth:'Ширина грудной клетки',pelvicTilt:'Смещение таза',
  pectoral:'Грудные',deltoid:'Дельты',trapezius:'Трапеции',latissimus:'Широчайшие',rectus:'Прямые живота',oblique:'Косые живота',gluteus:'Ягодичные',quadriceps:'Квадрицепсы',hamstrings:'Задняя группа бедра',calf:'Голени',forearm:'Предплечья',biceps:'Бицепсы',triceps:'Трицепсы',serratus:'Зубчатые',neck:'Шея',
  arms:'Удлинение рук',legs:'Удлинение ног',spine:'Изгиб позвоночника',fingers:'Удлинение пальцев',claws:'Когти',jaw:'Челюсть',growths:'Спинные отростки',hump:'Горб',asymmetry:'Асимметрия рук'};
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,30);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setClearColor(0x111719);
$('screen').append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);
controls.minZoom=.42;controls.maxZoom=9;
scene.add(new T.HemisphereLight(0xe4efff,0x535360,1.3));
for(const [x,y,z,p] of [[-4,6,3,2.7],[4,2,-3,3],[2,1,4,.65]]){
  const light=new T.DirectionalLight(0xfff6ea,p);light.position.set(x,y,z);scene.add(light);
}
const body=new T.Group(),overlay=new T.Group(),clay=new T.MeshStandardMaterial({color:0xbcb9b1,roughness:.92});
scene.add(body,overlay);
let cfg=recipe({stage:'skeleton'}),current,worker,box=new T.Box3(),angle=0;
let brushStart=null,undoRecipe=null;
const draw=()=>renderer.render(scene,camera);
controls.addEventListener('change',draw);
function resize(){
  const {clientWidth:w,clientHeight:h}=$('screen');
  if(!w||!h||box.isEmpty())return;
  const span=box.getSize(new T.Vector3()),v=Math.max(span.y,Math.hypot(span.x,span.z)*h/w)*.55;
  Object.assign(camera,{top:v,bottom:-v,left:-v*w/h,right:v*w/h});
  camera.updateProjectionMatrix();renderer.setSize(w,h);draw();
}
new ResizeObserver(resize).observe($('screen'));
function view(a){
  angle=a;const c=box.getCenter(new T.Vector3());
  camera.position.set(c.x+6*Math.sin(a),c.y,c.z+6*Math.cos(a));
  camera.zoom=1;controls.target.copy(c);controls.update();resize();
}
function empty(group){
  for(const s of [...group.children]){
    group.remove(s);s.geometry.dispose();if(s.material!==clay)s.material.dispose();
  }
}
function annotate(){
  if(!current)return;
  empty(overlay);
  body.visible=!($('isolate').checked&&current.muscles.length);
  if(!body.visible){
    const boneMaterial=new T.MeshStandardMaterial({color:0xbab7ac});
    for(const s of skeleton(frame(current.recipe))){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(s.positions,3));geo.setIndex(s.indices);
      geo.computeVertexNormals();overlay.add(new T.Mesh(geo,boneMaterial));
    }
    const selected=current.muscles.filter(m=>!$('focus').value||m.group===$('focus').value);
    for(const m of selected){
      const o=new T.Vector3(...m.origin),b=new T.Vector3(...m.insertion);
      const axis=b.clone().sub(o).normalize(),u=new T.Vector3(axis.y,-axis.x,0).normalize(),v=axis.clone().cross(u);
      const mid=o.clone().lerp(b,.5),half=o.distanceTo(b)*.5+Math.min(...m.radii)*.24;
      const geo=new T.SphereGeometry(1,28,20),attr=geo.attributes.position;
      for(let i=0;i<attr.count;i++){
        const t=attr.getY(i),f=1+t*m.bias;
        const q=mid.clone().addScaledVector(axis,t*half).addScaledVector(u,attr.getX(i)*m.radii[0]*f)
          .addScaledVector(v,-attr.getZ(i)*m.radii[1]*f);
        attr.setXYZ(i,q.x,q.y,q.z);
      }
      geo.computeVertexNormals();
      overlay.add(new T.Mesh(geo,new T.MeshStandardMaterial({color:0xab604e})));
    }
  }
  function add(points,color,dots=false){
    const g=new T.BufferGeometry().setFromPoints(points.map(q=>new T.Vector3(...q)));
    const o={color,depthTest:false,depthWrite:false,transparent:true};
    const obj=dots?new T.Points(g,new T.PointsMaterial({...o,size:5,sizeAttenuation:false})):new T.Line(g,new T.LineBasicMaterial(o));
    obj.renderOrder=dots?2:1;overlay.add(obj);
  }
  if($('bones').checked){
    for(const b of current.bones)if(b.parent)add([current.anchors[b.parent],b.point],0x57b8a6);
    add(current.bones.map(b=>b.point),0xd2fff1,true);
  }
  if($('balance').checked&&current.support){
    const {center,hull,margin}=current.support,ground=[center[0],0,center[2]];
    add(hull.concat([hull[0]]).map(([x,z])=>[x,0,z]),0x94dac5);
    add([center,ground],margin<0?0xff7965:0xffc068);add([center,ground],0xffc068,true);
  }
  for(const m of current.muscles)if(m.group===$('focus').value){
    add([m.origin,m.insertion],0xff8e47);add([m.origin,m.insertion],0xffefd4,true);
  }
  draw();
}
function display(model){
  current=model;empty(body);
  let triangles=0;
  for(const s of model.segments){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(s.positions,3));
    geo.setIndex(new T.BufferAttribute(s.indices,1));geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,clay);mesh.name=s.name;body.add(mesh);triangles+=s.indices.length/3;
  }
  box.setFromObject(body);view(angle);annotate();
  $('warning').textContent=model.warnings.join('\n');
  const mm=q=>Math.round(q*1000)+' мм';
  $('info').textContent=triangles.toLocaleString('ru')+' трис\n'+mm(box.max.y-box.min.y)+(model.support?'\nОпора '+mm(model.support.margin):'');
  $('stats').innerText=model.guides.map(g=>g.side+' • плечо '+mm(g.upper)+' / предплечье '+mm(g.lower)+'\nбедро '+mm(g.thigh)+' / голень '+mm(g.shin)).join('\n')+
    '\nЦепей мышц '+model.muscles.length+'\nОпора показывает расстояние от проекции центра объёма до края опорного контура. Плотность условно равномерная.';
  $('working').textContent='';$('export').disabled=false;$('apply').disabled=false;
  $('sculpt-count').textContent=(cfg.sculpt?.length??0)+' / 48'+(model.sculptReport?' · '+model.sculptReport.movedVertices+' вершин':'');
  document.body.dataset.ready=cfg.stage;
}
function dirty(){
  if($('apply').disabled){worker?.terminate();worker=null;}
  delete document.body.dataset.ready;
  $('working').textContent='Параметры изменены. Перестройте модель.';$('export').disabled=true;$('apply').disabled=false;
}
function rebuild(){
  if(!worker)worker=new Worker('./core-worker.js',{type:'module'});
  delete document.body.dataset.ready;
  $('export').disabled=$('apply').disabled=true;
  $('working').textContent='Строим геометрию…';$('warning').textContent='';
  const fail=msg=>{if(undoRecipe){cfg=undoRecipe;undoRecipe=null;settings();rebuild();$('sculpt-note').textContent=msg;return;}dirty();$('working').textContent='Сборка остановлена';$('warning').textContent=msg;};
  worker.onmessage=({data})=>{if(data.error)fail(data.error);else{undoRecipe=null;display(data.model);}};
  worker.onerror=e=>fail(e.message||'Ошибка загрузки модуля');
  worker.postMessage(cfg);
}
function settings(){
  const step=stages.indexOf(cfg.stage);
  $('title').textContent=titles[step];$('desc').textContent=notes[step];$('grid').value=cfg.resolution;
  $('grid').disabled=$('balance').disabled=!step;$('focus').disabled=$('isolate').disabled=step<2;
  for(const [i,b] of [...$('steps').children].entries())b.setAttribute('aria-pressed',i===step);
  $('sculpt-panel').hidden=step<2;
  if(step<2){$('brush-on').checked=false;controls.enabled=true;}
  $('settings').replaceChildren();
  for(const [group,params] of Object.entries({...ranges,face:FACE_RANGES,fit:FIT_RANGES})){
    if(['muscles','bias','breadth','style','face','fit'].includes(group)&&step<2||group==='mutations'&&step<3)continue;
    if(group==='face')cfg.face=normalizeFace(cfg.face);
    if(group==='fit')cfg.fit=normalizeFit(cfg.fit);
    const d=document.createElement('details');d.open=group===['posture','anatomy','muscles','mutations'][step];
    d.innerHTML='<summary>'+groups[group]+'</summary>';
    for(const [key,[lo,hi]] of Object.entries(params)){
      const line=document.createElement('label');line.className='param';
      line.innerHTML=(group==='anatomy'?LABELS[key]:labels[key])+'<output></output><input type="range">';
      const input=line.lastChild,o=line.querySelector('output');
      Object.assign(input,{min:lo,max:hi,step:['face','fit'].includes(group)&&key==='enabled'?1:.001,value:cfg[group][key],id:group+'-'+key});
      o.value=input.value;
      input.oninput=()=>{cfg[group][key]=+input.value;o.value=input.value;dirty();};
      d.append(line);
    }
    $('settings').append(d);
  }
}
for(const [i,stage] of stages.entries()){
  const b=document.createElement('button');b.innerHTML='<b>0'+(i+1)+'</b>'+titles[i];b.id=stage;
  b.onclick=()=>{if($('apply').disabled)dirty();cfg.stage=stage;settings();rebuild();};$('steps').append(b);
}
$('focus').add(new Option('Крепления мышц',''));
for(const k of muscleNames)$('focus').add(new Option(labels[k],k));
for(const k of ['bones','balance','focus','isolate'])$(k).onchange=annotate;
$('front').onclick=()=>view(0);$('side').onclick=()=>view(Math.PI/2);$('back').onclick=()=>view(Math.PI);
$('grid').onchange=()=>{cfg.resolution=+$('grid').value;dirty();};
$('apply').onclick=rebuild;
$('reset').onclick=()=>{cfg=recipe({stage:cfg.stage});dirty();settings();rebuild();};
function save(data,ext){
  const a=document.createElement('a');a.download='neo-'+cfg.stage+'.'+ext;
  a.href=URL.createObjectURL(new Blob([data]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
$('save').onclick=()=>save(JSON.stringify(cfg,null,2),'json');
$('load').onchange=async e=>{
  try{
    const file=e.target.files[0];if(!file||file.size>65536)throw Error('Нужен JSON до 64 КиБ');
    cfg=recipe(JSON.parse(await file.text()));dirty();settings();rebuild();
  }catch(err){$('warning').textContent=err.message;}finally{e.target.value='';}
};
$('shot').onclick=()=>{if(!document.body.dataset.ready)return;draw();renderer.domElement.toBlob(b=>save(b,'png'));};
$('export').onclick=async()=>{
  const snapshot=current;
  try{
    const data=await new GLTFExporter().parseAsync(body,{binary:true,onlyVisible:false});
    if(current===snapshot&&document.body.dataset.ready)save(data,'glb');
  }catch(e){$('warning').textContent=e.message;}
};
// Click-based sculpting, independent from OrbitControls. Each stamp is saved in
// the same recipe consumed by worker and native A6 exporter.
$('brush-on').onchange=()=>{controls.enabled=!$('brush-on').checked;$('sculpt-note').textContent=$('brush-on').checked?'Коснитесь поверхности. Выключите кисть для вращения.':'';};
const canvas=renderer.domElement;
canvas.addEventListener('pointerdown',e=>{if($('brush-on').checked)brushStart=[e.clientX,e.clientY];});
canvas.addEventListener('pointercancel',()=>brushStart=null);
canvas.addEventListener('pointerup',e=>{
 if(!$('brush-on').checked||!brushStart)return;
 const start=brushStart;brushStart=null;
 if(Math.hypot(e.clientX-start[0],e.clientY-start[1])>9||!document.body.dataset.ready||!body.visible)return;
 const r=canvas.getBoundingClientRect(),ndc=new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
 const ray=new T.Raycaster();ray.setFromCamera(ndc,camera);
 const hit=ray.intersectObjects(body.children,false)[0];
 if(!hit||!hit.face)return;
 if((cfg.sculpt?.length??0)>=48){$('sculpt-note').textContent='Лимит 48 операций';return;}
 const mode=$('brush-mode').value;
 const strength=Number($('brush-strength').value)/100*(mode==='carve'?-1:1);
 const direction=hit.normal?.clone().transformDirection(hit.object.matrixWorld)??hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
 const stroke={mode:mode==='carve'?'draw':mode,center:hit.point.toArray(),direction:direction.normalize().toArray(),radius:Number($('brush-radius').value)/1000,strength,mirror:$('brush-mirror').checked};
 undoRecipe=structuredClone(cfg);cfg=recipe({...cfg,sculpt:[...(cfg.sculpt??[]),stroke]});
 $('sculpt-note').textContent='';rebuild();
});
$('brush-undo').onclick=()=>{if(!document.body.dataset.ready||!cfg.sculpt?.length)return;cfg.sculpt.pop();rebuild();};
$('brush-clear').onclick=()=>{if(!document.body.dataset.ready)return;cfg.sculpt=[];rebuild();};
settings();rebuild();
