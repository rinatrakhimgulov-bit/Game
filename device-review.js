// A12 device audit: actual accepted render intervals, not display refresh or GPU completion.
import {percentile} from './frame-budget.js';
export function createDeviceReview(duration=20000){
 let current=null,result=null;
 const round=n=>Math.round(n*100)/100;
 function start(meta){current={meta,start:null,last:null,intervals:[],frames:0};result=null;}
 function cancel(reason){if(!current)return;result={status:'cancelled',reason,meta:current.meta};current=null;}
 function sample(t,signature){
  if(!current)return null;
  if(signature!==current.meta.signature){cancel('Параметры сцены изменились');return result;}
  if(!Number.isFinite(t))return null;
  if(current.start===null){current.start=t;current.last=t;current.frames=1;return null;}
  if(t<=current.last)return null;
  current.intervals.push(t-current.last);current.frames++;current.last=t;
  const elapsed=t-current.start;
  if(elapsed<duration)return null;
  const intervals=current.intervals,cap=current.meta.fpsCap;
  const target=1000/cap;
  result={status:'complete',meta:current.meta,elapsedMs:round(elapsed),frames:current.frames,
   submittedFramesPerSecond:round((current.frames-1)*1000/elapsed),
   medianIntervalMs:round(percentile(intervals,.5)),p95IntervalMs:round(percentile(intervals,.95)),
   maxIntervalMs:round(Math.max(...intervals)),lateIntervals:intervals.filter(x=>x>target*1.5).length,
   intervalCount:intervals.length};
  current=null;return result;
 }
 return {start,cancel,sample,get active(){return !!current;},get result(){return result;},
 get elapsed(){return current?.start==null?0:current.last-current.start;}};
}
