import * as T from 'three';
import { lightRig } from '../src/light-rig.js';
import { library, wardrobe, opponent } from '../src/content.js';
import catalog from '../assets/catalog.json' with {type:'json'};
import draft from './scavenger/manifest.json' with {type:'json'};
import modules from './scavenger/modules.json' with {type:'json'};
import { fields,sculpt,dimensions } from './sculpt.js';
import { fabric } from './surface.js';
import { clearAO } from './occlusion.js';

// This catalog instance lives only inside concept.js, never in the R12 bundle.
Object.assign(catalog.enemies,draft.enemies);
Object.assign(catalog.surfaces,draft.surfaces);
const extras=Object.keys(modules);
catalog.enemies.scavenger.base.push(...extras);
catalog.surfaces.Cowl={...catalog.surfaces.scavenger_cloth};
catalog.surfaces.Rags={...catalog.surfaces.scavenger_cloth};catalog.surfaces.Rope={...catalog.surfaces.scavenger_cloth};
catalog.surfaces.Eyes={...catalog.surfaces.Eyes,color:'#fffcf2'};
for(const k of ['OrbitalRim','Canines','Knuckles','Flexors','Masseter','Maxilla'])
  catalog.surfaces[k]={...catalog.surfaces.scavenger_bone};
for(const [mat,name] of Object.entries({spatial_scavenger:'rift_biped',outlaw:'male',female:'female'})){
  catalog.surfaces[mat]=Object.fromEntries(['map','normalMap','roughnessMap'].map(k=>[k,'pbr/'+name+'_'+k+'.webp']));
}
export const subjects={scavenger:'Падальщик',male:'Выживший',female:'Выжившая'};
export const slots=Object.fromEntries(Object.entries(catalog.wardrobes.field).map(([k,v])=>[k,Object.keys(v)]));
export const wardrobeLabels={armor:'Торс',head:'Голова',legs:'Ноги',hands:'Кисти',feet:'Стопы',backpack:'Спина',accessory:'Аксессуар',weapon:'Предмет'};
export const looks={
  scavenger:{skull:.22,brow:.84,jaw:.54,snout:.34,hump:.71,ribs:.52,asym:.64,shoulders:.52,waist:-.66,elbows:.62,talons:.58,calves:.46},
  male:{brow:.52,nose:.32,cheek:.42,chin:.34,jaw:.55,shoulders:.58,chest:.43,waist:-.18,biceps:.6,thighs:.27},
  female:{brow:.12,nose:-.15,cheek:.32,chin:-.17,jaw:-.17,shoulders:.16,chest:.14,waist:-.21,biceps:.28,thighs:.22}
};
export const outfits={
  field:{armor:'tacticalArmor',weapon:'field_cleaver',feet:'survivor_feet',hands:'survivor_hands',legs:'survivor_legs'},
  patrol:{armor:'b214_vest',weapon:'basicBlade',head:'r10_resp',feet:'survivor_feet',hands:'survivor_hands'},
  base:{}
};
export const lighting={
  graphite:{key:'#ffdfc5',rim:'#9cc6ef',angle:-44,elevation:39,power:2.86,edge:3.85,env:.37,exposure:1,shadow:.46},
  ember:{key:'#b6d6ef',rim:'#ff5938',angle:-51,elevation:33,power:2.85,edge:6.25,env:.27,exposure:1.04,shadow:.65},
  bone:{key:'#ffeac8',rim:'#ffc695',angle:58,elevation:23,power:3.42,edge:4.7,env:.22,exposure:1.05,shadow:.56}
};
export function preset(who='scavenger'){
  return {version:1,who,title:subjects[who],shape:{...looks[who]},stamps:[],equipment:{...outfits.field},
    hidden:[],materials:who==='scavenger'?{scavenger_cloth:{tint:'#a7a4aa'},scavenger_bone:{tint:'#dbd0c8'},
      // S6.2: the reference skin is desaturated grey-brown; the baked map is far redder.
      spatial_scavenger:{tint:'#a3b4b0'},scavenger_muscle:{tint:'#b7c3c3'},
      Cowl:{tint:'#d8c7a8'},Rags:{tint:'#c9b08a'},Rope:{tint:'#b99c70'}}:{
      [who+'weave']:{finish:'textile'},[who+'shirt']:{finish:'textile'},
      [who+'vest']:{finish:'leather'},[who+'boots']:{finish:'leather'}
    },ao:0,clip:who==='scavenger'?'Guard':'StandBlade',phase:.28,
    yaw:who==='scavenger'?-24:16,zoom:1,focus:'all',quality:'high',...lighting.graphite};
}
export function geometryInfo(meshes){
  let triangles=0,vertices=0;
  const bones=new Set();
  for(const m of meshes.filter(m=>m.visible)){
    const g=m.geometry;
    triangles+=Math.min(g.index?.count??g.attributes.position.count,g.drawRange.count)/3;
    vertices+=g.attributes.position.count;
    m.skeleton?.bones.forEach(b=>bones.add(b));
  }
  return {triangles,vertices,bones:bones.size};
}

