// M4: two bounded moisture reservoirs, independent of render frame count.
// Artist-tunable demonstration rates, not measured physical absorption coefficients.
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
function relax(x,target,rate,dt){return target+(x-target)*Math.exp(-rate*dt);}
export function createMoisture(){
 let absorbed=0,film=0,elapsed=0;
 function reset(){absorbed=0;film=0;elapsed=0;}
 function step(seconds,{rain=0,exposure=1,wind=0}={}){
  const dt=Number.isFinite(seconds)?Math.max(0,Math.min(3600,seconds)):0;
  if(dt===0)return stats(); // Exact no-op, including invalid or zero elapsed time.
  const input=unit(rain)*unit(exposure),dry=1+.8*unit(wind);
  // Rain and drying compete continuously; retained moisture dries slower than surface water.
  const aIn=.16*input,aOut=.035*dry*(1-input);
  const fIn=.55*input,fOut=.13*dry*(1-input);
  absorbed=unit(relax(absorbed,aIn/(aIn+aOut),aIn+aOut,dt));
  film=unit(relax(film,fIn/(fIn+fOut),fIn+fOut,dt));
  elapsed+=dt;return stats();
 }
 function stats(){return {absorbed,film,elapsed};}
 return {step,reset,stats};
}
