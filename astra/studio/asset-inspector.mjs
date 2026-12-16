const maxBytes=25*1024**2;
const rows=(doc,key)=>Array.isArray(doc[key])?doc[key]:[];
const count=x=>Number.isSafeInteger(x)&&x>=0?x:0;
const by=(list,id)=>Number.isInteger(id)&&id>=0?list[id]:undefined;
const name=(row,fallback)=>typeof row?.name==='string'&&row.name.trim()?row.name:fallback;
const coreSlots=['normal','occlusion','emissive'];

export function readGlbManifest(data){
 const view=ArrayBuffer.isView(data)?new Uint8Array(data.buffer,data.byteOffset,data.byteLength):
  data instanceof ArrayBuffer?new Uint8Array(data):null;
 if(!view||view.byteLength<20||view.byteLength>maxBytes)throw Error('Нужен GLB не больше 25 МиБ.');
 const v=new DataView(view.buffer,view.byteOffset,view.byteLength);
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==view.byteLength)throw Error('Повреждён заголовок GLB 2.0.');
 const length=v.getUint32(12,true);
 if(!length||length%4||length>view.byteLength-20||v.getUint32(16,true)!==0x4e4f534a)throw Error('Повреждён JSON-блок GLB.');
 let cursor=20+length;
 while(cursor<view.byteLength){
  if(view.byteLength-cursor<8)throw Error('Повреждён блок GLB.');
  const size=v.getUint32(cursor,true);
  if(size%4||size>view.byteLength-cursor-8)throw Error('Повреждён блок GLB.');
  cursor+=8+size;
 }
 let d;
 try{d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(view.subarray(20,20+length)));}
 catch{throw Error('Не удалось прочитать JSON-блок GLB.');}
 if(!d||d.asset?.version!=='2.0')throw Error('Поддерживается glTF 2.0.');
 return d;
}

export function inspectGlbManifest(d,bytes=0){
 const meshes=rows(d,'meshes'), access=rows(d,'accessors'), nodes=rows(d,'nodes'), scenes=rows(d,'scenes'),
  tex=rows(d,'textures'), images=rows(d,'images'), materials=rows(d,'materials'), views=rows(d,'bufferViews');
 const geometry=[], vertexSources=new Set(), totals={storedPrimitives:0,triangles:0,vertices:0,sceneMeshInstances:0,sceneTriangles:null,jointNodes:0};
 const meshTriangles=meshes.map((mesh,index)=>{
  let sum=0;
  for(const [primitive,p] of (Array.isArray(mesh?.primitives)?mesh.primitives:[]).entries()){
   const attr=p?.attributes||{}, position=attr.POSITION;
   const cnt=count(by(access,p?.indices??position)?.count),mode=p?.mode??4;
   const tris=mode===4?Math.floor(cnt/3):mode===5||mode===6?Math.max(0,cnt-2):0;
   const vertices=count(by(access,position)?.count);
   if(vertices&&!vertexSources.has(position)){vertexSources.add(position);totals.vertices+=vertices;}
   geometry.push({mesh:index,name:name(mesh,'Сетка '+index),primitive,mode,triangles:tris,vertices,indexed:Number.isInteger(p?.indices),
    material:Number.isInteger(p?.material)?p.material:null,attributes:Object.keys(attr),uvSets:Object.keys(attr).filter(k=>/^TEXCOORD_\d+$/.test(k)),
    skinWeightSets:Object.keys(attr).filter(k=>/^WEIGHTS_\d+$/.test(k)&&Object.hasOwn(attr,k.replace('WEIGHTS_','JOINTS_'))),
    morphTargets:Array.isArray(p?.targets)?p.targets.length:0});
   sum+=tris;
  }
  totals.triangles+=sum;return sum;
 });
 totals.storedPrimitives=geometry.length;
 const scene=by(scenes,d.scene??0);
 if(Array.isArray(scene?.nodes)){
  totals.sceneTriangles=0;
  const seen=new Set(),pending=[...scene.nodes];
  while(pending.length){
   const id=pending.pop(),node=by(nodes,id);
   if(!node||seen.has(id))continue;
   seen.add(id);
   if(by(meshTriangles,node.mesh)!==undefined){totals.sceneMeshInstances++;totals.sceneTriangles+=meshTriangles[node.mesh];}
   if(Array.isArray(node.children))for(const child of node.children)pending.push(child);
  }
 }
 const allJoints=new Set();
 const skeletons=rows(d,'skins').map((s,i)=>{
  const joints=(Array.isArray(s?.joints)?s.joints:[]).filter(j=>by(nodes,j));
  for(const id of joints)allJoints.add(id);
  return {name:name(s,'Скелет '+i),jointCount:joints.length,joints:joints.map(id=>({node:id,name:name(nodes[id],'Кость '+id)}))};
 });
 totals.jointNodes=allJoints.size;
 const mapRef=(slot,value)=>{
  const t=by(tex,value?.index);
  if(!t)return null;
  const source=t.extensions?.KHR_texture_basisu?.source??t.extensions?.EXT_texture_webp?.source??t.source;
  return {slot,texture:value.index,image:Number.isInteger(source)?source:null,uv:value.texCoord??0};
 };
 const materialInfo=materials.map((m,i)=>{
  const p=m?.pbrMetallicRoughness, info=[mapRef('baseColor',p?.baseColorTexture),mapRef('metallicRoughness',p?.metallicRoughnessTexture),
   ...coreSlots.map(key=>mapRef(key,m?.[key+'Texture']))];
  return {name:name(m,'Материал '+i),alphaMode:m?.alphaMode??'OPAQUE',doubleSided:m?.doubleSided===true,maps:info.filter(Boolean),extensions:Object.keys(m?.extensions??{})};
 });
 const animations=rows(d,'animations').map((a,i)=>{
  let start=Infinity,end=-Infinity,known=true;const channels={};
  for(const c of (Array.isArray(a?.channels)?a.channels:[])){
   const target=c?.target?.path,path=['translation','rotation','scale','weights','pointer'].includes(target)?target:'other';
   channels[path]=(channels[path]||0)+1;
   const sampler=by(a?.samplers??[],c?.sampler),input=by(access,sampler?.input);
   const from=input?.min?.[0],to=input?.max?.[0];
   if(!Number.isFinite(from)||!Number.isFinite(to)||to<from)known=false;
   else{start=Math.min(start,from);end=Math.max(end,to);}
  }
  return {name:name(a,'Клип '+i),duration:known&&Number.isFinite(end)&&Number.isFinite(start)?end-start:null,channels};
 });
 return {schema:'neo.asset-inspection/1',bytes:count(bytes),totals,geometry,skeletons,animations,materials:materialInfo,
  nodes:nodes.map((n,id)=>({id,name:name(n,'Узел '+id),children:Array.isArray(n?.children)?n.children:[],mesh:Number.isInteger(n?.mesh)?n.mesh:null,skin:Number.isInteger(n?.skin)?n.skin:null})),
  images:images.map((x,i)=>({name:name(x,'Изображение '+i),mimeType:x?.mimeType??null,encodedBytes:Number.isInteger(x?.bufferView)?count(by(views,x.bufferView)?.byteLength):null})),
  extensions:{used:rows(d,'extensionsUsed'),required:rows(d,'extensionsRequired')}};
}