export const paintDefaults={finish:'off',tint:'#ffffff',normal:1,roughness:1,metalness:0};
export const maps=['map','normalMap','roughnessMap','metalnessMap','aoMap'];
export function createCharacter(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setClearColor(0,0);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.05,30);
  const rig=lightRig(renderer,scene),load=library();
  const clay=new T.MeshStandardMaterial({color:0x736e68,roughness:.83,side:T.DoubleSide});
  const undercoat=new T.MeshBasicMaterial({color:0x121417,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const wire=new T.MeshBasicMaterial({color:0xb5a18e,wireframe:true,transparent:true,opacity:.64,depthWrite:false,toneMapped:false});
  const original=new WeakMap(),textures=new Map(),finishes=new Map();
  const state={renderer,scene,camera,canvas,meshes:[],root:null};
  let actor,model,set,helper,shadow,quality;
  function paint(cfg){
    for(const m of state.meshes){
      const mat=m.material, name=mat.name, src=original.get(mat);
      const opts={...paintDefaults,...cfg.materials[name]};
      mat.color.copy(src.color).multiply(new T.Color(opts.tint));
      const albedo=textures.get(name+'/map')||src.map;
      let finish=null;
      if(opts.finish!=='off'&&albedo){
        let cached=finishes.get(name);
        if(cached?.source!==albedo||cached?.kind!==opts.finish){
          if(cached)for(const tex of Object.values(cached.maps))tex.dispose();
          cached={source:albedo,kind:opts.finish,maps:fabric(albedo,opts.finish==='leather')};
          finishes.set(name,cached);
        }
        finish=cached.maps;
      }
      for(const slot of maps){
        const map=textures.get(name+'/'+slot)||finish?.[slot]||src[slot];
        if(mat[slot]!==map){mat[slot]=map;mat.needsUpdate=true;}
      }
      mat.roughness=Math.min(1,(textures.has(name+'/roughnessMap')||finish?1:src.roughness)*opts.roughness);
      mat.metalness=textures.has(name+'/metalnessMap')?1:Math.max(src.metalness,opts.metalness);
      mat.normalScale.setScalar(opts.normal);
    }
  }
  function reshape(cfg){
    const skin=state.meshes.find(m=>m.isSkinnedMesh).skeleton;
    const curve=fields(skin,cfg.who==='scavenger',cfg.shape,cfg.stamps.flat());
    const report=sculpt(state.meshes,curve);
    return report;
  }
  function clearMaps(){
    for(const tex of textures.values())tex.dispose();
    textures.clear();
    for(const entry of finishes.values())for(const tex of Object.values(entry.maps))tex.dispose();
    finishes.clear();
  }
  function applyMap(mat,slot,tex){
    if(!maps.includes(slot)||!state.materials.includes(mat))throw Error('Неизвестный материал');
    const key=mat+'/'+slot;
    textures.get(key)?.dispose();
    if(tex){
      tex.colorSpace=slot==='map'?T.SRGBColorSpace:T.NoColorSpace;
      tex.flipY=false;
      const src=original.get(state.meshes.find(m=>m.material.name===mat).material);
      if(src.map?.wrapS===T.RepeatWrapping)tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      textures.set(key,tex);
    }else textures.delete(key);
  }
  async function mount(cfg){
    const beast=cfg.who==='scavenger';
    let outfit;
    if(beast){
      outfit=opponent(cfg.who);
      outfit.packs=['scavenger/anatomy.glb'];
      outfit.parts=outfit.parts.filter(n=>!cfg.hidden.includes(n));
    }else outfit=wardrobe({sex:cfg.who,equipment:cfg.equipment});
    if(!outfit)throw Error('Проверьте совместимость комплекта');
    clearAO(state.meshes);
    const ready=await load(outfit);
    rig.atmosphere.reset();quality=null;
    helper?.removeFromParent();helper?.dispose();
    actor?.root.removeFromParent();
    set=outfit;actor=ready();
    scene.add(actor.root);
    model=actor.root.children[0];shadow=actor.root.children[1];
    helper=new T.SkeletonHelper(model);
    helper.material.depthTest=false;helper.renderOrder=10;helper.visible=false;
    scene.add(helper);
    const meshes=[];
    model.traverseVisible(m=>{
      if(!m.isMesh)return;
      const mat=m.material;
      if(!mat.name)mat.name=m.name||'Mantle';
      if(!original.has(mat)){
        if(mat.name==='spatial_scavenger')mat.metalness=0;
        if(mat.name==='Eyes'){
          mat.emissiveMap=mat.map;mat.emissive.set('#8a7a69');
        }
        if(mat.name==='Lashes'||mat.name==='Brows')mat.alphaTest=.62;
        if(['spatial_scavenger','outlaw','female'].includes(mat.name))mat.roughness=1;
        const src={color:mat.color.clone(),roughness:mat.roughness,metalness:mat.metalness};
        for(const slot of maps){
          src[slot]=mat[slot];
          if(mat[slot])mat[slot].anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
        }
        original.set(mat,src);
      }
      meshes.push(m);
    });
    if(!actor.clips.includes(cfg.clip))cfg.clip=actor.clips[0];
    Object.assign(state,{meshes,model,root:actor.root,clips:actor.clips,animations:actor.animations,
      materials:[...new Set(meshes.map(m=>m.material.name))],
      parts:beast?set.spec.base:[],controls:dimensions[beast?'beast':'human']});
    paint(cfg);
    return reshape(cfg);
  }

  function lights(cfg){
    if(quality!==cfg.quality){
      rig.atmosphere.apply({preset:'clinic',quality:cfg.quality},[actor.root]);
      quality=cfg.quality;
      const cam=rig.key.shadow.camera;
      Object.assign(cam,{left:-1.85,right:1.85,top:2.45,bottom:-1.25});
      cam.updateProjectionMatrix();rig.key.shadow.normalBias=.004;
    }
    const a=cfg.angle*Math.PI/180,e=cfg.elevation*Math.PI/180;
    rig.key.position.set(6*Math.sin(a)*Math.cos(e),6*Math.sin(e),6*Math.cos(a)*Math.cos(e));
    rig.key.color.set(cfg.key);rig.key.intensity=cfg.power;
    rig.rim.position.set(3.2,3,-3);rig.rim.color.set(cfg.rim);rig.rim.intensity=cfg.edge;
    rig.back.position.set(-2,3,-3);rig.back.color.set(cfg.key);rig.back.intensity=cfg.edge*.47;
    rig.hemi.intensity=.55;rig.atmosphere.accent.intensity=0;
    rig.atmosphere.catcher.material.opacity=cfg.shadow;
    renderer.toneMappingExposure=cfg.exposure;scene.environmentIntensity=cfg.env;
  }
  const v=new T.Vector3(), box=new T.Box3();
  function extent(meshes){
    box.makeEmpty();
    for(const m of meshes){
      const g=m.geometry;
      for(let i=0;i<g.attributes.position.count;i++){
        m.getVertexPosition(i,v);
        box.expandByPoint(v.applyMatrix4(m.matrixWorld));
      }
    }
    return box;
  }
  function render(cfg,width,height,style='beauty',isolated=null,fit=false){
    if(width!==canvas.width||height!==canvas.height)renderer.setSize(width,height,false);
    lights(cfg);
    actor.pose(cfg.phase*3.18,false,null,0,.5,null,null,{clip:cfg.clip,phase:cfg.phase});
    actor.inspect(cfg.yaw*Math.PI/180);
    const only=isolated!==null;
    const subset=only?isolated:state.meshes;
    for(const m of state.meshes)m.visible=!only||isolated.includes(m);
    shadow.visible=!only&&cfg.shadow>0;rig.atmosphere.catcher.visible=!only&&quality==='high'&&cfg.shadow>0;
    helper.visible=style==='rig';
    scene.updateMatrixWorld(true);
    const beast=cfg.who==='scavenger',aspect=width/height;
    let center=new T.Vector3(0,beast?.91:.94,0);
    let span=Math.max(beast?2.32:2.29,(beast?1.63:1.23)/aspect);
    if(only||fit){
      const b=extent(subset),size=b.getSize(new T.Vector3());
      center=b.getCenter(center);span=Math.max(.06,size.y,size.x/aspect,size.z*.26)*1.13;
    }else if(cfg.focus!=='all'){
      center=actor.focus(cfg.focus);span=cfg.focus==='head'?(beast?.55:.39):.74;
    }
    span/=cfg.zoom;
    Object.assign(camera,{top:span/2,bottom:-span/2,left:-span*aspect/2,right:span*aspect/2});
    camera.position.copy(center).add(new T.Vector3(0,.52,8));camera.lookAt(center);camera.updateProjectionMatrix();
    scene.overrideMaterial=style==='clay'?clay:style==='wire'?undercoat:null;
    const ground=rig.atmosphere.catcher;
    // A material override must never turn the two shadow planes into solid meshes.
    if(scene.overrideMaterial)ground.visible=shadow.visible=false;
    try{
      renderer.render(scene,camera);
      if(style==='wire'){
        renderer.autoClear=false;
        scene.overrideMaterial=wire;
        renderer.render(scene,camera);
      }
    }
    finally{
      renderer.autoClear=true;scene.overrideMaterial=null;
      for(const m of state.meshes)m.visible=true;
    }
    return canvas;
  }
  return Object.assign(state,{render,mount,reshape,paint,applyMap,clearMaps,textures,extent});
}
