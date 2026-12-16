import * as T from 'three';
import {MeshoptSimplifier} from './vendor/meshoptimizer-v1.0/meshopt_simplifier.js';

const STATIC='Нужна одна статическая сетка с одним материалом, без скелета, инстансов, морфов и анимаций.';
export function staticLodMesh(root,animations=[]){
 const meshes=[];
 let excluded=animations.length>0;
 root.traverse(o=>{
  if(o.isMesh)meshes.push(o);
  if(o.isSkinnedMesh||o.isBone||o.isInstancedMesh||o.isBatchedMesh||o.isLight||o.isCamera||o.isPoints||o.isLine||o.morphTargetInfluences?.length||
   (o.geometry && Object.values(o.geometry.morphAttributes).some(list=>list.length)))excluded=true;
 });
 if(excluded||meshes.length!==1||!meshes[0].material||Array.isArray(meshes[0].material))throw Error(STATIC);
 return meshes[0];
}
function rawFloats(attribute){
 const values=new Float32Array(attribute.count*attribute.itemSize);
 for(let i=0;i<attribute.count;i++)for(let j=0;j<attribute.itemSize;j++)values[i*attribute.itemSize+j]=attribute.getComponent(i,j);
 if(!values.every(Number.isFinite))throw Error('Атрибут модели содержит некорректные значения.');
 return values;
}
export async function createStaticLod(input,ratio,errorLimit=.03){
 if(!Number.isFinite(ratio)||ratio<=0||ratio>=1||!Number.isFinite(errorLimit)||errorLimit<=0||errorLimit>.1)throw Error('Недопустимый параметр упрощения.');
 const position=input.attributes.position,uv=input.attributes.uv;
 if(!position||position.itemSize!==3||!uv||uv.itemSize!==2||uv.count!==position.count)throw Error('Нужна треугольная сетка с UV-развёрткой.');
 if(Object.values(input.morphAttributes).some(list=>list.length)||input.attributes.skinWeight||input.attributes.skinIndex)throw Error(STATIC);
 const count=input.index?.count??position.count;
 if(count%3||count<6||count>750000||position.count>500000)throw Error('Нужна сетка от 2 до 250 000 треугольников.');
 if(input.drawRange.start!==0||input.drawRange.count<count)throw Error('Частичный диапазон отрисовки не поддерживается.');
 const indices=Uint32Array.from({length:count},(_,i)=>input.index?.getX(i)??i);
 if(!indices.every(i=>i<position.count))throw Error('Некорректные индексы.');
 const source=input.clone();
 if(!source.index)source.setIndex(new T.BufferAttribute(indices,1));
 if(!source.attributes.normal)source.computeVertexNormals();
 try{
  const attribs={};
  for(const [key,a] of Object.entries(source.attributes)){
   if(key==='tangent')continue;
   if(!['position','normal','uv','uv1','uv2','uv3','color'].includes(key)||a.count!==position.count||a.itemSize>4)throw Error('Неподдерживаемый атрибут сетки: '+key);
   attribs[key]=rawFloats(a);
  }
  const attrs=new Float32Array(position.count*5);
  for(let i=0;i<position.count;i++){attrs.set(attribs.normal.subarray(3*i,3*i+3),5*i);attrs.set(attribs.uv.subarray(2*i,2*i+2),5*i+3);}
  if(!MeshoptSimplifier.supported)throw Error('Этот браузер не поддерживает WebAssembly.');
  await MeshoptSimplifier.ready;
  const target=Math.max(3,Math.floor(count/3*ratio)*3);
  const [next,error]=MeshoptSimplifier.simplifyWithAttributes(indices,attribs.position,3,attrs,5,[.3,.3,.3,1,1],null,target,errorLimit,['LockBorder']);
  if(!next.length||next.length>=count)throw Error('При текущем лимите ошибки и охране границ сетку не удалось упростить.');
  const [remap,vertices]=MeshoptSimplifier.compactMesh(next);
  const result=new T.BufferGeometry();
  for(const [key,values] of Object.entries(attribs)){
   const size=source.attributes[key].itemSize,packed=new Float32Array(vertices*size);
   for(let i=0;i<position.count;i++)if(remap[i]<vertices)for(let j=0;j<size;j++)packed[remap[i]*size+j]=values[i*size+j];
   result.setAttribute(key,new T.BufferAttribute(packed,size));
  }
  result.setIndex(new T.BufferAttribute(vertices<=65535?Uint16Array.from(next):next,1));
  result.computeTangents();result.computeBoundingSphere();result.computeBoundingBox();
  return {geometry:result,before:count/3,after:next.length/3,vertices,error,target:target/3};
 }finally{source.dispose();}
}
