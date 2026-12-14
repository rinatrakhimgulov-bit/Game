// Actual Three.js PBR preview of generated maps, loaded from native staged GLBs.
// Technical swatches, not character artwork or proof of final appearance.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
window.done=false;window.errors=[];
async function main(){
  const cfg=await fetch('./summary.json').then(r=>r.json());
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(960,300);renderer.setPixelRatio(1);
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.outputColorSpace=T.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const scene=new T.Scene();scene.background=new T.Color(0x282b30);
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
  scene.environment=pmrem.fromScene(room).texture;room.dispose();
  const camera=new T.OrthographicCamera(-4.8,4.8,1.5,-1.5,.1,30);
  camera.position.set(0,0,9);camera.lookAt(0,0,0);
  const directional=new T.DirectionalLight(0xffefd9,2.5);
  directional.position.set(-3,4,6);scene.add(directional);
  const gltf=new GLTFLoader(),tex=new T.TextureLoader();
  const rows=[];
  for(let i=0;i<cfg.length;i++){
    const r=cfg[i],dir='./'+r.id+'/',patch=await fetch(dir+'surface_patch.json').then(x=>x.json());
    const surface=patch.surfaces[r.id],asset=await gltf.loadAsync(dir+'model.glb');
    const mesh=asset.scene.getObjectByName(r.model.part),mat=mesh.material;
    if(mat.name!==r.id||mat.roughness!==1||mat.metalness!==1||!mat.color.equals(new T.Color(1,1,1)))throw Error('Incorrect native material factors '+r.id);
    for(const slot of ['map','normalMap','roughnessMap','metalnessMap']){
      const t=await tex.loadAsync(dir+surface[slot].split('/').pop());t.flipY=false;
      t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=slot==='map'?T.SRGBColorSpace:T.NoColorSpace;
      if(t.image.width!==512||t.image.height!==512)throw Error('Wrong texture size');
      mat[slot]=t;
    }
    mat.needsUpdate=true;
    // Technical sphere uses the same loaded material but no authored geometry.
    const ball=new T.Mesh(new T.SphereGeometry(.92,96,64),mat);
    ball.position.x=(i-1.5)*2.4;scene.add(ball);
    rows.push({id:r.id,part:mesh.name,mapColorSpace:mat.map.colorSpace,normalColorSpace:mat.normalMap.colorSpace,
      maps:4,geometry:mesh.geometry.attributes.position.count});
  }
  renderer.render(scene,camera);
  const ctx=renderer.getContext();
  if(ctx.getError()!==ctx.NO_ERROR)throw Error('WebGL error');
  const pixels=new Uint8Array(4);ctx.readPixels(120,150,1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,pixels);
  window.result={rows,pixel:Array.from(pixels),rendered:renderer.info.render.calls};
  window.done=true;
}
main().catch(e=>{window.errors.push(String(e));window.done=true;console.error(e)});
