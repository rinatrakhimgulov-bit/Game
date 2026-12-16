import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const $=s=>document.querySelector(s), canvas=$('#stage');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x241e1a);scene.fog=new THREE.FogExp2(0x302620,.07);
const camera=new THREE.PerspectiveCamera(36,1,.05,60);
const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.38;
scene.add(new THREE.HemisphereLight(0xffe6c6,0x443f38,1.2));
const key=new THREE.DirectionalLight(0xffd0a1,3.0);key.position.set(1,5,4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.1,far:16});key.shadow.normalBias=.018;scene.add(key);
const rim=new THREE.DirectionalLight(0xc9d7ed,1.4);rim.position.set(-4,3,-4);scene.add(rim);
let seed=144;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const tex=document.createElement('canvas');tex.width=tex.height=512;const cx=tex.getContext('2d');cx.fillStyle='#504238';cx.fillRect(0,0,512,512);
for(let i=0;i<14000;i++){let g=50+rand()*55;cx.fillStyle='rgba('+g+','+(g*.84)+','+(g*.68)+',.16)';cx.fillRect(rand()*512,rand()*512,2+rand()*7,1+rand()*4)}
for(let i=0;i<36;i++){let x=rand()*512,y=rand()*512;cx.strokeStyle='#302824';cx.lineWidth=1+rand()*2;cx.beginPath();cx.moveTo(x,y);for(let n=0;n<6;n++){x+=(rand()-.5)*68;y+=(rand()-.5)*55;cx.lineTo(x,y)}cx.stroke()}
const groundTex=new THREE.CanvasTexture(tex);groundTex.colorSpace=THREE.SRGBColorSpace;groundTex.wrapS=groundTex.wrapT=THREE.RepeatWrapping;groundTex.repeat.set(8,8);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(45,45),new THREE.MeshStandardMaterial({map:groundTex,roughness:.96}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
const stone=new THREE.MeshStandardMaterial({color:0x51483c,roughness:1});const dark=new THREE.MeshStandardMaterial({color:0x342c28,roughness:.94});
function block(x,y,z,sx,sy,sz,mat=stone){let o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;scene.add(o);return o}
for(let i=0;i<17;i++){const x=-9+i*1.1;const height=.55+rand()*2.2;block(x,height/2,-5.7,.88,height,.42,i%4===0?dark:stone);if(i%3===0){block(x,height+.15,-5.7,1.1,.3,.65,dark)}}
for(let i=0;i<35;i++){let x=(rand()-.5)*18,z=-2.5-rand()*5,sz=.15+rand()*.45;let o=block(x,sz*.25,z,sz,sz*.5,sz*.75,dark);o.rotation.y=rand()*6.28;}
const group=new THREE.Group();group.position.set(-.65,.015,0);scene.add(group);
const gltf=await new GLTFLoader().parseAsync(Uint8Array.from(atob(document.getElementById('asset').textContent.trim()),c=>c.charCodeAt(0)).buffer,'');
group.add(gltf.scene);gltf.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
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
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.position.set(3.0,1.58,4.55+(w/h<1?1.8:0));camera.lookAt(-.15,.88,0);camera.updateProjectionMatrix();}new ResizeObserver(resize).observe(canvas);resize();play('Idle');
window.__arena={clips:Object.keys(actions),bones:0,play:trigger,step:dt=>animateStep(dt),manual:()=>{manual=true},snapshot:()=>{let arr=[];gltf.scene.traverse(o=>{if(o.isBone)arr.push(...o.quaternion.toArray(),...o.position.toArray())});return arr},health:()=>hp,status:()=>status.textContent};
gltf.scene.traverse(o=>{if(o.isBone)window.__arena.bones++});window.__arena.ready=true;$('#loading').hidden=true;
renderer.setAnimationLoop(()=>{const dt=Math.min(.05,clock.getDelta());if(!manual)animateStep(dt)});
