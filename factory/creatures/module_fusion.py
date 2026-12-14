"""Offline solid assembly of authored modules using Manifold3D.

Only combine parts with identical rigid joint weights and one material.
Do not weld skin across independently animated joints. Fail closed: source
groups are never mutated unless the exact boolean and every gate pass.
"""
import numpy as np
from .geometry import topology

def require(ok, message):
    if not ok:
        raise ValueError(message)

def oriented_volume(p,t):
    a,b,c=p[t].transpose(1,0,2)
    return float(np.einsum("ij,ij->i",a,np.cross(b,c)).sum()/6)

def validate(p,t):
    require(p.ndim==2 and p.shape[1]==3 and np.isfinite(p).all(),"Invalid module points")
    require(t.ndim==2 and t.shape[1]==3 and t.dtype.kind in "iu" and len(t)>0
            and t.min()>=0 and t.max()<len(p),"Invalid module triangles")
    a,b,c=p[t].transpose(1,0,2)
    require(np.min(np.linalg.norm(np.cross(b-a,c-a),axis=1))>1e-12,"Degenerate module triangle")
    data=topology(p,t)
    require(not data["boundary"] and not data["nonManifold"] and data["components"]==1,
            "Expected one closed manifold solid")
    return data

def fuse_group(parts,name):
    import manifold3d as mf
    require(name in parts.groups,"Missing module group "+name)
    items=parts.groups[name]
    require(2<=len(items)<=12,"Expected 2–12 component solids")
    solids=[]; bounds=[]; volumes=[]; counts=[]; joint=None
    for p,t,w in items:
        p=np.asarray(p,dtype=float); t=np.asarray(t)
        validate(p,t)
        require(w.shape==(len(p),len(parts.rig.names)) and np.isfinite(w).all(),"Invalid skin data")
        candidate=int(np.argmax(w[0]))
        expected=np.eye(len(parts.rig.names))[candidate]
        require(np.allclose(w,expected[None,:],atol=1e-8,rtol=0),"Only rigid shared-joint fusion is supported")
        require(joint is None or candidate==joint,"Different joints: preserve separate modules")
        joint=candidate
        vol=oriented_volume(p,t)
        require(abs(vol)>1e-12,"Empty solid volume")
        if vol<0: t=t[:,[0,2,1]]
        obj=mf.Manifold(mf.Mesh(vert_properties=np.ascontiguousarray(p,dtype=np.float32),
                                tri_verts=np.ascontiguousarray(t,dtype=np.uint32)))
        require(obj.status()==mf.Error.NoError and not obj.is_empty(),"Manifold rejected source component")
        solids.append(obj); bounds.append([p.min(0),p.max(0)]); volumes.append(abs(vol)); counts.append(len(t))
    merged=mf.Manifold.batch_boolean(solids,mf.OpType.Add)
    require(merged.status()==mf.Error.NoError and not merged.is_empty(),"Boolean union failed")
    mesh=merged.to_mesh()
    p=np.asarray(mesh.vert_properties[:,:3],dtype=float).copy()
    t=np.asarray(mesh.tri_verts,dtype=np.int64).copy()
    data=validate(p,t)
    require(len(t)<=2*sum(counts) and len(p)<65536,"Fusion exceeds mesh budget")
    vol=oriented_volume(p,t)
    require(.999*max(volumes)<=vol<=1.001*sum(volumes),"Union volume outside bounds")
    # Require genuine overlap, rather than relabelling disjoint/tangent surfaces.
    require(vol < sum(volumes)*(1-1e-5),"No measurable internal volume removed")
    bb=np.asarray(bounds)
    require(np.allclose(p.min(0),bb[:,0].min(0),atol=2e-6,rtol=0)
            and np.allclose(p.max(0),bb[:,1].max(0),atol=2e-6,rtol=0),"Union changed exterior extent")
    w=np.repeat(np.eye(len(parts.rig.names))[joint:joint+1],len(p),axis=0)
    report=dict(backend="manifold3d",module=name,sourceSolids=len(items),sourceTriangles=sum(counts),
                resultTriangles=len(t),sourceVolumeM3=sum(volumes),unionVolumeM3=vol,
                removedInternalVolumeM3=sum(volumes)-vol,joint=parts.rig.names[joint],
                material=parts.mats[name],**data)
    parts.groups[name]=[(p,t,w)]
    return report
