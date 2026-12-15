// RC1 deterministic demonstration timeline and opt-in CPU submission profiler.
// No gameplay events or combat rules are generated here; this is a laboratory replay.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const num=(x,f)=>Number.isFinite(x)?x:f;
export function motionSettings(o={}){
 return {enabled:o.enabled===true,amount:clamp(num(o.amount,.65),0,1),support:o.support===true,supportAmount:clamp(num(o.supportAmount,1),0,1),mode:['hero','enemy'].includes(o.mode)?o.mode:'idle',direction:['up','mid','down'].includes(o.direction)?o.direction:'mid',result:['hit','miss','block'].includes(o.result)?o.result:'hit'};
}
export function replayAt(ms,options={}){
 const o=motionSettings(options),clock=((num(ms,0)%4000)+4000)%4000,contact=.5;
 if(o.mode==='idle'||clock<1000||clock>2200)return {event:null,t:0,contact};
 return {event:{actor:o.mode,kind:'attack',direction:o.direction,hit:o.result==='hit',blocked:o.result==='block',hp:{hero:100,enemy:100}},t:(clock-1000)/1200,contact};
}
export function createFrameProfile(limit=120){
 let frames=[],current=null;
 function start(now=performance.now()){current={start:now,last:now,parts:{}};}
 function mark(name,now=performance.now()){if(!current)return;current.parts[name]=Math.max(0,now-current.last);current.last=now;}
 function end(now=performance.now()){if(!current)return;frames.push({...current.parts,total:Math.max(0,now-current.start)});if(frames.length>limit)frames.shift();current=null;}
 function reset(){frames=[];current=null;}
 function stats(){
  const keys=Object.keys(frames.at(-1)||{}),out={};
  for(const key of keys){const a=frames.map(f=>f[key]).filter(Number.isFinite).sort((a,b)=>a-b);if(a.length)out[key]={medianMs:a[Math.floor((a.length-1)*.5)],p95Ms:a[Math.floor((a.length-1)*.95)]};}
  return {samples:frames.length,kind:'CPU submission, not GPU completion',parts:out};
 }
 return {start,mark,end,reset,stats};
}
