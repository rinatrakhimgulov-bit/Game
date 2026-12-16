// Energy-normalized direct diffuse wrap, inspired by UE4 inexpensive skin shading.
// Original implementation, not a screen-space SSS or UE4 Preintegrated Skin clone.
const states=new WeakMap();
const widths=[.48,.21,.08];
const clamp=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
export function skinDiffuse(mu,strength=0){
 mu=Math.max(-1,Math.min(1,mu));const a=clamp(strength);
 return widths.map(w=>(1-a)*Math.max(0,mu)+a*Math.max(0,mu+w)/((1+w)*(1+w)));
}
export function patchSkinChunk(chunk){
 const line='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
 if(typeof chunk!=='string'||chunk.split(line).length!==2||!chunk.includes('void RE_Direct_Physical('))
   throw Error('Unsupported physical shader chunk');
 return 'uniform float neoSkinScatter;\n'+chunk.replace(line,`
   float neoMu = clamp(dot(geometryNormal,directLight.direction),-1.0,1.0);
   vec3 neoWidth = vec3(0.48,0.21,0.08);
   vec3 neoWrap = max(vec3(0.0), vec3(neoMu) + neoWidth) / ((1.0+neoWidth)*(1.0+neoWidth));
   vec3 neoDiffuse = mix(vec3(max(0.0,neoMu)),neoWrap,neoSkinScatter);
   reflectedLight.directDiffuse += directLight.color * neoDiffuse * BRDF_Lambert(material.diffuseColor);
 `);
}
export function setSkinScatter(material,value,physicalChunk){
 const amount=clamp(value);
 let state=states.get(material);
 if(!state){
  if(amount===0)return false;
  if(!material.isMeshStandardMaterial)throw Error('Skin requires a standard physical material');
  const patched=patchSkinChunk(physicalChunk),previous=material.onBeforeCompile;
  const previousKey=material.customProgramCacheKey();
  state={uniform:{value:amount}};
  states.set(material,state);
  material.onBeforeCompile=function(shader,renderer){
   previous.call(this,shader,renderer);
   const marker='#include <lights_physical_pars_fragment>';
   if(!shader.fragmentShader.includes(marker))throw Error('Missing physical shader include');
   shader.uniforms.neoSkinScatter=state.uniform;
   shader.fragmentShader=shader.fragmentShader.replace(marker,patched);
  };
  material.customProgramCacheKey=()=>previousKey+'|neo-skin-wrap-v1';
  material.needsUpdate=true;
 }
 state.uniform.value=amount;
 return true;
}
