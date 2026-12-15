// M3: approximate rain film on existing standard PBR materials.
// No new texture, geometry, light, reflection pass or physical water simulation.
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
export function filmSettings(o){
 return {enabled:o?.enabled===true,amount:unit(o?.amount),runoff:unit(o?.runoff),time:Number.isFinite(o?.time)?Math.max(0,o.time)%4096:0};
}
// Fabric absorbs more and remains rougher than exposed steel.
export const filmProfiles=Object.freeze({
 1:Object.freeze({coverage:.78,roughness:.26,dark:.07}),
 2:Object.freeze({coverage:.85,roughness:.53,dark:.20}),
 3:Object.freeze({coverage:.73,roughness:.29,dark:.14}),
 4:Object.freeze({coverage:.92,roughness:.17,dark:.04}),
 5:Object.freeze({coverage:.65,roughness:.32,dark:.10})
});
const helpers=`
varying vec3 m3Local;
uniform float m3Amount,m3Runoff,m3Time,m3Coverage,m3Roughness,m3Dark;
float m3Noise(vec3 p){
 return sin(p.x+sin(p.z*.91))*sin(p.y*.79+sin(p.x*.62))*sin(p.z*.83+sin(p.y*.57));
}
`;
const effect=`
// Rest-space fields travel with the model; streaks are stylized downward flow,
// not true world-gravity fluid dynamics across animated limbs.
float m3Patch=smoothstep(-.30,.65,m3Noise(m3Local*19.)*.7+m3Noise(m3Local*41.)*.3);
float m3Lane=smoothstep(.72,.97,sin(m3Local.x*121.+sin(m3Local.z*33.)*.7));
float m3Flow=smoothstep(-.55,.65,sin(m3Local.y*15.+m3Time*1.35+sin(m3Local.z*27.)));
float m3Foot=max(length(dFdx(m3Local)),length(dFdy(m3Local)));
float m3Streak=m3Lane*m3Flow*(1.-smoothstep(.006,.026,m3Foot))*m3Runoff;
float m3Film=clamp(m3Amount*m3Coverage*(.23+.72*m3Patch+.35*m3Streak),0.,1.);
roughnessFactor=mix(roughnessFactor,min(roughnessFactor,m3Roughness),m3Film);
diffuseColor.rgb*=1.-m3Dark*m3Film;
`;
export function patchFilmShader(shader,u){
 for(const [k,s] of [['vertexShader','#include <begin_vertex>'],['fragmentShader','#include <roughnessmap_fragment>'],['fragmentShader','void main() {']])
  if(!shader[k].includes(s))throw Error('M3 unsupported shader: '+s);
 Object.assign(shader.uniforms,u);
 shader.vertexShader='varying vec3 m3Local;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nm3Local=position;');
 shader.fragmentShader=shader.fragmentShader.replace('void main() {',helpers+'\nvoid main() {')
 // Place after M2 (if present) so film acts on its resulting roughness.
 const anchor=shader.fragmentShader.includes('roughnessFactor=clamp(roughnessFactor+m2Relief*.035+m2Patch*.11,.045,1.);')?
  'roughnessFactor=clamp(roughnessFactor+m2Relief*.035+m2Patch*.11,.045,1.);':'#include <roughnessmap_fragment>';
 shader.fragmentShader=shader.fragmentShader.replace(anchor,anchor+'\n'+effect);
}
