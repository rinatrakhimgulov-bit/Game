// Motion baseline audit: sample actual authored clips; no runtime/asset changes.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AnimationMixer,Vector3,LoopOnce,PropertyBinding} from 'three';
const config=JSON.parse(await readFile('assets/catalog.json','utf8'));
const sockets=JSON.parse(await readFile('assets/equipment/sockets.json','utf8'));
const read=async p=>{const b=await readFile(p);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const round=x=>Math.round(x*100000)/100000;
const report={schema:1,samplesPerClip:121,actors:{}};
for(const [id,spec] of Object.entries({...config.heroes,...config.enemies})){
 const [{scene},{animations}]=await Promise.all([read(spec.model),read(spec.motion)]);
 const anatomy=spec.rig==='creature_v2'&&spec.anatomy;
 const supports=anatomy?anatomy.support:['foot_r','foot_l'],hand=anatomy?anatomy.strike:'hand_r';
 const bones=[];scene.traverse(n=>{if(n.isBone)bones.push(n);});
 const required=[...supports,hand,...(spec.socket?[sockets[spec.socket].bone]:[])];
 for(const name of required)assert(scene.getObjectByName(name),id+' missing '+name);
 const point=name=>scene.getObjectByName(name).getWorldPosition(new Vector3());
 const rest=supports.map(name=>point(name));
 const mixer=new AnimationMixer(scene);
 const rows=[];
 for(const clip of animations){
  const missingTracks=clip.tracks.filter(t=>{const p=PropertyBinding.parseTrackName(t.name);return p.nodeName&&!scene.getObjectByName(p.nodeName);}).map(t=>t.name);
  assert(!missingTracks.length,id+'/'+clip.name+' unbound tracks '+missingTracks.join(','));
  const action=mixer.clipAction(clip);action.reset();action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;action.weight=1;
  let feet=supports.map(()=>({minY:Infinity,maxY:-Infinity,maxHorizontal:0,maxStep:0})),handBounds={minY:Infinity,maxY:-Infinity,maxStep:0};
  let previousFeet=null,previousHand=null,first=null,last=null;
  for(let i=0;i<=120;i++){
   action.time=clip.duration*i/120;mixer.update(0);scene.updateMatrixWorld(true);
   const p=supports.map(point),h=point(hand);
   assert([...p,h].every(v=>[v.x,v.y,v.z].every(Number.isFinite)),id+'/'+clip.name+' invalid world position');
   const q=bones.map(b=>b.quaternion.clone());
   assert(q.every(v=>[v.x,v.y,v.z,v.w].every(Number.isFinite)),id+'/'+clip.name+' invalid quaternion');
   if(i===0)first=q;if(i===120)last=q;
   for(let j=0;j<p.length;j++){
    const f=feet[j],d=p[j].y-rest[j].y;f.minY=Math.min(f.minY,d);f.maxY=Math.max(f.maxY,d);
    f.maxHorizontal=Math.max(f.maxHorizontal,Math.hypot(p[j].x-rest[j].x,p[j].z-rest[j].z));
    if(previousFeet)f.maxStep=Math.max(f.maxStep,p[j].distanceTo(previousFeet[j]));
   }
   handBounds.minY=Math.min(handBounds.minY,h.y);handBounds.maxY=Math.max(handBounds.maxY,h.y);
   if(previousHand)handBounds.maxStep=Math.max(handBounds.maxStep,h.distanceTo(previousHand));
   previousFeet=p;previousHand=h;
  }
  const maxLoopAngleDeg=Math.max(...first.map((q,i)=>q.angleTo(last[i])*180/Math.PI));
  const row={clip:clip.name,duration:round(clip.duration),tracks:clip.tracks.length,feet:Object.fromEntries(supports.map((name,i)=>[name,Object.fromEntries(Object.entries(feet[i]).map(([k,v])=>[k,round(v)]))])),hand:Object.fromEntries(Object.entries(handBounds).map(([k,v])=>[k,round(v)])),endpointMaxBoneAngleDeg:round(maxLoopAngleDeg)};
  rows.push(row);action.stop();mixer.update(0);
 }
 report.actors[id]={rig:spec.rig,bones:bones.length,supports,hand,socket:spec.socket?sockets[spec.socket]:null,clips:rows};
 console.log(id,bones.length,'bones;',rows.length,'clips;',rows.map(r=>r.clip).join(', '));
 for(const r of rows.filter(r=>/^(Guard|Stand|High|Mid|Low)/.test(r.clip)))console.log(r.clip,JSON.stringify(r.feet),'endpoint angle',r.endpointMaxBoneAngleDeg);
 mixer.stopAllAction();mixer.uncacheRoot(scene);
}
await mkdir('../review/motion-baseline',{recursive:true});await writeFile('../review/motion-baseline/report.json',JSON.stringify(report,null,2));
console.log('Sampled',Object.values(report.actors).reduce((n,a)=>n+a.clips.length,0),'clips.');
