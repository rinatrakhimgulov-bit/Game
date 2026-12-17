const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict')
const [client,source,previous]=process.argv.slice(2)
global.matchMedia=()=>({matches:false})
global.self=global.window=global;global.navigator ||= {userAgent:"node"}
global.document={body:{dataset:{}},querySelector(){return null},createElement(){return {getContext(){return {createRadialGradient(){return {addColorStop(){}}},fillRect(){}}}}}}
global.Image=class {set src(s){this.width=this.height=1;queueMicrotask(()=>this.onload())}}
global.createImageBitmap=async()=>({width:1,height:1,close(){}})
global.ProgressEvent=class{}
const code=f=>fs.readFileSync(f,'utf8').replace('window.Astra={','window.test={fa,r8Load,xr,yr,L,g71WorldX};window.Astra={')
function init(c){eval(c);return global.test}
const old=init(code(path.join(client,'astra.js'))),next=init(code(source)), prior=init(code(previous));
async function actor(eng,eid=null){
 const set=eid===null?eng.xr({sex:'male',equipment:{weapon:'basicBlade'}}):eng.yr(eid)
 async function load(p){const b=fs.readFileSync(path.join(client,p));return new eng.fa().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')}
 const f=await eng.r8Load({loadAsync:load},set.spec)
 return (await f.prepare(set))()
}

const at=(actor,n,V)=>actor.root.getObjectByName(n).getWorldPosition(new V())
function matrices(a,names){
 a.root.updateMatrixWorld(true);return names.flatMap(n=>a.root.getObjectByName(n).matrixWorld.toArray())
}
const lower=['pelvis','thigh_l','calf_l','foot_l','ball_l','thigh_r','calf_r','foot_r','ball_r'];
const degrees=(a,b)=>a.angleTo(b)*180/Math.PI;
;(async()=>{
 const V=next.L, [hero,foe,oldHero,oldFoe]=await Promise.all([actor(next),actor(next,'scavenger'),actor(old),actor(old,'scavenger')])
 for(const hybrid of [null,-1.47]){
  hero.pose(0,true,null,0,.37,null,hybrid)
  const ready=matrices(hero,lower);const root=hero.anchor().clone()
  const atH=n=>at(hero,n,V);
  const readyWrist=atH('hand_r').x,readyChest=atH('spine_03').x;
  const c=.37;let n=0;
  for(const direction of ['up','center','down'])for(const hit of [true,false]){
   const e={kind:'attack',actor:'hero',target:'enemy',direction,hit,hp:{hero:55,enemy:100}};
   for(let i=0;i<=60;i++){
    const t=i/60;
    hero.pose(t,true,e,t,c,null,hybrid);
    const m=matrices(hero,lower);A(m.every((v,k)=>Math.abs(v-ready[k])<1e-7),'legs and hips must not translate or rotate during own attack');
    A(hero.anchor().distanceTo(root)<1e-7,'root fixed');
    foe.pose(t,true,e,t,c);oldFoe.pose(t,true,e,t,c);
    A(foe.anchor().distanceTo(oldFoe.anchor())<1e-7,'foe movement unchanged');
    n++;
   }
   hero.pose(0,true,e,c,c,null,hybrid);
   A(atH('spine_03').x-readyChest>.055,'chest comes forward at impact');
   A(atH('hand_r').x-readyWrist>.45,'strike arm moves forward');
  }
  hero.pose(0,true,null,0,c,null,hybrid);
  const heading=s=>atH('ball_'+s).sub(atH('foot_'+s)).setY(0).normalize();
  const outward=s=>{const hip=atH('thigh_'+s),knee=atH('calf_'+s),foot=atH('foot_'+s);
   const axis=hip.clone().sub(foot);const radial=knee.clone().sub(foot);
   radial.addScaledVector(axis,-radial.dot(axis)/axis.lengthSq()).setY(0).normalize();return radial;
  }
  const both=['l','r'].map(s=>degrees(heading(s),outward(s)));
  const knee=['l','r'].map(s=>degrees(atH('thigh_'+s).sub(atH('calf_'+s)),atH('foot_'+s).sub(atH('calf_'+s))));
  console.log({hybrid,poses:n,bootKneeDiff:both,knee});
  A(both.every(x=>x<28),'knee bend follows its own toe direction');
  A(knee[0]>138&&knee[0]<172&&knee[1]>148&&knee[1]<176,'standing guard, soft knees')
 }
 hero.pose(.2,false);oldHero.pose(.2,false);A.deepEqual(matrices(hero,lower),matrices(oldHero,lower))
 console.log('PASS anchored stance, minimum torso and wrist reach, unchanged profile and enemy position')
})().catch(err=>{console.error(err.stack);process.exit(1)});
