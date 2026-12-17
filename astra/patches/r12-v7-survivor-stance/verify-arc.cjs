const fs=require('fs'),assert=require('node:assert/strict'),path=require('path')
const root=process.argv[2]||'v7';
global.matchMedia=()=>({matches:false})
global.self=global.window=global;global.navigator ||= {userAgent:"node"}
global.document={body:{dataset:{}},querySelector(){return null},createElement(){return {getContext(){return {createRadialGradient(){return {addColorStop(){}}},fillRect(){}}}}}}
global.Image=class { set src(s){this.height=1;this.width=1;queueMicrotask(()=>this.onload())} }
global.createImageBitmap=async blob=>({width:1,height:1,close(){}})
global.ProgressEvent=class{}
const code=fs.readFileSync(root+'/astra.js','utf8').replace('window.Astra={','window.test={strikeLine,g71MotionX,g71Keys,g71WorldX,Hn,fa,r8Load,xr,yr,L};window.Astra={')
eval(code)
let {fa,r8Load,xr,yr,L,g71MotionX,g71WorldX}=global.test
async function load(spec){
 const raw=fs.readFileSync(root+'/'+spec.model),reader=new fa()
 const result=await r8Load({loadAsync:()=>reader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),'')},spec)
 return (await result.prepare())()
}
const mk=()=>({style:{},children:[],attrs:{},appendChild(o){this.children.push(o);o.isConnected=true},setAttribute(k,v){this.attrs[k]=String(v)}})
document.createElementNS=()=>mk()
function bounds(actor){actor.root.updateMatrixWorld(true);let lo=new L(Infinity,Infinity,Infinity),hi=new L(-Infinity,-Infinity,-Infinity);let meshes=0
 actor.root.traverse(m=>{if(!m.isSkinnedMesh)return;meshes++;m.skeleton.update();const a=m.geometry.attributes.position,v=new L();for(let i=0;i<a.count;i++){m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);lo.min(v);hi.max(v)}});assert(meshes);assert([...lo.toArray(),...hi.toArray()].every(Number.isFinite));return {lo,hi}}
;(async()=>{
 const hero=await load(xr({sex:'male',equipment:{}}).spec),foe=await load(yr('scavenger').spec)
 const c=.37;let n=0
 for(const side of ['hero','enemy'])for(const direction of ['up','center','down'])for(const hit of [true,false]){
  const e={kind:'attack',actor:side,target:side==='hero'?'enemy':'hero',direction,hit,hp:{hero:55,enemy:100},enemyId:'scavenger'}
  const a=side==='hero'?hero:foe,b=side==='hero'?foe:hero
  for(const t of [0,c*.45,c,.55,.88,1]){
   hero.pose(0,true,e,t,c);foe.pose(0,true,e,t,c)
   const gap=Math.abs(hero.anchor().x-foe.anchor().x)
   assert(gap>.75, 'fighters too close')
   assert(Math.abs(hero.anchor().x-g71WorldX('hero',side==='hero'?null:e,t,c))<1e-6)
   assert(Math.abs(foe.anchor().x-g71WorldX('enemy',e,t,c))<1e-6)
   if(t===0||t===1)assert(Math.abs(gap-2.34)<1e-6)
   if(t===c){assert(Math.abs(a.anchor().x-g71WorldX(side,side==='hero'?null:e,c,c))<1e-6);assert(side==='hero'?(hit?Math.abs(gap-2.34)<1e-6:gap>=2.34):gap<1.35);if(hit){
    const ha=bounds(hero),fa=bounds(foe)
    console.log(side,direction,'gap',gap.toFixed(2),'X bounds hero',ha.lo.x.toFixed(2),ha.hi.x.toFixed(2),'foe',fa.lo.x.toFixed(2),fa.hi.x.toFixed(2))
   }}
  }
  for(const [w,h] of [[1140,700],[390,690]]){
   const host=mk();host.clientWidth=w;host.clientHeight=h;
   const aspect=w/h,span=Math.max(2.72,4.2/aspect),top=span*(aspect>1?.82:.69);
   const cam=new test.Hn(-span*aspect/2,span*aspect/2,top,top-span,.1,25)
   cam.position.set(0,.94,9);cam.lookAt(0,0,0);cam.updateProjectionMatrix()
   function frame(t){hero.pose(0,true,e,t,c);foe.pose(0,true,e,t,c);test.strikeLine(host,cam,hero,foe,e,t,c,now=t*760,false)}
   frame(.2);assert(!host.children.length)
   frame(c);if(!hit){assert(!host.children.length);continue}
   const svg=host.children[0],group=svg.children[0],arc=group.children[0]
   assert.equal(svg.style.display,'block');assert.equal(arc.attrs.stroke,side==='hero'?'#86f5eb':'#ff9679')
   assert.equal(arc.attrs['stroke-width'],'5');assert.equal(arc.attrs.opacity,'1')
   assert(!/NaN|undefined/.test(JSON.stringify([group.attrs,arc.attrs])))
   assert(arc.attrs.d.includes(' Q'))
   if(side==='hero'){
    const [start,,cx,,end]=arc.attrs.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    assert(end>start&&cx>start&&cx<end);
    const wrist=hero.focus('hand_r');
    wrist.y=direction==='up'?1.54:direction==='down'?.70:1.13;
    wrist.project(cam);
    const unit=1.17/180,scale=800*unit/(cam.right-cam.left);
    assert(Math.abs(start*scale-(1+wrist.x)*400)<1e-6,'blue arc starts at strike hand');
   }
   frame(.55);assert(+arc.attrs.opacity<1&&+arc.attrs.opacity>0)
   frame(.89);assert.equal(arc.attrs.opacity,'0');assert.equal(svg.style.display,'none')
   n++
  }
 }
 console.log('PASS: planted hero and original enemy approach/retreat, all directions, hero/enemy, hits/misses, reference arc on two viewport sizes;',n,'hit effects.')
})().catch(err=>{console.error(err.stack);process.exit(1)})
