// A7 performance controller. Time values are elapsed milliseconds, not GPU timestamps.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const modes=Object.freeze({
  full:{fps:60,scale:1,adaptive:false},
  balanced:{fps:30,scale:.82,adaptive:false},
  low:{fps:30,scale:.60,adaptive:false},
  auto:{fps:30,scale:1,adaptive:true}
});
export function createFrameBudget(){
 let mode='full',scale=1,last=null,window=[],slow=0,fast=0,frames=0;
 function setMode(next){
  if(!Object.hasOwn(modes,next))next='full';
  if(next===mode)return;
  mode=next;scale=modes[mode].scale;last=null;window=[];slow=fast=0;
 }
 function accept(now){
  const step=1000/modes[mode].fps;
  if(last===null){last=now;return true;}
  if(now-last<step-1)return false;
  last=now;return true;
 }
 function observe(ms){
  if(!Number.isFinite(ms)||ms<0||ms>1000)return;
  frames++;window.push(ms);if(window.length>30)window.shift();
  if(!modes[mode].adaptive)return;
  const target=1000/modes[mode].fps;
  if(ms>target*1.10){slow++;fast=0;}
  else if(ms<=target*1.03){fast++;slow=0;}
  else{fast=slow=0;}
  if(slow>=12){scale=clamp(Math.round((scale-.10)*100)/100,.55,1);slow=fast=0;}
  if(fast>=90){scale=clamp(Math.round((scale+.05)*100)/100,.55,1);slow=fast=0;}
 }
 function stats(){
  const sorted=[...window].sort((a,b)=>a-b);
  return {mode,scale,fpsCap:modes[mode].fps,frames,
    medianMs:sorted.length?sorted[Math.floor(sorted.length/2)]:null,
    p95Ms:sorted.length?sorted[Math.ceil(sorted.length*.95)-1]:null};
 }
 return {setMode,accept,observe,stats};
}
export function percentile(samples,p){
 if(!samples.length)return null;
 const s=[...samples].sort((a,b)=>a-b);return s[Math.max(0,Math.ceil(s.length*p)-1)];
}
export function benchmark(stage,paint,count=12){
 const gl=stage.canvas.getContext('webgl2'),pixel=new Uint8Array(4),cpu=[],complete=[];
 // Explicit benchmark only: readPixels synchronizes the command stream, so the
 // result is a CPU+GPU completion proxy, NOT isolated GPU time or display FPS.
 for(let i=0;i<3;i++){paint(9200+i*40);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);}
 for(let i=0;i<count;i++){
  const start=performance.now();paint(9600+i*40);const submitted=performance.now();
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  cpu.push(submitted-start);complete.push(performance.now()-start);
 }
 if(gl.getError()!==0)throw Error('WebGL benchmark error');
 return {samples:count,submissionMedianMs:percentile(cpu,.5),completionMedianMs:percentile(complete,.5),completionP95Ms:percentile(complete,.95),
   pixels:stage.canvas.width*stage.canvas.height,renderer:stage.renderStats()};
}
