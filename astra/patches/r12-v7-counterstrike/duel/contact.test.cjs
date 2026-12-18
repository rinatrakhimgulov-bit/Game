const fs=require('node:fs'),vm=require('node:vm'),A=require('node:assert/strict'),z=require('node:zlib');
const [file]=process.argv.slice(2);
const html=fs.readFileSync(file,'utf8');
const parts=[...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)];
let now=1000,raf,error,controls=new Map();
global.window=global;global.self=global;global.navigator||={userAgent:'test'};
global.devicePixelRatio=1;global.performance={now:()=>now};global.requestAnimationFrame=f=>{raf=f};
const mk=()=>({dataset:{},children:[],style:{},clientWidth:550,clientHeight:405,attrs:{},
 appendChild(o){this.children.push(o);o.isConnected=true},prepend(o){this.children.unshift(o);o.isConnected=true},setAttribute(k,v){this.attrs[k]=String(v)},setPointerCapture(){},
 getContext(){return {createRadialGradient(){return {addColorStop(){}}},fillRect(){}}}});
const directions=['up','center','down'].map(dir=>Object.assign(mk(),{dataset:{dir}}));
global.document={body:mk(),createElement:mk,createElementNS:mk,querySelectorAll:()=>directions,
 getElementById(id){if(!controls.has(id)){const a=mk();controls.set(id,a)}return controls.get(id)}};
for(const m of html.matchAll(/id="(bin-[^"]+)">([A-Za-z0-9+/=]+)<\/script>/g)) document.getElementById(m[1]).textContent=m[2];
global.Image=class {set src(s){this.width=this.height=1;queueMicrotask(()=>this.onload())}};
global.createImageBitmap=async()=>({width:1,height:1,close(){}});global.ProgressEvent=class{};


vm.runInThisContext(parts[0][1]+'\n global.stage=Stage;');
const {E}=stage;
const loader={loadAsync(url){const raw=z.gunzipSync(Buffer.from(document.getElementById('bin-'+url).textContent,'base64'));
 return new E.Loader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');}};
(async()=>{
 const hero=(await (await E.loadActor(loader,{model:'hero',rig:'r8human'})).prepare({prop:'blade'}))();
 const foe=(await (await E.loadActor(loader,{model:'foe',rig:'r8monster'})).prepare({}))();
 const grip=hero.root.getObjectByName('v7-survivor-weapon');
 const src=fs.readFileSync('view.js','utf8');
 const [,hx,fx,z]=src.match(/heroX=(-?[.\d]+),foeX=([.\d]+),foeZ=([.\d]+)/).map(Number);
 foe.root.position.z=z;
 const data={};
 for(const [direction,combo] of [['up',false],['center',false],['center',true]]){
  const c=.37, e={kind:'attack',actor:'hero',hit:true,combo,direction,hp:{hero:100,enemy:99}};
  hero.pose(0,true,e,c,c,undefined,hx+stage.step(c,c,combo).x);
  foe.pose(0,true,e,c,c,undefined,fx);
  hero.root.updateMatrixWorld(true);foe.root.updateMatrixWorld(true);
  const blade=grip.getObjectByName('Edge');
  const edge=Array.from({length:26},(_,i)=>blade.localToWorld(new E.Vector(0,.097+.346*i/25,0)));
  let nearest=Infinity;
  foe.root.traverse(m=>{if(!m.isSkinnedMesh)return;m.skeleton.update();const v=new E.Vector();
   for(let j=0;j<m.geometry.attributes.position.count;j++){
    m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);
    for(const pos of edge)nearest=Math.min(nearest,v.distanceTo(pos));
   }
  });
  A(nearest<.05,'blade far from opposing mesh: '+direction+' '+nearest);
  data[direction+(combo?'Counter':'')]=Math.round(nearest*1000);
 }
 console.log('PASS blade axis to closest foe mesh vertex at uncontested contact (mm):',data);
})().catch(err=>{console.error(err.stack);process.exit(1)});
