// M5 device A/B: same scene, two independently warmed sustained submission measurements.
// No promise of display FPS. The caller freezes moisture and restores the original material switch.
import {createDeviceReview} from './device-review.js';
export function createMaterialDevicePair({duration=20000,warmup=2000}={}){
 const review=createDeviceReview(duration);
 let active=null,result=null;
 function start(meta){
  active={meta,phase:'baseline',warmStart:null,baseline:null};result=null;
 }
 function cancel(reason){
  if(!active)return;
  review.cancel(reason);
  result={status:'cancelled',reason};active=null;
 }
 function sample(t,signature){
  if(!active||!Number.isFinite(t))return;
  if(signature!==active.meta.signature){cancel('Параметры сцены изменились');return;}
  if(active.warmStart===null)active.warmStart=t;
  if(!review.active){
   if(t-active.warmStart<warmup)return;
   review.start({...active.meta,signature,mode:active.phase});
  }
  const r=review.sample(t,signature);
  if(!r||r.status!=='complete')return;
  const {signature:ignored,...meta}=r.meta;
  const row={...r,meta};
  if(active.phase==='baseline'){
   active.baseline=row;active.phase='enhanced';active.warmStart=null;return;
  }
  result={version:1,status:'complete',baseline:active.baseline,enhanced:row,
   deltaSubmittedFramesPerSecond:Math.round((row.submittedFramesPerSecond-active.baseline.submittedFramesPerSecond)*100)/100,
   deltaP95IntervalMs:Math.round((row.p95IntervalMs-active.baseline.p95IntervalMs)*100)/100};
  active=null;
 }
 return {start,cancel,sample,get active(){return !!active;},get phase(){return active?.phase??null;},
  get elapsed(){return review.active?review.elapsed:0;},get warming(){return !!active&&!review.active;},get result(){return result;}};
}
