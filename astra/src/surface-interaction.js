// A11: environment-only wetness and localized fixture lighting.
// No actor materials are modified; no fluid simulation.
import * as T from 'three';
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
export function createSurfaceInteraction(scene){
 const lamps=[new T.PointLight(0x75d9ef,0,4.2,2),new T.PointLight(0xff4558,0,3.8,2)];
 lamps[0].position.set(-2.2,1.7,-.85);lamps[1].position.set(2.2,1.5,-1.2);
 for(const l of lamps){l.visible=false;scene.add(l);}
 let wetness=0,local=0,collisions=false;
 function configure(o){
  const active=o?.enabled===true&&o?.weatherInteraction===true;
  wetness=active?unit(o.surfaceWetness)*(.35+.65*unit(o.rain)):0;
  local=active?unit(o.fixtureLight):0;
  collisions=active;
  lamps.forEach((l,i)=>{l.intensity=local*(i?3.2:4.2);l.visible=local>0;});
 }
 return {configure,get wetness(){return wetness;},get collisions(){return collisions;},stats:()=>({wetness,local,collisions,lights:lamps.map(l=>l.intensity)})};
}
