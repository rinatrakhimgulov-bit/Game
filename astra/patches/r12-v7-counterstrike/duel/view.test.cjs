const fs=require('node:fs'),vm=require('node:vm'),A=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const parts=[...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)];A.equal(parts.length,2);
let now=1000,raf,error,controls=new Map();
global.window=global;global.self=global;global.navigator||={userAgent:'test'};
global.devicePixelRatio=1;global.performance={now:()=>now};global.requestAnimationFrame=f=>{raf=f};
const mk=()=>({dataset:{},children:[],style:{},clientWidth:550,clientHeight:405,attrs:{},
 appendChild(o){this.children.push(o);o.isConnected=true},prepend(o){this.children.unshift(o);o.isConnected=true},setAttribute(k,v){this.attrs[k]=String(v)},setPointerCapture(){},
 getContext(){return {createRadialGradient(){return {addColorStop(){}}},fillRect(){}}}});
const directions=['quick','heavy','guard'].map(move=>Object.assign(mk(),{dataset:{move}}));
global.document={body:mk(),createElement:mk,createElementNS:mk,addEventListener(){},querySelectorAll:()=>directions,
 getElementById(id){if(!controls.has(id)){const a=mk();controls.set(id,a)}return controls.get(id)}};
for(const m of html.matchAll(/id="(bin-[^"]+)">([A-Za-z0-9+/=]+)<\/script>/g)) document.getElementById(m[1]).textContent=m[2];
global.Image=class {set src(s){this.width=this.height=1;queueMicrotask(()=>this.onload())}};
global.createImageBitmap=async()=>({width:1,height:1,close(){}});global.ProgressEvent=class{};

vm.runInThisContext(parts[0][1]+'\n global.stage=Stage;');
stage.E.Renderer=class{constructor(){this.domElement=mk()}setPixelRatio(){}setSize(){}render(scene,camera){scene.updateMatrixWorld(true);camera.updateMatrixWorld(true)}};
const log=console.error;console.error=(e)=>{error=e;log(e)};
vm.runInThisContext(parts[1][1]);
const wait=async()=>{for(let i=0;i<80&&!raf&&!error;i++)await new Promise(r=>setTimeout(r,20));if(error)throw error;A(raf,'asset load did not finish')};
const tick=(tt)=>{for(let i=0;i<tt;i+=10){now+=10;raf(now)}return global.__arenaState()};
const get=id=>document.getElementById(id);
(async()=>{
 await wait();A.equal(document.body.dataset.ready,'true');
 A.equal(tick(660).e,'quick');
 A.equal(tick(390).at,1180);
 A.equal(get('turn').textContent,'БЛОК СЕЙЧАС');
 directions[2].onclick();A.equal(tick(140).last,'parry');A.equal(global.__arenaState().hero,100);
 directions[1].onclick();tick(420);
 A.equal(global.__arenaState().last,'counter');A.equal(global.__arenaState().foe,86);
 A.equal(get('arena').children[1].attrs['data-strike-line'],'G7.1');
 get('pause').onclick();const n=global.__arenaState().t;
 tick(1100);A.equal(global.__arenaState().t,n);get('pause').onclick();
 get('reset').onclick();A.equal(tick(18600).winner,'enemy');
 get('reset').onclick();A.equal(global.__arenaState().hero,100);
 console.log('PASS standalone: real models decoded; live AI, readable cue, parry, counter, hit effect, pause, defeat, reset. WebGL renderer stubbed.');
})().catch(err=>{console.error(err.stack);process.exit(1)});
