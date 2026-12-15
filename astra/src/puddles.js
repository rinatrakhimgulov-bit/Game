// Shared screen-aligned, authored wet regions for the landscape clinic composition.
// Coordinates are normalized to the arena viewport (top-left origin), not inferred from pixels.
// Keep camera motion zero for the authored composition. This is not a fluid simulation.
import * as T from 'three';
export const puddleRegions=Object.freeze([
 [.22,.72,.10,.045],[.235,.87,.10,.079],[.49,.77,.13,.048],
 [.49,.88,.15,.062],[.79,.75,.095,.044],[.80,.88,.115,.073],
 [.92,.69,.06,.025]
].map(Object.freeze));
export function puddleMask(x,y,regions=puddleRegions){
 let m=0;
 for(const [cx,cy,rx,ry] of regions){
  const d=Math.hypot((x-cx)/rx,(y-cy)/ry),t=Math.max(0,Math.min(1,(d-.65)/.35));
  m=Math.max(m,1-t*t*(3-2*t));
 }return m;
}
export function wetUniforms(){return {customWetCount:{value:-1},customWetRegions:{value:Array.from({length:12},()=>new T.Vector4(0,0,1,1))}};}
export function configureWetUniforms(u,regions){
 const list=Array.isArray(regions)?regions.slice(0,12).filter(r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[2]>0&&r[3]>0):null;
 u.customWetCount.value=list===null?-1:list.length;
 if(list)list.forEach((r,i)=>u.customWetRegions.value[i].set(...r));
}
export const puddleGLSL=`
uniform int customWetCount;
uniform vec4 customWetRegions[12];
float wetEllipse(vec2 p,vec2 c,vec2 r){return 1.-smoothstep(.65,1.,length((p-c)/r));}
float wetMask(vec2 p){
 float m=0.;
 if(customWetCount>=0){for(int i=0;i<12;i++){if(i<customWetCount)m=max(m,wetEllipse(p,customWetRegions[i].xy,customWetRegions[i].zw));}return m;}
 ${puddleRegions.map(([x,y,rx,ry])=>`m=max(m,wetEllipse(p,vec2(${x},${y}),vec2(${rx},${ry})));`).join('\n')}
 return m;
}
float wetHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 wetWave(vec2 p,float t,float rain){
 // Stable randomized impact centers. Elliptical projection suggests horizontal water.
 vec2 q=p*vec2(34.,62.),cell=floor(q),f=fract(q);
 float seed=wetHash(cell),phase=fract(t*(.7+seed*.8)+seed*13.);
 vec2 center=vec2(.22+.56*wetHash(cell+7.1),.22+.56*wetHash(cell+23.4));
 vec2 d=f-center;float dist=length(d),radius=.04+phase*.31;
 float impactGate=step(seed,clamp(rain*1.15,0.,1.));
 float fade=(1.-phase)*impactGate*rain;
 float ring=(1.-smoothstep(.014,.045,abs(dist-radius)))*fade;
 float splash=(1.-smoothstep(.025,.075,dist))*(1.-smoothstep(.02,.17,phase))*fade;
 return vec2(ring,splash);
}
`;
const vertex=`void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment=`
uniform vec2 viewport;
uniform float time,rain,amount;
${puddleGLSL}
void main(){
 vec2 p=vec2(gl_FragCoord.x/viewport.x,1.-gl_FragCoord.y/viewport.y);
 float mask=wetMask(p);
 if(mask<.003)discard;
 vec2 wave=wetWave(p,time,rain);
 float alpha=(wave.x*.23+wave.y*.40)*mask*amount;
 if(alpha<.003)discard;
 float cyan=exp(-pow((p.x-.23)/.17,2.)),red=exp(-pow((p.x-.80)/.16,2.));
 vec3 c=mix(vec3(.64,.74,.79),vec3(.39,.84,.91),cyan*.72);
 c=mix(c,vec3(.91,.39,.45),red*.70);
 gl_FragColor=vec4(c,alpha);
}
`;
export function createPuddles(scene){
 const u={...wetUniforms(),viewport:{value:new T.Vector2(1,1)},time:{value:0},rain:{value:0},amount:{value:0}};
 const mesh=new T.Mesh(new T.PlaneGeometry(24,16),new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,transparent:true,depthTest:true,depthWrite:false,toneMapped:false,side:T.DoubleSide}));
 mesh.name='A12 masked puddle impacts';mesh.rotation.x=-Math.PI/2;mesh.position.y=.006;mesh.renderOrder=-2;mesh.visible=false;scene.add(mesh);
 let motion=true;
 function configure(o){
  configureWetUniforms(u,o?.customWetRegions);
  const active=o?.enabled===true&&o?.puddleMask===true&&u.customWetCount.value!==0;
  u.rain.value=active?T.MathUtils.clamp(Number(o.rain)||0,0,1):0;
  u.amount.value=active?T.MathUtils.clamp(Number(o.puddleAmount)||0,0,1):0;
  motion=o?.motion!==false;mesh.visible=u.rain.value>0&&u.amount.value>0;
 }
 function paint(w,h,seconds){if(!mesh.visible)return;u.viewport.value.set(w,h);u.time.value=motion?seconds:0;}
 return {configure,paint,stats:()=>({active:mesh.visible,regions:mesh.visible?(u.customWetCount.value<0?puddleRegions.length:u.customWetCount.value):0,rain:u.rain.value,amount:u.amount.value})};
}
