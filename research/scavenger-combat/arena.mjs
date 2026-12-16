import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const $=s=>document.querySelector(s), canvas=$('#stage');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x191b1d);scene.fog=new THREE.FogExp2(0x292a2b,.082);
const camera=new THREE.PerspectiveCamera(36,1,.05,60);
const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.46;
scene.add(new THREE.HemisphereLight(0xd0d8dd,0x645343,.78));
const key=new THREE.DirectionalLight(0xffd0a1,3.8);key.position.set(2.2,4.2,3.2);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.1,far:13});key.shadow.normalBias=.009;key.shadow.bias=-.0002;key.shadow.radius=3;scene.add(key);
const rim=new THREE.DirectionalLight(0xa6c4df,2.4);rim.position.set(-3,3,-3);scene.add(rim);const fillVis=new THREE.DirectionalLight(0xa9bacd,.55);fillVis.position.set(-3,2,4);scene.add(fillVis);
let seed=144;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
// Procedural material detail, physical geometry and mobile-friendly lighting.
function surface(kind){
 const c=document.createElement('canvas');c.width=c.height=1024;
 const ctx=c.getContext('2d'),W=1024,img=ctx.createImageData(W,W),seeds=Array.from({length:64},rand);
 function noise(x,y,k){let u=x/k,v=y/k,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;const val=(p,q)=>seeds[((p*17+q*29)%64+64)%64];a=a*a*(3-2*a);b=b*b*(3-2*b);return (val(i,j)*(1-a)+val(i+1,j)*a)*(1-b)+(val(i,j+1)*(1-a)+val(i+1,j+1)*a)*b}
 for(let y=0;y<W;y++)for(let x=0;x<W;x++){let q=noise(x,y,210)*.45+noise(x,y,57)*.28+noise(x,y,13)*.17+rand()*.1,i=(y*W+x)*4,v=(kind==='stone'?47:38)+q*(kind==='stone'?68:65);img.data[i]=v*1.10;img.data[i+1]=v*.98;img.data[i+2]=v*.86;img.data[i+3]=255}ctx.putImageData(img,0,0);
 for(let i=0;i<2000;i++){let x=rand()*W,y=rand()*W,r=.5+rand()*3;ctx.fillStyle=rand()<.5?'rgba(13,13,12,.25)':'rgba(190,177,154,.15)';ctx.beginPath();ctx.ellipse(x,y,r*1.5,r,.5,0,6.283);ctx.fill()}
 if(kind==='ground'){for(let i=0;i<55;i++){let x=rand()*W,y=rand()*W;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<4;j++){x+=(rand()-.5)*140;y+=(rand()-.5)*90;ctx.lineTo(x,y)}ctx.lineWidth=.6+rand()*2.2;ctx.strokeStyle='rgba(20,18,16,.47)';ctx.stroke()}}else{for(let i=0;i<30;i++){let x=rand()*W,y=rand()*W*.55,g=ctx.createLinearGradient(x,y,x+12,y+180);g.addColorStop(0,'rgba(22,25,24,.3)');g.addColorStop(1,'rgba(22,25,24,0)');ctx.fillStyle=g;ctx.fillRect(x,y,3+rand()*14,80+rand()*240)}}
 const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;tx.wrapS=tx.wrapT=THREE.RepeatWrapping;tx.anisotropy=4;return tx;
}
const groundTex=surface('ground');groundTex.repeat.set(13,13);const stoneTex=surface('stone');
const ground=new THREE.Mesh(new THREE.PlaneGeometry(45,45),new THREE.MeshStandardMaterial({map:groundTex,bumpMap:groundTex,bumpScale:.035,roughness:.96}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
const stone=new THREE.MeshStandardMaterial({map:stoneTex,bumpMap:stoneTex,bumpScale:.028,roughness:.98,color:0x9c9587}),dark=new THREE.MeshStandardMaterial({map:stoneTex,bumpMap:stoneTex,bumpScale:.03,roughness:.94,color:0x686661});
function block(x,y,z,sx,sy,sz,mat=stone){let o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;scene.add(o);return o}
for(let col=-8;col<=8;col++){let rows=col===-1||col===0||col===1?0:2+Math.floor(rand()*3);for(let row=0;row<rows;row++){let xx=col*.88+(row%2)*.12,zz=-4.5+(rand()-.5)*.09;let o=block(xx,.26+row*.48,zz,.84,.455,.46,rand()>.8?dark:stone);o.rotation.y=(rand()-.5)*.08}}
for(let i=0;i<36;i++){let x=(rand()-.5)*14,z=-2.2-rand()*3,sz=.10+rand()*.28;let o=block(x,sz*.23,z,sz,sz*.46,sz*.75,dark);o.rotation.y=rand()*6.28;o.rotation.z=(rand()-.5)*.3}
const sc=document.createElement('canvas');sc.width=sc.height=128;const sx=sc.getContext('2d'),sg=sx.createRadialGradient(64,64,5,64,64,62);sg.addColorStop(0,'rgba(0,0,0,.42)');sg.addColorStop(.52,'rgba(0,0,0,.19)');sg.addColorStop(1,'rgba(0,0,0,0)');sx.fillStyle=sg;sx.fillRect(0,0,128,128);const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.7,1.25),new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(sc),transparent:true,opacity:.75,depthWrite:false,roughness:1}));shadow.rotation.x=-Math.PI/2;shadow.position.set(-.65,.008,0);scene.add(shadow);
const group=new THREE.Group();group.position.set(-.65,.015,0);scene.add(group);
const gltf=await new GLTFLoader().parseAsync(Uint8Array.from(atob(document.getElementById('asset').textContent.trim()),c=>c.charCodeAt(0)).buffer,'');
group.add(gltf.scene);gltf.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;o.material.envMapIntensity=.65;o.material.normalScale?.set(1.12,1.12);}});
const mixer=new THREE.AnimationMixer(gltf.scene);const actions=Object.fromEntries(gltf.animations.map(c=>[c.name,mixer.clipAction(c)]));let current=null,dead=false,manual=false,elapsed=0,damage=0;let hp=100;
const status=$('#status'),bar=$('#hpbar'),hpText=$('#hptext');const clock=new THREE.Clock();
const labels={Idle:'Боевая стойка',ClawAttack:'Удар когтями',HeavyAttack:'Тяжёлый удар',HitReact:'Получение урона',Walk:'Движение',Death:'Поражение'};
function play(name){if(!actions[name])return;if(dead&&name!=='Idle')return;const next=actions[name];if(current&&current!==next)current.fadeOut(.13);next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);next.setLoop(['Idle','Walk'].includes(name)?THREE.LoopRepeat:THREE.LoopOnce,Infinity);next.clampWhenFinished=!['Idle','Walk'].includes(name);next.fadeIn(.1).play();current=next;status.textContent=labels[name];if(name==='Death')dead=true;document.querySelectorAll('[data-act]').forEach(b=>b.classList.toggle('active',b.dataset.act===name));}
mixer.addEventListener('finished',e=>{if(e.action===current&&!dead)play('Idle')});
function setHP(v){hp=Math.max(0,Math.min(100,v));bar.style.width=hp+'%';hpText.textContent=hp+' / 100';}
function trigger(name){if(name==='HitReact'){setHP(hp-25);play(hp===0?'Death':'HitReact');}else if(name==='Death'){setHP(0);play('Death');}else play(name);}
for(const b of document.querySelectorAll('[data-act]'))b.onclick=()=>trigger(b.dataset.act);
$('#reset').onclick=()=>{dead=false;setHP(100);group.position.set(-.65,.015,0);play('Idle')};
$('#demo').onclick=()=>{dead=false;setHP(100);manual=false;elapsed=0;play('Idle');auto=true;};
let auto=false,phase=-1;function animateStep(dt){mixer.update(dt);if(auto){elapsed+=dt;const times=[0,1.2,2.6,4.1,5.4,6.6,8.2],names=['Idle','Walk','ClawAttack','HeavyAttack','HitReact','Death','Idle'];let idx=times.findLastIndex(t=>elapsed>=t);if(idx!==phase){phase=idx;if(idx===6){dead=false;setHP(100);auto=false;phase=-1;play('Idle')}else{if(idx===4)setHP(75);if(idx===5)setHP(0);play(names[idx]);}}}renderer.render(scene,camera);}
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.position.set(1.6,1.45,3.3+(w/h<1?1.1:0));camera.lookAt(-.55,.97,0);camera.updateProjectionMatrix();}new ResizeObserver(resize).observe(canvas);resize();play('Idle');setHP(100);
window.__arena={clips:Object.keys(actions),bones:0,play:trigger,step:dt=>animateStep(dt),manual:()=>{manual=true},snapshot:()=>{let arr=[];gltf.scene.traverse(o=>{if(o.isBone)arr.push(...o.quaternion.toArray(),...o.position.toArray())});return arr},health:()=>hp,status:()=>status.textContent};
gltf.scene.traverse(o=>{if(o.isBone)window.__arena.bones++});window.__arena.ready=true;$('#loading').hidden=true;
renderer.setAnimationLoop(()=>{const dt=Math.min(.05,clock.getDelta());if(!manual)animateStep(dt)});
