import {decodeSafeImage} from './safe-image.js';
// A4: depth-guided backdrop reprojection. A depth map is an authored proxy,
// not an automatically reconstructed scene. White = near, black = far.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function coverUV(width,height,imageWidth,imageHeight,crop=.6){
  const scale=Math.max(width/imageWidth,height/imageHeight);
  const sx=width/(imageWidth*scale),sy=height/(imageHeight*scale);
  return [sx,sy,(1-sx)*.5,(1-sy)*clamp(crop,0,1)];
}
export function focusSettings(o={}){
 const safe=(v,f)=>Number.isFinite(v)?v:f;
 return {enabled:o?.enabled===true,plane:clamp(safe(o?.plane,.78),0,1),band:clamp(safe(o?.band,.3),.08,.7),radius:clamp(safe(o?.radius,3),0,6)};
}
export function createBackdropDepth(host){
  const canvas=document.createElement('canvas');
  canvas.className='depth-backdrop';canvas.setAttribute('aria-hidden','true');
  host.prepend(canvas);
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:false});
  if(!gl){canvas.hidden=true;return {load:async()=>{},loadDepth:async()=>{throw Error('WebGL недоступен');},paint(){},clearDepth(){},get ready(){return false;},get custom(){return false;},get canvas(){return canvas;}};}
  const vs='attribute vec2 p; varying vec2 uv; void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const fs=`
  precision mediump float;
  varying vec2 uv;
  uniform sampler2D image,depth;
  uniform vec4 crop;
  uniform vec2 shift;
  uniform float amount,custom,debug;
  uniform vec3 focus;
  uniform vec2 focusPixel;
  float proximity(vec2 p){
    if(custom>.5)return texture2D(depth,clamp(p,0.,1.)).r;
    // Explicit simple perspective-floor proxy, not inferred object depth.
    return .16+.84*smoothstep(.42,.97,p.y);
  }
  void main(){
    vec2 p=vec2(uv.x,1.-uv.y);
    // Margin scales with maximum camera offset to avoid exposing edges.
    float margin=amount*.065;
    vec2 q=(p-.5)*(1.-2.*margin)+.5;
    q=q*crop.xy+crop.zw;
    vec2 sampleUV=q;
    for(int i=0;i<3;i++){
      float z=proximity(sampleUV);
      sampleUV=q+shift*amount*(.17+.83*z)*crop.xy*.055;
    }
    vec3 rgb=texture2D(image,clamp(sampleUV,0.,1.)).rgb;
    if(debug>.5)rgb=vec3(proximity(sampleUV));
    else if(focus.z>0.){
      float z=proximity(sampleUV);
      float coc=smoothstep(focus.y*.5,focus.y*.5+.35,abs(z-focus.x))*focus.z;
      if(coc>.05){
        vec3 sum=rgb*2.;float weight=2.;
        for(int i=0;i<8;i++){
          float a=float(i)*.7853981634;
          vec2 pos=clamp(sampleUV+vec2(cos(a),sin(a))*focusPixel*coc,0.,1.);
          float w=1.-smoothstep(.06,.22,abs(proximity(pos)-z));
          sum+=texture2D(image,pos).rgb*w;weight+=w;
        }
        rgb=sum/weight;
      }
    }
    gl_FragColor=vec4(rgb,1.);
  }`;
  function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
  const program=gl.createProgram(),v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs);
  gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.deleteShader(v);gl.deleteShader(f);gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const u=Object.fromEntries(['image','depth','crop','shift','amount','custom','debug','focus','focusPixel'].map(k=>[k,gl.getUniformLocation(program,k)]));
  const textures=[gl.createTexture(),gl.createTexture()];
  for(let i=0;i<2;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));}
  gl.uniform1i(u.image,0);gl.uniform1i(u.depth,1);
  let iw=0,ih=0,custom=false,serial=0,depthSerial=0,ready=false,focusState={active:false,...focusSettings()};
  const decode=decodeSafeImage;
  function upload(img,unit){
    const limit=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),2048);
    const scale=Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight));
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,textures[unit]);const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,c.width,c.height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels.data);
  }
  function clearDepth(){custom=false;depthSerial++;}
  async function load(url){
    const n=++serial;ready=false;canvas.hidden=true;clearDepth();
    const img=await decode(url);if(n!==serial)return;
    upload(img,0);iw=img.naturalWidth;ih=img.naturalHeight;ready=true;
  }
  async function loadDepth(url){
    const n=++depthSerial,base=serial;const img=await decode(url);
    if(n!==depthSerial||base!==serial)return;
    if(!ready||Math.abs(img.naturalWidth/img.naturalHeight-iw/ih)>.025)throw Error('Карта глубины должна совпадать с пропорциями фона');
    upload(img,1);custom=true;
  }
  function paint({enabled=false,amount=.5,x=0,y=0,crop=.6,debug=false,quality='high',focus:opts}={}){
    const fs=focusSettings(opts);focusState={...fs,active:ready&&enabled&&!debug&&fs.enabled&&fs.radius>0};
    canvas.hidden=!ready||!enabled;
    if(canvas.hidden)return;
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    const scale=Math.min(1,Math.sqrt((quality==='mobile'?300000:850000)/(w*h)));
    const cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
    gl.viewport(0,0,cw,ch);gl.useProgram(program);
    const uv=coverUV(w,h,iw,ih,crop);gl.uniform4fv(u.crop,uv);gl.uniform2f(u.shift,clamp(x,-1,1),clamp(y,-1,1));
    gl.uniform1f(u.amount,clamp(amount,0,1));gl.uniform1f(u.custom,+custom);gl.uniform1f(u.debug,+debug);
    gl.uniform3f(u.focus,fs.plane,fs.band,focusState.active?fs.radius:0);
    gl.uniform2f(u.focusPixel,uv[0]/w,uv[1]/h);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  canvas.hidden=true;
  canvas.addEventListener('webglcontextlost',()=>{ready=false;canvas.hidden=true;});
  return {load,loadDepth,clearDepth,paint,focusStats:()=>({...focusState,custom}),get ready(){return ready;},get custom(){return custom;},get canvas(){return canvas;}};
}
