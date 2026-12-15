// A6 opt-in light matching; never mutates materials or the baseline A1 rig.
import * as T from 'three';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const color=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
const number=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
export function validLightProfile(p){
 return p&&['key','fill','ground','rim'].every(k=>color(p[k]))&&
  number(p.direction,-1,1)&&number(p.height,.15,.95)&&number(p.keyPower,.7,3.3)&&
  number(p.fillPower,.25,1.3)&&number(p.rimPower,.35,1.65)&&number(p.exposure,.84,1.14)&&number(p.confidence,0,1);
}
export function createLightMatch(renderer,rig){
 const {key,rim,back,hemi,atmosphere}=rig;
 const lamps=[key,rim,back,hemi,atmosphere.accent];
 let base=null,active=false;
 const tint=new T.Color(),position=new T.Vector3();
 function capture(){
  base={lamps:lamps.map(l=>({color:l.color.clone(),position:l.position.clone(),power:l.intensity})),
   ground:hemi.groundColor.clone(),exposure:renderer.toneMappingExposure};active=false;
 }
 function reset(){
  if(!active||!base)return;
  lamps.forEach((l,i)=>{const b=base.lamps[i];l.color.copy(b.color);l.position.copy(b.position);l.intensity=b.power;});
  hemi.groundColor.copy(base.ground);renderer.toneMappingExposure=base.exposure;active=false;
 }
 function configure(o){
  const p=o?.lightProfile,m=o?.lightMix;
  if(!base||o?.autoLight!==true||!validLightProfile(p)||!Number.isFinite(m)||m<=0){reset();return;}
  const t=clamp(m,0,1),d=t*(.35+.65*p.confidence);
  function paint(l,i,c,power){const b=base.lamps[i];l.color.copy(b.color).lerp(tint.set(c),t);l.intensity=T.MathUtils.lerp(b.power,power,t);}
  paint(key,0,p.key,p.keyPower);paint(rim,1,p.rim,p.rimPower);
  paint(back,2,p.fill,p.fillPower*.65);paint(hemi,3,p.fill,p.fillPower);
  hemi.groundColor.copy(base.ground).lerp(tint.set(p.ground),t);
  key.position.copy(base.lamps[0].position).lerp(position.set(p.direction*5,2.4+p.height*3.3,3.6),d);
  rim.position.copy(base.lamps[1].position).lerp(position.set(-p.direction*4,2.6,-3.2),d);
  // A1's fixed cyan source would bias a warm reference. Retain its baseline when off.
  paint(atmosphere.accent,4,p.key,base.lamps[4].power*.25);
  renderer.toneMappingExposure=T.MathUtils.lerp(base.exposure,p.exposure,t);
  active=true;
 }
 function stats(){return {active,key:'#'+key.color.getHexString(),rim:'#'+rim.color.getHexString(),
   keyPosition:key.position.toArray(),keyPower:key.intensity,fillPower:hemi.intensity,exposure:renderer.toneMappingExposure};}
 return {capture,reset,configure,stats};
}
