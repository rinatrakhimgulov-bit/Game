import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';

const MiB=1024**2,MAX_ASSET=25*MiB,MAX_TOTAL=65*MiB;
const utf8=new TextDecoder('utf-8',{fatal:true});
const idPattern=/^[a-z][a-z0-9_]{0,31}$/;
export function inspectCharacterGLB(data){
 if(!(data instanceof ArrayBuffer)||data.byteLength<28||data.byteLength>MAX_ASSET)throw Error('GLB: неверный размер файла (макс. 25 МиБ)');
 const v=new DataView(data);
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==data.byteLength)throw Error('GLB 2.0: неверный заголовок');
 const n=v.getUint32(12,true);
 if(n<4||n%4||20+n>data.byteLength||v.getUint32(16,true)!==0x4e4f534a)throw Error('GLB: неверный блок JSON');
 const j=JSON.parse(utf8.decode(new Uint8Array(data,20,n)).trim());
 if(j.asset?.version!=='2.0'||!Array.isArray(j.scenes)||!j.scenes.length)throw Error('GLB: нет сцены версии 2.0');
 for(const item of [...(j.buffers??[]),...(j.images??[])])if(item.uri&&!/^data:[^,]*;base64,/i.test(item.uri))throw Error('GLB: внешние ресурсы не поддерживаются; упакуйте текстуры в GLB');
 const unsupported=(j.extensionsRequired??[]).filter(s=>![
  'KHR_materials_unlit','KHR_texture_transform','KHR_mesh_quantization','KHR_materials_clearcoat','KHR_materials_emissive_strength',
  'KHR_materials_sheen','KHR_materials_specular','KHR_materials_ior','KHR_materials_iridescence','KHR_materials_transmission','KHR_materials_volume','KHR_materials_anisotropy','KHR_materials_dispersion'
 ].includes(s));
 if(unsupported.length)throw Error('GLB: отключите обязательные расширения '+unsupported.join(', '));
 return j;
}
export async function readCharacterGLB(data){
 inspectCharacterGLB(data);
 return new GLTFLoader().parseAsync(data,'');
}
function nodesNamed(root,name){const all=[];root.traverse(o=>{if(o.name===name)all.push(o);});return all;}
export function listSockets(asset){
 const names=new Map();
 asset.scene.traverse(o=>{if(o.name&&(o.isBone||o.name.startsWith('socket_')||o.userData.neoSocket===true))names.set(o.name,(names.get(o.name)??0)+1);});
 return [...names].filter(([name,count])=>count===1&&nodesNamed(asset.scene,name).length===1).map(([name])=>name).sort();
}
function namespaceAsset(asset,id){
 const bound=asset.animations.map(clip=>clip.tracks.map(track=>{
  const parsed=T.PropertyBinding.parseTrackName(track.name);
  const target=T.PropertyBinding.findNode(asset.scene,parsed.nodeName);
  const suffix=track.name.slice(track.name.search(/\.(position|quaternion|scale|morphTargetInfluences)(\[.*\])?$/));
  if(!target||!/^\.(position|quaternion|scale|morphTargetInfluences)(\[.*\])?$/.test(suffix))throw Error(id+': неподдерживаемый канал '+track.name);
  return [target,suffix];
 }));
 let count=0;const used=new Set();
 asset.scene.traverse(o=>{
  const tail=T.PropertyBinding.sanitizeNodeName(o.name)||'node'+count;
  let name=id+'__'+tail;
  while(used.has(name))name=id+'__'+tail+'_'+(++count);
  o.name=name;used.add(name);count++;
 });
 return asset.animations.map((clip,i)=>{
  const out=clip.clone();out.name=id+'__'+clip.name;
  out.tracks.forEach((track,k)=>{const [target,suffix]=bound[i][k];track.name=target.name+suffix;});
  return out;
 });
}
function meshes(root){const a=[];root.traverse(o=>{if(o.isMesh)a.push(o);});return a;}
function stableAnchor(o){
 const m=o.matrixWorld, d=m.determinant(),s=new T.Vector3().setFromMatrixScale(m),x=Math.max(s.x,s.y,s.z),n=Math.min(s.x,s.y,s.z);
 if(!Number.isFinite(d)||d<1e-8||x-n>1e-4*Math.max(1,x))throw Error('Опорная точка: примените симметричный положительный масштаб');
}
export async function assembleCharacter(baseData,parts=[]){
 if(!Array.isArray(parts)||parts.length>6)throw Error('Максимум 6 деталей');
 if((baseData?.byteLength??0)+parts.reduce((s,p)=>s+(p?.data?.byteLength??0),0)>MAX_TOTAL)throw Error('Сборка: максимум 65 МиБ исходных файлов');
 const used=new Set();
 for(const p of parts){
  if(!p||!idPattern.test(p.id)||used.has(p.id))throw Error('Неверный или повторный ID детали: '+p?.id);
  used.add(p.id);
 }
 const base=await readCharacterGLB(baseData),sockets=listSockets(base),loaded=await Promise.all(parts.map(p=>readCharacterGLB(p.data)));
 if(!meshes(base.scene).some(o=>o.isSkinnedMesh))throw Error('Основа должна содержать сетку с весами и скелет');
 const glb=new T.Group();glb.name='NEO_character';glb.add(base.scene);
 const animations=base.animations.map(c=>c.clone()),report=[];
 for(const [i,p] of parts.entries()){
  const a=loaded[i],partMeshes=meshes(a.scene);
  if(!partMeshes.length||partMeshes.some(n=>n.isSkinnedMesh))throw Error(p.id+': нужен жёсткий модуль или модуль с морфами без отдельного скелета');
  if(!sockets.includes(p.socket))throw Error('Не найдена однозначная точка крепления: '+p.socket);
  const socket=nodesNamed(base.scene,p.socket)[0];
  const anchor=p.anchor==='ROOT'?a.scene:nodesNamed(a.scene,p.anchor||'NEO_ATTACH')[0];
  if(!anchor||(p.anchor!=='ROOT'&&nodesNamed(a.scene,p.anchor||'NEO_ATTACH').length!==1))throw Error(p.id+': нужна точка NEO_ATTACH или явно выбранное начало детали');
  let invalid=false;a.scene.traverse(o=>{if(o.isCamera||o.isLight||o.isBone)invalid=true;});
  if(invalid)throw Error(p.id+': деталь не должна добавлять камеры, источники света или кости');
  a.scene.updateMatrixWorld(true);socket.updateWorldMatrix(true,false);stableAnchor(anchor);stableAnchor(socket);
  const inverse=anchor.matrixWorld.clone().invert();
  const partClips=namespaceAsset(a,p.id);
  for(const c of partClips)if(c.tracks.some(t=>t.name.startsWith(anchor.name+'.')))throw Error(p.id+': анимация точки крепления не поддерживается');
  a.scene.traverse(o=>{if(nodesNamed(base.scene,o.name).length||nodesNamed(glb,o.name).length)throw Error('Конфликт имён: '+o.name);});
  const mount=new T.Group();mount.name=p.id+'__mount';mount.add(a.scene);
  if(nodesNamed(glb,mount.name).length||nodesNamed(a.scene,mount.name).length)throw Error('Конфликт имён: '+mount.name);
  inverse.decompose(mount.position,mount.quaternion,mount.scale);
  socket.add(mount);animations.push(...partClips);
  report.push({id:p.id,socket:p.socket,anchor:p.anchor||'NEO_ATTACH',meshCount:partMeshes.length,clips:partClips.map(c=>c.name)});
 }
 glb.updateMatrixWorld(true);glb.userData.neoCharacterAssembly=report;
 return {group:glb,animations,report,sockets};
}

export function disposeCharacter(group){
 const geos=new Set(),mats=new Set(),tex=new Set();
 group.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.material)for(const m of (Array.isArray(o.material)?o.material:[o.material]))mats.add(m);});
 for(const m of mats){for(const v of Object.values(m))if(v?.isTexture)tex.add(v);m.dispose();}
 for(const g of geos)g.dispose();
 for(const t of tex)t.dispose();
}

export function exportCharacterGLB(result){
 return new GLTFExporter().parseAsync(result.group,{binary:true,animations:result.animations});
}
