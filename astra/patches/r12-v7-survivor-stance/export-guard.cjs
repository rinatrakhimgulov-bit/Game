const fs=require('node:fs'),path=require('node:path');
const [client,source,out]=process.argv.slice(2);
global.matchMedia=()=>({matches:false});global.self=global.window=global;global.navigator||={userAgent:'node'};
global.document={body:{dataset:{}},querySelector(){return null},createElement(){return {getContext(){return {createRadialGradient(){return {addColorStop(){}}},fillRect(){}}}}}};
global.createImageBitmap=async()=>({width:1,height:1,close(){}});global.ProgressEvent=class{};
eval(fs.readFileSync(source,'utf8').replace('window.Astra={','window.test={fa,r8Load,xr};window.Astra={'));
const {fa,r8Load,xr}=test;
async function load(p){const b=fs.readFileSync(path.join(client,p));return new fa().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')}
const list=(root)=>{root.updateMatrixWorld(true);const out={};root.traverse(o=>{if(o.isBone)out[o.name]=o.matrixWorld.clone()});return out;};
(async()=>{
 const set=xr({sex:'male',equipment:{weapon:'basicBlade'}})
 const obj=await r8Load({loadAsync:load},set.spec)
 const actor=(await obj.prepare(set))();
 const rest=list(actor.root);
 const e={kind:'attack',actor:'hero',target:'enemy',direction:'center',hit:true};
 const frames={}; 
 for(let i=0;i<42;i++){
  const clock=i/12,attack=i>=20&&i<=34,phase=attack?(i-20)/14:0;
  actor.pose(clock,true,attack?e:null,phase,.37);
  const pose=list(actor.root),grip=actor.root.getObjectByName('v7-survivor-weapon');
  frames[String(i).padStart(3,'0')]={delta:Object.fromEntries(Object.keys(rest).map(n=>[n,pose[n].clone().multiply(rest[n].clone().invert()).toArray()])),grip:grip.matrixWorld.toArray(),anchor:actor.anchor().toArray()};
 }
 fs.writeFileSync(out,JSON.stringify(frames));
})().catch(e=>{console.error(e);process.exit(1)});
