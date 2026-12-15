// A5: deterministic, depth-tested world-space weather. No simulation state or texture assets.
import * as T from 'three';
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
export function weatherSettings(o){
  return {rain:o?.enabled===true?unit(o.rain):0,smoke:o?.enabled===true?unit(o.smoke):0,
    ash:o?.enabled===true?unit(o.ash):0,embers:o?.enabled===true?unit(o.embers):0,
    wind:Number.isFinite(o?.wind)?Math.max(-1,Math.min(1,o.wind)):0,
    mobile:o?.reflectionQuality==='mobile',motion:o?.motion!==false};
}
const vertex=`
attribute vec4 seed;
uniform float time,wind,kind,pixels;
uniform int obstacleCount;
uniform vec4 obstacleCenter[48],obstacleShape[48];
float roofAt(vec2 p){
 float roof=0.;
 for(int i=0;i<48;i++){
  if(i>=obstacleCount)break;
  vec4 a=obstacleCenter[i],b=obstacleShape[i];
  vec2 d=p-a.xy;
  vec2 q=vec2(b.z*d.x-b.w*d.y,b.w*d.x+b.z*d.y)/b.xy;
  bool inside=a.w>.5?dot(q,q)<=1.:max(abs(q.x),abs(q.y))<=1.;
  if(inside)roof=max(roof,a.z);
 }
 return roof;
}
varying float life,variation;
void main(){
 float t=time,phase=fract(seed.w+t*(kind<.5?.7:kind<1.5?.09:kind<2.5?.12:.35));
 float x=mod(seed.x*12.+wind*t*(kind<.5?.75:.22)+12.,12.)-6.;
 float z=seed.z*5.-2.5;
 float y=kind<.5?(1.-phase)*4.5:kind<1.5?.15+phase*2.7:kind<2.5?.1+phase*3.2:.003;
 if(obstacleCount>0&&(kind<.5||kind>=3.)){
  float roof=roofAt(vec2(x,z));
  if(kind<.5)y=mix(min(roof,4.5),4.5,1.-phase);
  else y=roof+.006;
 }
 if(kind> .5 && kind<2.5)x+=sin(phase*6.28+seed.y*15.)*.25;
 life=phase;variation=seed.y;
 vec4 mv=modelViewMatrix*vec4(x,y,z,1.);
 gl_Position=projectionMatrix*mv;
 float worldSize=kind<.5?.14+seed.y*.10:kind<1.5?.30+phase*.75:kind<2.5?.014+seed.y*.017:.12+phase*.28;
 gl_PointSize=clamp(worldSize*pixels,1.,kind> .5 && kind<1.5?120.:48.);
}
`;
const fragment=`
uniform float kind,strength,wind;
varying float life,variation;
void main(){
 vec2 p=gl_PointCoord-.5;
 float d=length(p),a=0.;vec3 c=vec3(.70,.82,.91);
 if(kind<.5){
   float stripe=abs(p.x+p.y*wind*.35);
   a=(1.-smoothstep(.012,.065,stripe))*(1.-smoothstep(.12,.5,abs(p.y)))*.48;
 }else if(kind<1.5){
   float envelope=smoothstep(0.,.20,life)*(1.-smoothstep(.50,1.,life));
   a=(1.-smoothstep(.04,.5,d))*envelope*.12;
   c=mix(vec3(.23,.27,.30),vec3(.43,.48,.50),variation);
 }else if(kind<2.5){
   a=(1.-smoothstep(.06,.48,d))*(1.-smoothstep(.75,1.,life))*.66;
   c=kind>1.8?vec3(.95,.37,.075):vec3(.65,.64,.59);
 }else{
   vec2 q=vec2(p.x,p.y*2.5);float ring=abs(length(q)-(.10+life*.35));
   a=(1.-smoothstep(.015,.05,ring))*(1.-life)*.27;
 }
 if(a*strength<.003)discard;
 gl_FragColor=vec4(c,a*strength);
}
`;
export function createWeather(scene){
 const group=new T.Group();group.name='Astra weather A5';group.visible=false;scene.add(group);
 let state=weatherSettings(null),obstacles=[];
 const centers=Array.from({length:48},()=>new T.Vector4());
 const shapes=Array.from({length:48},()=>new T.Vector4(1,1,1,0));
 function setObstacles(items){
  obstacles=items.slice(0,48);
  obstacles.forEach((o,i)=>{centers[i].set(o.x,o.z,o.top,+o.cylinder);shapes[i].set(o.hx,o.hz,o.c,o.s);});
 }
 function surfaceHeight(x,z){
  let roof=0;
  for(const o of obstacles){const dx=x-o.x,dz=z-o.z,qx=(o.c*dx-o.s*dz)/o.hx,qz=(o.s*dx+o.c*dz)/o.hz;if(o.cylinder?qx*qx+qz*qz<=1:Math.max(Math.abs(qx),Math.abs(qz))<=1)roof=Math.max(roof,o.top);}
  return roof;
 }
 function stream(kind,count,seedBase){
   const geo=new T.BufferGeometry(),seeds=new Float32Array(count*4);
   let rng=seedBase>>>0;
   const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
   for(let i=0;i<seeds.length;i++)seeds[i]=random();
   geo.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
   geo.setAttribute('seed',new T.BufferAttribute(seeds,4));
   const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
     uniforms:{time:{value:0},wind:{value:0},kind:{value:kind},pixels:{value:100},strength:{value:0},obstacleCount:{value:0},obstacleCenter:{value:centers},obstacleShape:{value:shapes}},
     transparent:true,depthWrite:false,depthTest:true,toneMapped:false});
   const points=new T.Points(geo,material);points.frustumCulled=false;points.visible=false;
   points.renderOrder=kind>=3?-1:10;group.add(points);
   return {points,count};
 }
 const streams={rain:stream(0,1000,81),smoke:stream(1,100,123),ash:stream(1.7,280,432),embers:stream(2.1,140,981),ripples:stream(3,240,600)};
 function configure(options){
   state=weatherSettings(options);
   group.visible=!!(state.rain||state.smoke||state.ash||state.embers);
   for(const [name,s] of Object.entries(streams)){
     const strength=name==='ripples'?(options?.puddleMask===true?0:state.rain):state[name];
     s.points.visible=strength>0;
     s.points.geometry.setDrawRange(0,strength?Math.ceil(s.count*(state.mobile?.38:1)*(.35+.65*strength)):0);
     s.points.material.uniforms.strength.value=strength;
   }
 }
 function paint(camera,height,seconds){
   if(!group.visible)return;
   for(const {points} of Object.values(streams)){
     if(!points.visible)continue;
     const u=points.material.uniforms;
     u.obstacleCount.value=obstacles.length;
     u.time.value=state.motion?seconds:0;u.wind.value=state.wind;
     u.pixels.value=height/(camera.top-camera.bottom);
   }
 }
 function stats(){return Object.fromEntries(Object.entries(streams).map(([k,s])=>[k,group.visible&&s.points.visible?s.points.geometry.drawRange.count:0]));}
 return {configure,paint,stats,setObstacles,surfaceHeight,get obstacleCount(){return obstacles.length;}};
}
