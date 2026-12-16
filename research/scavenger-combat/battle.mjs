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

const loader=new GLTFLoader();
const [enemy,hero]=await Promise.all([loader.loadAsync('./scavenger.glb'),loader.loadAsync('./hero.glb')]);
const eg=new THREE.Group(),hg=new THREE.Group();eg.add(enemy.scene);hg.add(hero.scene);scene.add(eg,hg);
eg.rotation.y=Math.PI;hg.rotation.y=Math.PI/2;
for(const g of [eg,hg])g.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false;}});
const hs=shadow.clone();shadow.position.x=1;hs.position.x=-1;scene.add(hs);
const mixer=new THREE.AnimationMixer(enemy.scene),actions=Object.fromEntries(enemy.animations.map(c=>[c.name,mixer.clipAction(c)]));let current;
function monster(n){let a=actions[n];if(!a)return;if(current)current.stop();a.reset().setEffectiveWeight(1).setLoop(n==='Idle'?THREE.LoopRepeat:THREE.LoopOnce,Infinity);a.clampWhenFinished=n!=='Idle';a.play();current=a}
const bones={};hero.scene.traverse(o=>{if(o.isBone)bones[o.name]=o});const rest=Object.fromEntries(Object.entries(bones).map(([k,o])=>[k,o.quaternion.clone()]));
function aimBone(name,v){let b=bones[name];if(!b)return;b.updateWorldMatrix(true,false);const q=b.getWorldQuaternion(new THREE.Quaternion()),old=new THREE.Vector3(0,1,0).applyQuaternion(q),target=new THREE.Vector3(...v).normalize().applyQuaternion(hg.quaternion),dq=new THREE.Quaternion().setFromUnitVectors(old,target),parent=b.parent.getWorldQuaternion(new THREE.Quaternion());b.quaternion.copy(parent.invert().multiply(dq.multiply(q)));b.updateWorldMatrix(true,true)}
function heroPose(mode,p,z){for(const [k,q] of Object.entries(rest))bones[k].quaternion.copy(q);hg.updateWorldMatrix(true,true);const a=mode==='hero'?Math.sin(Math.PI*p):0,hit=mode==='hit'?Math.sin(Math.PI*p):0,high=[.38,.03,-.52][z]??0;aimBone('upperarm_l',[.34,-.75,.48]);aimBone('lowerarm_l',[-.27,.55,.80]);aimBone('upperarm_r',[-.32*(1-a),-.72*(1-a)+high*a,.48+.58*a]);aimBone('lowerarm_r',[.30*(1-a),.40*(1-a)+high*a,.82+a*.18]);if(mode==='dead'){hg.rotation.z=-Math.PI*.48;hg.position.y=.36;return}hg.rotation.z=hit*.12;hg.position.y=.015}
let H=100,M=100,phase='choose',timer=0,zone=1,turn=0,hitDone=false,outcome=null,manual=false;const log=$('#battleLog'),status=$('#status'),names=['верх','центр','низ'],buttons=[...document.querySelectorAll('[data-hit]')];
function hud(){$('#heroHP').textContent=H+' / 100';$('#heroBar').style.width=H+'%';$('#hptext').textContent=M+' / 100';$('#hpbar').style.width=M+'%';buttons.forEach(b=>b.disabled=phase!=='choose');status.textContent=outcome||({choose:'Твой ход',hero:'Атака героя',enemy:'Ответ Падальщика',wait:'Следующий ход'}[phase]||'Бой')}
function start(z){if(phase!=='choose'||outcome)return;zone=z;turn++;phase='hero';timer=0;hitDone=false;log.textContent='Атака: '+names[z];hud()}
buttons.forEach(b=>b.onclick=()=>start(Number(b.dataset.hit)));$('#reset').onclick=reset;
function reset(){H=M=100;phase='choose';timer=turn=0;hitDone=false;outcome=null;hg.rotation.set(0,Math.PI/2,0);hg.position.set(-1,.015,0);eg.position.set(1,.015,0);monster('Idle');heroPose('idle',0,1);log.textContent='Выбери направление атаки';hud()}
function advance(dt){timer+=dt;mixer.update(dt);if(phase==='hero'){const p=Math.min(timer/.85,1);hg.position.x=-1+Math.sin(Math.PI*p)*.58;heroPose('hero',p,zone);
if(p>=.48&&!hitDone){hitDone=true;const guarded=(turn+1)%3,damage=zone===guarded?9:zone===1?22:26;M=Math.max(0,M-damage);monster(M?'HitReact':'Death');log.textContent=(zone===guarded?'Защита врага. ':'')+'Падальщик −'+damage+' HP';hud()}
if(p>=1){hg.position.x=-1;heroPose('idle',0,zone);if(M===0){phase='done';outcome='Победа';log.textContent='Падальщик повержен';hud()}else{phase='wait';timer=0;hitDone=false;hud()}}}
else if(phase==='wait'&&timer>=.35){phase='enemy';timer=0;hitDone=false;monster(turn%3===0?'HeavyAttack':'ClawAttack');log.textContent='Падальщик атакует';hud()}
else if(phase==='enemy'){const p=Math.min(timer/1.2,1);eg.position.x=1-Math.sin(Math.PI*p)*.53;heroPose(p>.35&&p<.9?'hit':'idle',Math.max(0,(p-.35)/.55),zone);if(p>=.48&&!hitDone){hitDone=true;const dmg=turn%3===0?19:13;H=Math.max(0,H-dmg);log.textContent='Выживший −'+dmg+' HP';hud()}if(p>=1){eg.position.x=1;monster('Idle');if(H===0){phase='done';outcome='Поражение';heroPose('dead',1,zone)}else{phase='choose';heroPose('idle',0,zone)}timer=0;hud()}}
if(phase==='choose')heroPose('idle',0,1);shadow.position.x=eg.position.x;hs.position.x=hg.position.x;renderer.render(scene,camera)}
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.position.set(.1,1.30,Math.max(4.0,4.7/(w/h)));camera.lookAt(0,.92,0);camera.updateProjectionMatrix()};new ResizeObserver(resize).observe(canvas);resize();reset();
window.__battle={ready:true,start,reset,step:advance,manual:()=>manual=true,state:()=>({hero:H,enemy:M,phase,turn,outcome,heroBones:Object.keys(bones).length,enemyClips:Object.keys(actions)})};$('#loading').hidden=true;const clock=new THREE.Clock();renderer.setAnimationLoop(()=>{const dt=Math.min(.05,clock.getDelta());if(!manual)advance(dt)});
