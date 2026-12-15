// A9: bounded world-space participating medium, integrated along orthographic rays.
// Approximate single scattering; no shadow rays or full scene depth integration.
import * as T from 'three';
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
const vertex=`
varying vec3 worldPos;
void main(){
 worldPos=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
}
`;
const fragment=`
varying vec3 worldPos;
uniform vec3 boxMin,boxMax,rayDir;
uniform float time,density,beam,steps,wind;
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
void main(){
 vec3 rd=rayDir;
 vec3 inv=1./(sign(rd+vec3(.00001))*max(abs(rd),vec3(.00001)));
 vec3 a=(boxMin-worldPos)*inv,b=(boxMax-worldPos)*inv;
 vec3 farT=max(a,b);
 float exitT=max(0.,min(farT.x,min(farT.y,farT.z)));
 float dt=exitT/steps;
 if(dt<.00001)discard;
 vec3 sum=vec3(0.);float trans=1.;
 for(int i=0;i<24;i++){
  if(float(i)>=steps)break;
  vec3 p=worldPos+rd*(float(i)+.5)*dt;
  vec3 uv=clamp((p-boxMin)/(boxMax-boxMin),0.,1.);
  vec3 q=p*vec3(1.5,2.1,1.3)+vec3(-time*(.13+wind*.18),-time*.10,time*.035);
  float n=noise3(q)*.72+noise3(q*2.7)*.28;
  float edge=smoothstep(0.,.17,uv.x)*(1.-smoothstep(.83,1.,uv.x))*smoothstep(0.,.15,uv.z)*(1.-smoothstep(.85,1.,uv.z));
  float vertical=smoothstep(0.,.08,uv.y)*(1.-smoothstep(.22,.96,uv.y));
  float cloud=smoothstep(.22,.82,n)*edge*vertical;
  vec3 lightPos=vec3(-2.2,2.3,-2.6);
  vec3 delta=p-lightPos;
  float down=max(.0,-delta.y);
  float cone=exp(-pow((delta.x-down*.38)/(.18+down*.52),2.))*exp(-delta.z*delta.z*.8)*smoothstep(0.,.22,down);
  float sigma=cloud*(density*.85+beam*cone*.38);
  float alpha=1.-exp(-sigma*dt);
  vec3 c=mix(vec3(.32,.38,.43),vec3(.40,.67,.78),clamp(beam*cone,0.,1.));
  sum+=trans*alpha*c;trans*=1.-alpha;
 }
 float opacity=1.-trans;
 if(opacity<.003)discard;
 gl_FragColor=vec4(sum/max(opacity,.0001),opacity);
}
`;
export function createVolume(scene){
 const min=new T.Vector3(-5.4,.02,-4.8),max=new T.Vector3(5.4,3.2,-1.7);
 const size=max.clone().sub(min),center=min.clone().add(max).multiplyScalar(.5);
 const uniforms={boxMin:{value:min},boxMax:{value:max},rayDir:{value:new T.Vector3(0,0,-1)},
  time:{value:0},density:{value:0},beam:{value:0},steps:{value:24},wind:{value:0}};
 const mesh=new T.Mesh(new T.BoxGeometry(size.x,size.y,size.z),new T.ShaderMaterial({
  uniforms,vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,depthTest:true,toneMapped:false,side:T.FrontSide}));
 mesh.position.copy(center);mesh.renderOrder=-2;mesh.visible=false;mesh.name='A9 rear smoke volume';scene.add(mesh);
 let motion=true;
 function configure(o){
  const enabled=o?.enabled===true;
  uniforms.density.value=enabled?unit(o.volumeSmoke):0;
  uniforms.beam.value=enabled?unit(o.volumeBeam):0;
  uniforms.steps.value=o?.reflectionQuality==='mobile'?12:24;
  uniforms.wind.value=Number.isFinite(o?.wind)?Math.max(-1,Math.min(1,o.wind)):0;
  mesh.visible=uniforms.density.value>0||uniforms.beam.value>0;
  motion=o?.motion!==false;
 }
 function paint(camera,seconds){
  if(!mesh.visible)return;
  camera.getWorldDirection(uniforms.rayDir.value);uniforms.time.value=motion?seconds:0;
 }
 function stats(){return {active:mesh.visible,steps:mesh.visible?uniforms.steps.value:0,density:uniforms.density.value,beam:uniforms.beam.value};}
 return {configure,paint,stats};
}
