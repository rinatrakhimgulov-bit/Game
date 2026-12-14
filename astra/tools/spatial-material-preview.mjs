// Technical inspection, not a finished character render.
import { WebGLRenderer, ACESFilmicToneMapping, SRGBColorSpace, NoColorSpace, Scene, Color, PMREMGenerator, OrthographicCamera, DirectionalLight, TextureLoader, Box3, Vector3, Group, ClampToEdgeWrapping, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
window.done=false;window.errors=[];
async function main(){
  const cfg=await fetch('./summary.json').then(r=>r.json());
  const renderer=new WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(1200,680);renderer.setPixelRatio(1);
  renderer.toneMapping=ACESFilmicToneMapping;renderer.outputColorSpace=SRGBColorSpace;
  renderer.toneMappingExposure=1.0;document.body.appendChild(renderer.domElement);
  const scene=new Scene();scene.background=new Color(0x282b30);
  const pmrem=new PMREMGenerator(renderer),room=new RoomEnvironment();scene.environment=pmrem.fromScene(room).texture;room.dispose();
  const camera=new OrthographicCamera(-3.15,3.15,1.785,-1.785,.1,30);camera.position.set(0,0,9);camera.lookAt(0,0,0);
  const light=new DirectionalLight(0xffefd9,2.1);light.position.set(-3,4,6);scene.add(light);
  const fill=new DirectionalLight(0xc5deff,.6);fill.position.set(4,2,2);scene.add(fill);
  const gltf=new GLTFLoader(),tex=new TextureLoader(),rows=[],actors=[];
  for(let i=0;i<cfg.length;i++){
    const r=cfg[i],dir='./'+r.id+'/',patch=await fetch(dir+'surface_patch.json').then(x=>x.json()),surface=patch.surfaces[r.id];
    const asset=await gltf.loadAsync(dir+'model.glb'),model=asset.scene,mesh=model.getObjectByName(r.model.part),mat=mesh.material;
    if(mat.name!==r.id||mat.roughness!==1||mat.metalness!==1||surface.tile!==false)throw Error('Incorrect staged material '+r.id);
    for(const slot of ['map','normalMap','roughnessMap','metalnessMap']){
      const t=await tex.loadAsync(dir+surface[slot].split('/').pop());t.flipY=false;t.wrapS=t.wrapT=ClampToEdgeWrapping;
      t.colorSpace=slot==='map'?SRGBColorSpace:NoColorSpace;
      if(t.image.width!==r.stats.size||t.image.height!==r.stats.size)throw Error('Wrong texture dimensions');mat[slot]=t;
    }
    mat.needsUpdate=true;
    // Keep actual body and modest neutral base garments for humans; no geometry substitutions.
    const allowed=new Set([r.model.part]);
    if(r.model.part==='Body')for(const name of ['BaseTop','BaseShorts','Eyes'])allowed.add(name);
    model.traverse(o=>{if(o.isMesh){o.visible=allowed.has(o.name);o.frustumCulled=false;
      if(o.visible&&o!==mesh){o.material=new MeshStandardMaterial({color:0x43484d,roughness:.93});}}});
    model.updateMatrixWorld(true);
    const b=new Box3().setFromObject(mesh,true),size=b.getSize(new Vector3()),center=b.getCenter(new Vector3());
    if(!size.y||!Number.isFinite(size.y))throw Error('Invalid model bounds');
    const group=new Group();group.add(model);model.position.copy(center).multiplyScalar(-1);group.scale.setScalar(2.85/size.y);group.position.set((i-(cfg.length-1)/2)*2.1,0,0);scene.add(group);actors.push(group);
    rows.push({id:r.id,part:mesh.name,vertices:mesh.geometry.attributes.position.count,triangles:mesh.geometry.index.count/3,maps:4,resolution:r.stats.size,visible:[...allowed].filter(x=>model.getObjectByName(x))});
  }
  function draw(angle){actors.forEach(x=>x.rotation.y=angle);renderer.render(scene,camera);const ctx=renderer.getContext();if(ctx.getError()!==ctx.NO_ERROR)throw Error('WebGL error');const pixels=new Uint8Array(1200*680*4);ctx.readPixels(0,0,1200,680,ctx.RGBA,ctx.UNSIGNED_BYTE,pixels);let nonBackground=0;for(let i=0;i<pixels.length;i+=4){if(Math.abs(pixels[i]-pixels[0])+Math.abs(pixels[i+1]-pixels[1])+Math.abs(pixels[i+2]-pixels[2])>20)nonBackground++;}return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,nonBackground};}
  window.draw=draw;window.result={rows,front:draw(0)};window.done=true;
}
main().catch(e=>{window.errors.push(String(e));window.done=true;console.error(e)});
