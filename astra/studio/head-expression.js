import {createHeadRecipe, normalizeHeadRecipe} from './head.js';
import {normalizePose,poseHead} from './head-fit.js';

const poses=Object.freeze({
 neutral: Object.freeze({}),
 smile: Object.freeze({browL:.12,browR:.12,cornerL:.65,cornerR:.65}),
 anger: Object.freeze({browL:-.72,browR:-.72,cornerL:-.24,cornerR:-.24}),
 surprise: Object.freeze({browL:.86,browR:.86,cornerL:-.16,cornerR:-.16}),
 sneer: Object.freeze({browL:-.55,browR:.22,cornerL:.68,cornerR:-.26})
});

export function headPreset(kind,resolution=112){
 const r=createHeadRecipe();
 if(kind!=='human'&&kind!=='creature')throw new Error('Unknown head preset');
 const creature=kind==='creature';
 return normalizeHeadRecipe({...r,resolution,face:{enabled:1},fit:{enabled:1},pose:{},
  parameters:creature?{...r.parameters,craniumWidth:.94,craniumDepth:1.13,jawWidth:1.18,brow:1.35,
   cheek:1.15,eyeSize:.95,noseProjection:.77,mouthWidth:1.12}:r.parameters});
}
export function expressionPose(name){
 if(!Object.hasOwn(poses,name))throw new Error('Unknown facial expression');
 return normalizePose(poses[name]);
}
export function expressionSample(name,t){
 const weight=expressionWeight(t);
 return Object.fromEntries(Object.entries(expressionPose(name)).map(([k,v])=>[k,v*weight]));
}
export function jawSample(t){
 if(!Number.isFinite(t))throw new TypeError('Expected finite animation time');
 return Math.sin(Math.PI*Math.max(0,Math.min(1,t)))**2*22*Math.PI/180;
}
export function prepareExpression(head,name){
 const peak=expressionPose(name), neutral=head.segments[0];
 for(const strength of [1,.75,.5,.3,.15,.075,.035]){
  const pose=Object.fromEntries(Object.entries(peak).map(([k,v])=>[k,v*strength]));
  try{
   const target=poseHead(neutral,{...head.recipe,pose},head.anchors);
   for(const f of [.25,.5,.75])poseHead(neutral,{...head.recipe,pose:Object.fromEntries(Object.entries(pose).map(([k,v])=>[k,v*f]))},head.anchors);
   return {strength,pose,target};
  }catch(e){if(!/^H4 pose (face fold|invalid)$/.test(e.message))throw e;}
 }
 throw Error('Эта сетка не выдерживает выбранное выражение. Попробуйте другое выражение или разрешение.');
}
export function expressionWeight(t){
 if(!Number.isFinite(t))throw new TypeError('Expected finite animation time');
 const x=Math.max(0,Math.min(1,t)), rise=1-Math.abs(2*x-1);
 return rise*rise*(3-2*rise);
}
