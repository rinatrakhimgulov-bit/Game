// Environment A2: opt-in, layered world-space atmosphere for the existing arena.
import * as T from 'three';
const clamp=(v,d)=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):d;
export function environmentSettings(options){
  if(!options||options.enabled!==true)return null;
  return {fog:clamp(options.fog,.65),rays:clamp(options.rays,.45),
    glow:clamp(options.glow,.35),motion:options.motion!==false};
}
const vertex=`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const noise=`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
`;
const mist=`
varying vec2 vUv;
uniform float time,strength,phase;
uniform vec3 tint;
`+noise+`
void main(){
 vec2 uv=vUv;
 float envelope=smoothstep(0.,.16,uv.x)*(1.-smoothstep(.84,1.,uv.x));
 float height=smoothstep(0.,.12,uv.y)*(1.-smoothstep(.12,.95,uv.y));
 float a=n(vec2(uv.x*9.+time*.10+phase,uv.y*4.+time*.026));
 float b=n(vec2(uv.x*19.-time*.061,uv.y*7.+phase));
 float density=(.28+.50*a+.22*b)*envelope*height;
 gl_FragColor=vec4(tint,clamp(density*strength,0.,.7));
}
`;
const light=`
varying vec2 vUv;
uniform float time,strength,glow,aspect;
uniform vec2 source, anomaly;
`+noise+`
void main(){
 vec2 p=vUv;vec2 d=(p-source)*vec2(aspect,1.);
 float down=source.y-p.y;
 float spread=.035+max(0.,down)*.27;
 float cone=exp(-pow((d.x-down*.28)/spread,2.))*smoothstep(0.,.09,down)*(1.-smoothstep(.20,.65,down));
 float haze=.55+.45*n(vec2(p.x*18.+time*.05,p.y*11.));
 float cyan=exp(-dot(d,d)*75.)*glow*.22+cone*haze*strength*.22;
 vec2 r=(p-anomaly)*vec2(aspect,1.);
 float red=exp(-dot(r,r)*36.)*glow*.14*(.86+.14*sin(time*.8));
 float a=clamp(cyan+red,0.,.38);
 vec3 c=(vec3(.30,.73,.85)*cyan+vec3(.92,.24,.31)*red)/max(.0001,cyan+red);
 gl_FragColor=vec4(c,a);
}
`;
export function createEnvironmentEffects(scene){
  const group=new T.Group();group.name='Astra Environment A2';group.visible=false;scene.add(group);
  const geom=new T.PlaneGeometry(1,1);
  function plane(fragment,uniforms,order){
    const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,
      transparent:true,depthWrite:false,depthTest:true,toneMapped:false,side:T.DoubleSide});
    const mesh=new T.Mesh(geom,material);mesh.frustumCulled=false;mesh.renderOrder=order;
    group.add(mesh);return mesh;
  }
  function fog(phase,order){
    return plane(mist,{time:{value:0},strength:{value:0},phase:{value:phase},
      tint:{value:new T.Color('#718995')}},order);
  }
  const rear=fog(3.1,-2),front=fog(8.7,8);
  const rays=plane(light,{time:{value:0},strength:{value:0},glow:{value:0},aspect:{value:1},
    source:{value:new T.Vector2(.19,.62)},anomaly:{value:new T.Vector2(.78,.88)}},-3);
  let settings=null;
  function configure(options){settings=environmentSettings(options);group.visible=!!settings;}
  function paint(camera,seconds){
    if(!settings)return;
    const time=settings.motion?seconds:0;
    const w=camera.right-camera.left,h=camera.top-camera.bottom;
    const cx=(camera.left+camera.right)/2;
    rear.position.set(cx,.36,-1.7);rear.scale.set(w*1.25,1.72,1);
    front.position.set(cx,.17,1.30);front.scale.set(w*1.25,.78,1);
    for(const [mesh,power] of [[rear,.56],[front,.29]]){
      mesh.material.uniforms.time.value=time;
      mesh.material.uniforms.strength.value=power*settings.fog;
    }
    // Back-plane light is screen aligned but depth-tested against real actors.
    camera.updateMatrixWorld(true);
    rays.quaternion.copy(camera.quaternion);
    const center=new T.Vector3(cx,(camera.top+camera.bottom)/2,-12).applyMatrix4(camera.matrixWorld);
    rays.position.copy(center);rays.scale.set(w,h,1);
    const u=rays.material.uniforms;
    u.time.value=time;u.strength.value=settings.rays;u.glow.value=settings.glow;u.aspect.value=w/h;
  }
  return {configure,paint,group};
}
