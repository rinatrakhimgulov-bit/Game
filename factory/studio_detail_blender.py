"""S2 offline high-poly sculpt and geometric normal transfer.

Runs in Blender; imports/exports plain NumPy arrays. No human template,
no runtime dependencies, no changes to low-poly skin or topology.
"""
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)

def normals(p,t):
    n=np.zeros_like(p)
    np.add.at(n,t.ravel(),np.repeat(np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]),3,axis=0))
    return unit(n)

def surface(p,t,levels):
    mesh=bpy.data.meshes.new("Detail master")
    mesh.from_pydata(p.tolist(),[],t.tolist());mesh.update()
    bm=bmesh.new();bm.from_mesh(mesh)
    for _ in range(levels):
        bmesh.ops.subdivide_edges(bm,edges=list(bm.edges),cuts=1,use_grid_fill=True)
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.to_mesh(mesh);bm.free();mesh.calc_loop_triangles()
    q=np.array([v.co[:] for v in mesh.vertices],float)
    f=np.array([a.vertices[:] for a in mesh.loop_triangles],int)
    bpy.data.meshes.remove(mesh)
    return q,f

def detail(p,t,brushes):
    n=normals(p,t);height=np.zeros(len(p))
    for b in brushes:
        c=np.asarray(b["center"]);r=np.asarray(b["radius"]);a=np.asarray(b["axis"])
        d=p-c;u=np.clip(np.linalg.norm(d/r,axis=1),0,1)
        fall=(1-u*u)**3
        phase=(d@a)*2*np.pi/b["wavelength"]
        if b["type"]=="ridge": h=np.cos(phase)
        elif b["type"]=="groove": h=-np.exp(-8*np.sin(phase/2)**2)
        elif b["type"]=="nodules":
            side=np.cross(a,np.eye(3)[np.argmin(abs(a))]);side/=np.linalg.norm(side)
            h=(.5+.5*np.cos(phase))*(.5+.5*np.cos(d@side*2*np.pi/b["wavelength"]))
        elif b["type"]=="raise": h=np.ones(len(p))
        else: raise ValueError("Unknown brush")
        height+=b["depth"]*fall*h
    return p+n*height[:,None],height

def main():
    import json
    bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
    a,settings,out=sys.argv[sys.argv.index("--")+1:]
    a=np.load(a,allow_pickle=False);cfg=json.load(open(settings))
    p,t=a["p"],a["t"]
    hp,ht=surface(p,t,cfg["levels"])
    assert len(ht)<=500000 and len(ht)==len(t)*4**cfg["levels"],"Subdivision budget/topology"
    q,h=detail(hp,ht,cfg["brushes"])
    bn=normals(hp,ht);hn=normals(q,ht)
    an=np.cross(hp[ht[:,1]]-hp[ht[:,0]],hp[ht[:,2]]-hp[ht[:,0]])
    dn=np.cross(q[ht[:,1]]-q[ht[:,0]],q[ht[:,2]]-q[ht[:,0]])
    area=np.linalg.norm(an,axis=1);good=area>1e-12
    ratio=np.linalg.norm(dn[good],axis=1)/area[good]
    dot=(unit(an[good])*unit(dn[good])).sum(1)
    assert good.all() and ratio.min()>.5 and ratio.max()<2 and dot.min()>.5,"High-poly brush folds or degeneracy"
    # Export an actual editable Blender master (not a generated image).
    mesh=bpy.data.meshes.new("High detail");mesh.from_pydata(q.tolist(),[],ht.tolist());mesh.update()
    obj=bpy.data.objects.new("Astra high detail",mesh);bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT");obj.select_set(True);bpy.context.view_layer.objects.active=obj
    bpy.ops.wm.save_as_mainfile(filepath=out+"/master.blend",compress=True)
    # Samples from low-poly UV rasterizer: exact source triangle barycentric positions.
    samples=a["samples"];n=a["normals"];du=a["du"];dv=a["dv"]
    tree=BVHTree.FromPolygons(q.tolist(),ht.tolist(),all_triangles=True,epsilon=0.)
    base=BVHTree.FromPolygons(hp.tolist(),ht.tolist(),all_triangles=True,epsilon=0.)
    result=np.empty_like(samples);reference=np.empty_like(samples)
    distance=np.zeros(len(samples));miss=0
    reach=max(.003,sum(abs(b["depth"]) for b in cfg["brushes"])*2+.002)
    for i,(point,normal) in enumerate(zip(samples,n)):
        v=Vector(point);d=Vector(normal)
        # Project onto the detailed surface along the interpolated low-poly normal.
        # Compare against a no-detail master to isolate the actual sculpt contribution.
        for bvh,vtx,vn,target in ((tree,q,hn,result),(base,hp,bn,reference)):
            loc,_,idx,dist=bvh.ray_cast(v+d*reach,-d,reach*2)
            if loc is None:
                miss+=1
                loc,_,idx,dist=bvh.find_nearest(v)
            assert loc is not None
            if bvh is tree:distance[i]=np.linalg.norm(np.asarray(loc)-point)
            tri=ht[idx];x=vtx[tri];edge=(x[1:]-x[0]).T
            uv=np.linalg.lstsq(edge,np.asarray(loc)-x[0],rcond=None)[0]
            w=np.maximum([1-uv.sum(),*uv],0);w/=w.sum()
            target[i]=w@vn[tri]
    tangent=unit(du-n*np.sum(du*n,axis=1,keepdims=True))
    cross=np.cross(n,tangent)
    bitangent=cross*np.where((cross*dv).sum(1,keepdims=True)<0,-1.,1.)
    def project(x):
        x=unit(x)
        return unit(np.column_stack([(x*tangent).sum(1),(x*bitangent).sum(1),(x*n).sum(1)]))
    result=project(result);reference=project(reference)
    assert np.isfinite(result).all() and (result[:,2]>0).all(),"Back-facing projected normals"
    angle=np.degrees(np.arccos(np.clip((result*reference).sum(1),-1,1)))
    np.savez(out+"/detail.npz",normal=result,baseline=reference,distance=distance,
             highVertices=len(q),highTriangles=len(ht),maxMove=float(abs(h).max()),miss=miss,
             minAreaRatio=ratio.min(),maxAreaRatio=ratio.max(),minNormalDot=dot.min(),
             meanDetailAngle=float(angle.mean()),maxDetailAngle=float(angle.max()),version=bpy.app.version_string)
    print("S2 master",len(ht),"triangles, projected",len(samples),"texels",flush=True)
if __name__=="__main__":main()
