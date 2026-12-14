"""Blender surface processing backend for S1; arrays in Astra Y-up meters.

Voxel remesh + decimation, transfer skin by closest point on source triangle.
No Blender rig conversion, no human template, no changes to original GLB.
"""
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def volume(p,t):
    a,b,c=p[t].transpose(1,0,2)
    return abs(float(np.einsum("ij,ij->i",a,np.cross(b,c)).sum()/6))
def main():
    source,dest,voxel,target=sys.argv[sys.argv.index("--")+1:]
    voxel=float(voxel);target=int(target)
    a=np.load(source,allow_pickle=False);p,t,w=a["p"],a["t"],a["w"]
    bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
    mesh=bpy.data.meshes.new("AstraModule");mesh.from_pydata(p.tolist(),[],t.tolist());mesh.update()
    obj=bpy.data.objects.new("AstraModule",mesh);bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj;obj.select_set(True)
    mod=obj.modifiers.new("OpenVDB voxel surface","REMESH");mod.mode="VOXEL";mod.voxel_size=voxel
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.mode_set(mode="OBJECT") if obj.mode!="OBJECT" else None
    obj.data.calc_loop_triangles()
    faces=len(obj.data.loop_triangles)
    if faces>target:
        mod=obj.modifiers.new("LOD decimation","DECIMATE");mod.ratio=target/faces;mod.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bm=bmesh.new();bm.from_mesh(obj.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free()
    obj.data.calc_loop_triangles()
    q=np.asarray([v.co[:] for v in obj.data.vertices],float);u=np.asarray([x.vertices[:] for x in obj.data.loop_triangles],int)
    assert len(u)>0 and len(u)<=target*1.1 and np.isfinite(q).all(),"Invalid remesh"
    bvh=BVHTree.FromPolygons(p.tolist(),t.tolist(),all_triangles=True,epsilon=0.)
    output=np.zeros((len(q),w.shape[1]));worst=0.
    for i,point in enumerate(q):
        loc,normal,idx,d=bvh.find_nearest(Vector(point))
        assert loc is not None
        worst=max(worst,d)
        v=p[t[idx]];e=(v[1:]-v[0]).T
        bary=np.linalg.lstsq(e,np.asarray(loc)-v[0],rcond=None)[0]
        b=np.maximum([1-bary.sum(),*bary],0);b/=b.sum()
        output[i]=b@w[t[idx]]
    assert np.isfinite(output).all() and (output>=0).all() and np.allclose(output.sum(1),1)
    np.savez(dest,p=q,t=u,w=output,maxDistance=worst,volumeRatio=volume(q,u)/volume(p,t),version=bpy.app.version_string)
    print("S1 Blender remesh",len(t),"->",len(u),"triangles, transfer mm",worst*1000,flush=True)
if __name__=="__main__":main()
