// M2: opt-in, pose-stable procedural microrelief and spatial grime.
// No new geometry, texture allocations or passes. Preserve every existing GLTF shader hook.
import {materialClass} from './material-calibration.js';
import {filmSettings,filmProfiles,patchFilmShader} from './water-film.js';
const groups={skin:1,cloth:2,leather:3,steel:4,bone:5};
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
export const microGroup=name=>groups[materialClass(name)]??0;
const functions=`
varying vec3 m2Local;
uniform float m2Group,m2Strength,m2Grime;
float m2Grain(vec3 p){
 return sin(p.x*1.17+sin(p.z*.82))*sin(p.y*.93+sin(p.x*.43))*sin(p.z*1.13+sin(p.y*.56));
}
float m2Footprint(vec3 p){return max(length(dFdx(p)),length(dFdy(p)));}
float m2Pattern(vec3 p){
 if(m2Group<1.5){
  // Sparse shallow pores; an approximation, not an anatomical scan.
  float q=m2Grain(p*440.);
  return -.7*smoothstep(.35,.8,q)+.15*m2Grain(p*205.);
 }
 if(m2Group<2.5){
  // Woven ribs on three axes; do not assume all meshes share a UV layout.
  vec3 q=sin(p*290.);
  return (q.x*q.y+q.y*q.z+q.z*q.x)*.30;
 }
 if(m2Group<3.5)return m2Grain(p*260.)*.65+m2Grain(p*95.)*.25;
 if(m2Group<4.5){
  float q=sin(p.x*365.+p.y*21.+sin(p.z*43.)*.8);
  return -smoothstep(.88,.995,q)*(.3+.7*smoothstep(-.4,.7,m2Grain(p*22.)));
 }
 return m2Grain(p*155.)*.7+m2Grain(p*57.)*.25;
}
vec3 m2Perturb(vec3 n,float h){
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 r1=cross(dy,n),r2=cross(n,dx);
 float det=dot(dx,r1);
 vec3 grad=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
 return normalize(max(abs(det),1e-10)*n-grad);
}
`;
const detail=`
float m2Fine=1.-smoothstep(.003,.012,m2Footprint(m2Local));
float m2Relief=m2Pattern(m2Local)*m2Fine*m2Strength;
float m2Patch=smoothstep(.03,.53,m2Grain(m2Local*17.)*.65+m2Grain(m2Local*51.)*.35)*m2Grime;
float m2Dark=(m2Group<1.5?.14:m2Group<2.5?.31:.23);
diffuseColor.rgb*=clamp(1.+m2Relief*.055-m2Patch*m2Dark,.65,1.08);
roughnessFactor=clamp(roughnessFactor+m2Relief*.035+m2Patch*.11,.045,1.);
`;
export function patchMicroShader(shader,u){
 const required=[['vertexShader','#include <begin_vertex>'],['fragmentShader','#include <roughnessmap_fragment>'],['fragmentShader','#include <normal_fragment_maps>'],['fragmentShader','void main() {']];
 for(const [k,s] of required)if(!shader[k].includes(s))throw Error('M2 unsupported shader: '+s);
 Object.assign(shader.uniforms,u);
 shader.vertexShader='varying vec3 m2Local;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nm2Local=position;');
 shader.fragmentShader=shader.fragmentShader.replace('void main() {',functions+'\nvoid main() {')
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+detail)
  .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=m2Perturb(normal,m2Relief*.00065);');
}
export function createMicroDetail(){
 const records=new Map();let variant=0,settings={strength:0,grime:0},film=filmSettings(null),microOn=false;
 function updateVariant(){
  const next=(microOn?1:0)|(film.enabled&&film.amount>0?2:0);
  if(next===variant)return;variant=next;
  for(const [m,r] of records){
   if(next){
    m.onBeforeCompile=function(shader,renderer){
     r.hook.call(this,shader,renderer);
     if(next&1)patchMicroShader(shader,r.uniforms);
     if(next&2)patchFilmShader(shader,r.filmUniforms);
    };
    m.customProgramCacheKey=()=>r.key+(next&1?'|astra-m2-v1':'')+(next&2?'|astra-m3-v1':'');
   }else{m.onBeforeCompile=r.hook;m.customProgramCacheKey=r.cacheKey;}
   m.needsUpdate=true;
  }
 }
 function restore(){microOn=false;film=filmSettings(null);updateVariant();records.clear();settings={strength:0,grime:0};}
 function attach(roots){
  restore();
  for(const root of roots.filter(Boolean))root.traverse(o=>{
   if(!o.isMesh)return;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    const g=microGroup(m?.name);
    if(!g||!m?.isMeshStandardMaterial||records.has(m))continue;
    const p=filmProfiles[g];
    records.set(m,{hook:m.onBeforeCompile,cacheKey:m.customProgramCacheKey,key:m.customProgramCacheKey(),
     uniforms:{m2Group:{value:g},m2Strength:{value:0},m2Grime:{value:0}},
     filmUniforms:{m3Amount:{value:0},m3Runoff:{value:0},m3Time:{value:0},m3Coverage:{value:p.coverage},m3Roughness:{value:p.roughness},m3Dark:{value:p.dark}}});
   }
  });
 }
 function configure(o){
  const next={strength:unit(o?.strength),grime:unit(o?.grime)};
  if(next.strength!==settings.strength||next.grime!==settings.grime){
   settings=next;
   for(const r of records.values()){r.uniforms.m2Strength.value=settings.strength;r.uniforms.m2Grime.value=settings.grime;}
  }
  microOn=o?.enabled===true&&(settings.strength>0||settings.grime>0);updateVariant();
 }
 function configureFilm(o){
  const n=filmSettings(o);
  if(n.amount!==film.amount||n.runoff!==film.runoff||n.time!==film.time){
   for(const r of records.values()){const u=r.filmUniforms;u.m3Amount.value=n.amount;u.m3Runoff.value=n.runoff;u.m3Time.value=n.time;}
  }
  film=n;updateVariant();
 }
 return {attach,restore,configure,configureFilm,filmStats:()=>({...film,enabled:!!(variant&2),count:records.size}),stats:()=>({enabled:!!(variant&1),count:records.size,...settings})};
}
