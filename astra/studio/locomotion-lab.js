import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createLocomotion,blendJointRotation} from './locomotion-core.mjs';
import {bindLocomotionLeg} from './locomotion-rig.mjs';

const $=id=>document.getElementById('loc-'+id), rad=x=>x*Math.PI/180;
const scene=new T.Scene();scene.background=new T.Color('#141f2b');
const camera=new T.PerspectiveCamera(42,1,.05,60);
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));$('view').append(renderer.domElement);
const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;
camera.position.set(3.2,2.25,4.2);orbit.target.set(.5,.8,.55);orbit.update();
scene.add(new T.HemisphereLight(0xf1f6ff,0x535f70,2.2));
const key=new T.DirectionalLight(0xffffff,2.4);key.position.set(3,5,4);scene.add(key);
scene.add(new T.GridHelper(14,56,0x7794a7,0x384f60));
const color=x=>new T.MeshStandardMaterial({color:x,roughness:.7});
const steel=color(0x899eaf),blue=color(0x57cbbd),red=color(0xdfad66),plant=color(0x57dc9c),swing=color(0xf1c277);
const root=new T.Group();scene.add(root);
function mesh(geometry,material,parent,x,y,z){
 const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;
}
function limb(parent,length,radius,material){return mesh(new T.CapsuleGeometry(radius,length-2*radius,5,10),material,parent,0,-length*.5,0);}
function joint(parent,x,y,z){const b=new T.Bone();b.position.set(x,y,z);parent.add(b);return b;}
const torso=mesh(new T.CapsuleGeometry(.16,.27,7,12),steel,root,0,1.08,0);
const neck=joint(root,0,1.37,0);
mesh(new T.SphereGeometry(.115,24,16),steel,neck,0,.10,0).scale.set(.85,1.05,.87);
mesh(new T.BoxGeometry(.115,.033,.026),blue,neck,0,.116,.095);
const glance=joint(neck,0,.115,0);
mesh(new T.SphereGeometry(.018,12,8),red,glance,0,0,.13);
const upperArms=[-1,1].map(side=>{const b=joint(root,side*.205,1.29,0);limb(b,.29,.037,steel);limb(joint(b,0,-.29,0),.24,.032,steel);return b;});
const legs=[-1,1].map(side=>{
 const thigh=joint(root,side*.12,.82,0),knee=joint(thigh,0,-.455,0),ankle=joint(knee,0,-.465,0);
 const m=side<0?blue:red;limb(thigh,.455,.048,m);limb(knee,.465,.038,m);
 mesh(new T.BoxGeometry(.105,.07,.235),m,ankle,0,-.035,.04);
 const ring=mesh(new T.RingGeometry(.067,.093,32),plant,scene,0,.002,0);ring.material.side=T.DoubleSide;ring.rotation.x=-Math.PI/2;
 return {rig:bindLocomotionLeg(thigh,knee,ankle),ring};
});
const Q=new T.Quaternion(),X=new T.Vector3(1,0,0),rest=Q.clone();let controller=createLocomotion(),demo=false,demoTime=0,last=null,maximumMiss=0,maximumSlide=0,stepCount=0,oldFeet=null,poll=0,previousState='',done=false;
const words={idle:'стойка',accelerating:'разгон',moving:'шаг',braking:'торможение',turning:'поворот',settling:'перенос стопы'};
function reset(){controller=createLocomotion();demoTime=0;last=null;maximumMiss=0;maximumSlide=0;stepCount=0;oldFeet=null;poll=0;done=false;previousState='';}
$('demo').onclick=()=>{reset();demo=true;$('demo').setAttribute('aria-pressed','true');};
$('reset').onclick=()=>{reset();demo=false;$('demo').setAttribute('aria-pressed','false');for(const id of ['speed','yaw','arms'])$(id).value=0;};
for(const id of ['speed','yaw','look','arms'])$(id).oninput=()=>{demo=false;done=false;$('demo').setAttribute('aria-pressed','false');};
const brief=t=>{
 const heading=t<2?0:t<4.9?Math.PI/2:-.6;
 const move=t>.4&&t<4.2||t>5.8&&t<6.45?.82:0;
 return {move,heading,lookYaw:heading+.76,armLayer:t>1.3&&t<3.3?.65:0};
};
function draw(now){
 const dt=last===null?0:Math.min(.1,(now-last)/1000);last=now;
 if(demo)demoTime+=dt;
 let input=demo?brief(demoTime):{move:+$('speed').value,heading:rad(+$('yaw').value),lookYaw:rad(+$('yaw').value+ +$('look').value),armLayer:+$('arms').value};
 if(demo&&demoTime>=8){demo=false;done=true;$('demo').setAttribute('aria-pressed','false');}
 if(done)input=brief(8);
 const state=controller.update(input,dt);
 root.position.copy(state.position);root.rotation.y=state.yaw;root.updateWorldMatrix(true,true);
 const forward=new T.Vector3(Math.sin(state.yaw),0,Math.cos(state.yaw));
 const actual=[state.left,state.right].map((p,i)=>{
  const leg=legs[i],r=leg.rig.apply(p.target,forward,p.soleYaw);
  leg.ring.position.set(p.target.x,.004,p.target.z);leg.ring.material=p.planted?plant:swing;
  if(p.planted)maximumMiss=Math.max(maximumMiss,r.miss);
  if(p.planted&&oldFeet?.[i]){
   if(oldFeet[i].planted)maximumSlide=Math.max(maximumSlide,r.actual.distanceTo(oldFeet[i].actual)); else stepCount++;
  }
  return {...r,planted:p.planted};
 });
 oldFeet=actual;neck.rotation.y=state.look.headYaw;glance.rotation.y=state.look.eyesYaw;
 const swingAngles=[state.arms.left,state.arms.right];
 for(let i=0;i<2;i++)upperArms[i].quaternion.copy(blendJointRotation(rest,Q.setFromAxisAngle(X,swingAngles[i]),state.weights.walk||input.armLayer));
 if(now-poll>125||previousState!==state.state||done){
  poll=now;previousState=state.state;
  $('status').value=(done?'Прогон завершён · ':'')+words[state.state]+' · '+state.velocity.toFixed(2)+' м/с · шагов: '+stepCount;
  $('stats').value='Макс. ошибка опоры: '+(maximumMiss*1000).toFixed(2)+' мм · смещение за кадр: '+(maximumSlide*1000).toFixed(2)+' мм';
  Object.assign($('stats').dataset,{miss:maximumMiss,slide:maximumSlide,steps:stepCount,state:state.state,distance:state.position.length()});
 }
 orbit.update();renderer.render(scene,camera);
}
new ResizeObserver(()=>{
 const w=Math.max(1,$('view').clientWidth),h=Math.max(1,$('view').clientHeight);
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);
}).observe($('view'));
renderer.setAnimationLoop(draw);
