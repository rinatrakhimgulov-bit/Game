// M5: scene-level adapter for the M1–M4 material stack.
// Uses the same scene, pose, lights and render scale for a reversible A/B review.
import {createMoisture} from './moisture.js';
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
const quantize=v=>Math.round(unit(v)*200)/200;
export function createSceneMaterials(){
 const moisture=createMoisture();
 let enabled=true,detail=.8,grime=.45,exposure=1;
 function configure(o={}){
  enabled=o.enabled===true;detail=unit(o.detail);grime=unit(o.grime);exposure=unit(o.exposure??1);
 }
 function advance(seconds,environment={}){
  return moisture.step(seconds,{rain:environment.enabled===true?unit(environment.rain):0,exposure,wind:Math.abs(environment.wind||0)});
 }
 function paint(stage,environment={}){
  const m=moisture.stats(),rain=environment.enabled===true?unit(environment.rain):0;
  // Quantize only the material factors, not the integrated moisture or flow time.
  const absorbed=quantize(m.absorbed),film=quantize(m.film);
  stage.setMaterialOptions({enabled,wet:absorbed,dirt:0,strength:.8});
  stage.setMicroDetail({enabled,strength:detail,grime});
  stage.setWaterFilm({enabled:enabled&&film>.005,amount:film,runoff:film*Math.max(rain,.18),time:m.elapsed});
 }
 function stats(){return {enabled,detail,grime,exposure,moisture:moisture.stats()};}
 return {configure,advance,paint,stats,reset:moisture.reset};
}
