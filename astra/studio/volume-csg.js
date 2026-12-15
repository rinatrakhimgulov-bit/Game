// A4: general-purpose implicit constructive volume operations.
import {smoothMin} from './volume-fusion.js';
function validate(v){if(!v||!Array.isArray(v.min)||!Array.isArray(v.max)||v.min.length!==3||v.max.length!==3||!v.min.every(Number.isFinite)||!v.max.every(Number.isFinite)||v.min.some((x,i)=>x>=v.max[i])||typeof v.distance!=='function')throw Error('Invalid volume');}
export function unionVolumes(volumes,blend=0,name='union'){
 if(!Array.isArray(volumes)||!volumes.length||!Number.isFinite(blend)||blend<0||blend>.03)throw Error('Invalid union');
 volumes.forEach(validate);
 return {name,min:[0,1,2].map(i=>Math.min(...volumes.map(v=>v.min[i]))-blend),max:[0,1,2].map(i=>Math.max(...volumes.map(v=>v.max[i]))+blend),distance(x,y,z){let d=Infinity;for(const v of volumes)d=smoothMin(d,v.distance(x,y,z),blend);return d;}};
}
export function subtractVolumes(base,cutters,blend=0,name='difference'){
 validate(base);if(!Array.isArray(cutters)||!Number.isFinite(blend)||blend<0||blend>.03)throw Error('Invalid difference');cutters.forEach(validate);
 return {name,min:base.min.slice(),max:base.max.slice(),distance(x,y,z){let d=base.distance(x,y,z);for(const v of cutters)d=-smoothMin(-d,v.distance(x,y,z),blend);return d;}};
}
