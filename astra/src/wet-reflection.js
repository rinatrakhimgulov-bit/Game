// A3: a real secondary camera render of the current animated actors.
// The ground is an invisible planar proxy over a photographic backdrop.
import * as T from 'three';
import {puddleGLSL,wetUniforms,configureWetUniforms} from './puddles.js';
const vertex=`
uniform mat4 reflectionMatrix;
varying vec4 vProject;
varying vec3 vWorld;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  vWorld=world.xyz;vProject=reflectionMatrix*world;
  gl_Position=projectionMatrix*viewMatrix*world;
}
`;
const fragment=`
uniform sampler2D reflectionMap;
uniform vec2 texel;
uniform float strength,roughness,time,rain,masked;
uniform vec2 viewport;
${puddleGLSL}
varying vec4 vProject;
varying vec3 vWorld;
void main(){
  vec2 uv=vProject.xy/vProject.w*.5+.5;
  vec2 screen=vec2(gl_FragCoord.x/viewport.x,1.-gl_FragCoord.y/viewport.y);
  float wet=masked>.5?wetMask(screen):1.;
  if(wet<.003)discard;
  vec2 wave=masked>.5?wetWave(screen,time,rain):vec2(0.);
  float grain=sin(vWorld.x*83.1+sin(vWorld.z*41.7))*sin(vWorld.z*61.2);
  uv.x+=sin(vWorld.z*32.+vWorld.x*12.+time*.8)*.003*roughness;
  uv+=wet*rain*(.0025+wave.x*.003)*vec2(sin(vWorld.x*52.+vWorld.z*41.-time*6.),cos(vWorld.z*48.-vWorld.x*33.-time*4.));
  vec2 radius=texel*(1.+roughness*5.+rain*2.);
  if(any(lessThan(uv,radius))||any(greaterThan(uv,vec2(1.)-radius)))discard;
  vec4 s=texture2D(reflectionMap,uv)*.40;
  s+=texture2D(reflectionMap,uv+vec2(radius.x,0.))*.15;
  s+=texture2D(reflectionMap,uv-vec2(radius.x,0.))*.15;
  s+=texture2D(reflectionMap,uv+vec2(0.,radius.y))*.15;
  s+=texture2D(reflectionMap,uv-vec2(0.,radius.y))*.15;
  float puddles=.46+.54*smoothstep(-.4,.85,sin(vWorld.x*3.1+vWorld.z*4.4)+grain*.24);
  float fade=(1.-smoothstep(.15,3.8,max(0.,vWorld.z)))*smoothstep(-2.2,-.25,vWorld.z);
  float a=s.a*strength*(masked>.5?wet:puddles)*fade;
  if(a<.003)discard;
  gl_FragColor=vec4((s.rgb/max(.001,s.a))*vec3(.69,.80,.85),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
export function createWetReflection(renderer,scene){
  const mirrored=new T.OrthographicCamera();
  const uniforms={...wetUniforms(),reflectionMap:{value:null},reflectionMatrix:{value:new T.Matrix4()},texel:{value:new T.Vector2(1,1)},
    strength:{value:0},roughness:{value:.65},time:{value:0},rain:{value:0},masked:{value:0},viewport:{value:new T.Vector2(1,1)}};
  const ground=new T.Mesh(new T.PlaneGeometry(24,12),new T.ShaderMaterial({
    uniforms,vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,depthTest:true,
    toneMapped:true,side:T.DoubleSide}));
  ground.name='A3 wet ground reflection';ground.rotation.x=-Math.PI/2;ground.position.y=.0015;
  ground.renderOrder=-4;ground.visible=false;scene.add(ground);
  let target=null,settings=null,passes=0;
  const pos=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3(),look=new T.Vector3();
  function configure(options){
    configureWetUniforms(uniforms,options?.customWetRegions);
    const value=options?.enabled===true&&!(options.puddleMask===true&&uniforms.customWetCount.value===0)&&Number.isFinite(options.reflection)?Math.max(0,Math.min(1,options.reflection)):0;
    settings=value>0?{strength:value,roughness:Number.isFinite(options.roughness)?Math.max(0,Math.min(1,options.roughness)):.65,quality:options.reflectionQuality==='mobile'?'mobile':'high',motion:options.motion!==false,masked:options.puddleMask===true,rain:Number.isFinite(options.rain)?Math.max(0,Math.min(1,options.rain)):0}:null;
    ground.visible=!!settings;
  }
  function paint(camera,actors,seconds){
    if(!settings)return;
    const mobile=settings.quality==='mobile';
    const width=Math.max(64,Math.min(mobile?384:768,Math.round(renderer.domElement.width*(mobile?.35:.60))));
    const height=Math.max(64,Math.min(mobile?384:768,Math.round(renderer.domElement.height*(mobile?.35:.60))));
    if(!target){target=new T.WebGLRenderTarget(width,height,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});uniforms.reflectionMap.value=target.texture;}
    else if(target.width!==width||target.height!==height)target.setSize(width,height);
    uniforms.texel.value.set(1/width,1/height);
    camera.updateMatrixWorld(true);
    mirrored.copy(camera,false);
    camera.getWorldPosition(pos);camera.getWorldDirection(dir);
    up.setFromMatrixColumn(camera.matrixWorld,1);
    pos.y=-pos.y;dir.y=-dir.y;up.y=-up.y;
    mirrored.position.copy(pos);mirrored.up.copy(up);
    mirrored.lookAt(look.copy(pos).add(dir));mirrored.updateMatrixWorld(true);
    uniforms.reflectionMatrix.value.multiplyMatrices(mirrored.projectionMatrix,mirrored.matrixWorldInverse);
    uniforms.strength.value=settings.strength*.60;
    uniforms.masked.value=+settings.masked;uniforms.viewport.value.set(renderer.domElement.width,renderer.domElement.height);
    uniforms.rain.value=settings.rain;uniforms.roughness.value=settings.roughness;uniforms.time.value=settings.motion?seconds:0;
    const roots=new Set(actors.filter(Boolean)),hidden=[];
    function hide(o){if(o.visible){hidden.push(o);o.visible=false;}}
    // Preserve all lighting. Hide non-actor effects, contact shadow sprites and the floor itself.
    for(const o of scene.children)if(!roots.has(o)&&!o.isLight)hide(o);
    for(const root of roots)root.traverse(o=>{
      if(!o.isMesh)return;
      const mats=Array.isArray(o.material)?o.material:[o.material];
      if(!mats.every(m=>m&&(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial)))hide(o);
    });
    const previous=renderer.getRenderTarget(),autoClear=renderer.autoClear,shadowUpdate=renderer.shadowMap.autoUpdate;
    const clearColor=renderer.getClearColor(new T.Color()).clone(),clearAlpha=renderer.getClearAlpha();
    try{
      renderer.autoClear=true;renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear(true,true,true);
      renderer.render(scene,mirrored);passes++;
    }finally{
      renderer.setRenderTarget(previous);renderer.setClearColor(clearColor,clearAlpha);
      renderer.autoClear=autoClear;renderer.shadowMap.autoUpdate=shadowUpdate;
      for(const o of hidden)o.visible=true;
    }
  }
  return {configure,paint,get passes(){return passes;},get size(){return target?[target.width,target.height]:null;}};
}
