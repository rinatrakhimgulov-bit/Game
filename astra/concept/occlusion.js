import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

// Near-field accessibility in bind space. Bake on demand, without holding the
// UI thread during ray batches. The same point/normal uses the same hemisphere
// on both sides of UV borders. Preserve source vertex paint and alpha.
const original=new WeakMap();
export function clearAO(meshes){
  for(const m of meshes){
    if(!original.has(m))continue;
    const {color,enabled}=original.get(m);
    if(color)m.geometry.setAttribute('color',color);else m.geometry.deleteAttribute('color');
    m.material.vertexColors=enabled;m.material.needsUpdate=true;
    original.delete(m);
  }
}
export async function bakeAO(meshes,intensity,progress){
  clearAO(meshes);
  const parts=meshes.filter(m=>m.visible&&m.isSkinnedMesh);
  const geometry=new T.BufferGeometry(),positions=[],indices=[];
  for(const m of parts){
    const g=m.geometry,base=positions.length/3,idx=g.index;
    for(const n of g.attributes.position.array)positions.push(n);
    const count=Math.min(idx.count,g.drawRange.count);
    for(let i=0;i<count;i++)indices.push(base+idx.getX(i+g.drawRange.start));
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  const tree=new MeshBVH(geometry,{maxLeafTris:8});
  const ray=new T.Ray(),normal=new T.Vector3(),tangent=new T.Vector3(),bitangent=new T.Vector3();
  const rays=16, scratch=[], kernel=[];
  for(let i=0;i<rays;i++){
    const r=Math.sqrt((i+.5)/rays),theta=i*2.39996323;
    kernel.push([r*Math.cos(theta),r*Math.sin(theta),Math.sqrt(1-r*r)]);
  }
  let done=0;
  for(const m of parts){
    const {position,normal:n,color}=m.geometry.attributes;
    const out=color?color.clone():new T.Float32BufferAttribute(new Float32Array(position.count*3).fill(1),3);
    for(let i=0;i<position.count;i++,done++){
      if(done%1800===0){
        progress(done/(positions.length/3));
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      normal.fromBufferAttribute(n,i).normalize();
      ray.origin.fromBufferAttribute(position,i).addScaledVector(normal,.001);
      tangent.set(0,Math.abs(normal.y)<.9?1:0,Math.abs(normal.y)<.9?0:1).cross(normal).normalize();
      bitangent.crossVectors(normal,tangent);
      let occlusion=0;
      for(const [x,y,z] of kernel){
        ray.direction.copy(normal).multiplyScalar(z).addScaledVector(tangent,x).addScaledVector(bitangent,y);
        const h=tree.raycastFirst(ray,T.DoubleSide,.0003,.095);
        if(h)occlusion+=1-h.distance/.095;
      }
      const f=Math.max(.16,1-intensity*occlusion/rays);
      out.setXYZ(i,out.getX(i)*f,out.getY(i)*f,out.getZ(i)*f);
    }
    scratch.push({m,out,color,enabled:m.material.vertexColors});
  }
  for(const entry of scratch){
    const {m,out}=entry;
    original.set(m,entry);
    m.geometry.setAttribute('color',out);
    m.material.vertexColors=true;m.material.needsUpdate=true;
  }
  geometry.dispose();
  return {rays:done*rays,vertices:done};
}
