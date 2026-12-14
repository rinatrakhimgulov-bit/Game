"""M2: compare two local seam finishing backends, keep exact M1 if neither passes."""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
from .module_fusion import fuse_group, validate, oriented_volume

def graph(t,n):
    edges=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),axis=1),axis=0)
    a,b=edges.T
    adj=coo_matrix((np.ones(2*len(a)),(np.r_[a,b],np.r_[b,a])),shape=(n,n)).tocsr()
    return adj

def normals(p,t):
    a,b,c=p[t].transpose(1,0,2)
    cross=np.cross(b-a,c-a)
    return cross/np.maximum(np.linalg.norm(cross,axis=1,keepdims=True),1e-20)

def seam_edges(t,mask):
    e=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),axis=1)
    f=np.tile(np.arange(len(t)),3)
    order=np.lexsort((e[:,1],e[:,0]))
    e=e[order]; f=f[order]
    if not np.all(e[::2]==e[1::2]): raise ValueError("Nonmanifold edge adjacency")
    keep=mask[e[::2]].any(axis=1)
    return e[::2][keep], f.reshape(-1,2)[keep]

def roughness(p,t,e,f):
    n=normals(p,t)
    angle=np.arccos(np.clip(np.sum(n[f[:,0]]*n[f[:,1]],axis=1),-1,1))
    w=np.linalg.norm(p[e[:,0]]-p[e[:,1]],axis=1)
    return float(np.degrees(np.average(angle,weights=w)))

def taubin(p,adj):
    v=p.copy(); degree=np.asarray(adj.sum(axis=1)).reshape(-1,1)
    for _ in range(5):
        for factor in (.45,-.47):
            v+=factor*(adj@v/degree-v)
    return v

def vtk_sinc(p,t):
    from vtkmodules.vtkCommonDataModel import vtkPolyData,vtkCellArray
    from vtkmodules.vtkCommonCore import vtkPoints
    from vtkmodules.vtkFiltersCore import vtkWindowedSincPolyDataFilter
    from vtkmodules.util.numpy_support import numpy_to_vtk,numpy_to_vtkIdTypeArray,vtk_to_numpy
    points=vtkPoints(); points.SetData(numpy_to_vtk(p,deep=True))
    cells=vtkCellArray()
    cells.SetData(numpy_to_vtkIdTypeArray(np.arange(0,3*len(t)+1,3,dtype=np.int64),deep=True),
                  numpy_to_vtkIdTypeArray(np.ascontiguousarray(t.ravel(),dtype=np.int64),deep=True))
    mesh=vtkPolyData();mesh.SetPoints(points);mesh.SetPolys(cells)
    smooth=vtkWindowedSincPolyDataFilter();smooth.SetInputData(mesh)
    smooth.SetNumberOfIterations(15);smooth.SetPassBand(.18)
    smooth.NormalizeCoordinatesOn();smooth.BoundarySmoothingOff()
    smooth.FeatureEdgeSmoothingOff();smooth.NonManifoldSmoothingOff();smooth.Update()
    out=smooth.GetOutput()
    if out.GetNumberOfPoints()!=len(p): raise ValueError("VTK changed vertex count")
    return vtk_to_numpy(out.GetPoints().GetData()).astype(float)

def finish_group(parts,name,backends=None):
    original=parts.groups[name]
    sources=np.vstack([q[0] for q in original])
    # Restore pre-fusion data if any unexpected failure occurs.
    try:
        m1=fuse_group(parts,name)
        p,t,w=parts.groups[name][0]
        adj=graph(t,len(p))
        new=cKDTree(sources).query(p)[0]>2e-6
        mask=new.copy()
        for _ in range(2): mask|=np.asarray(adj@mask.astype(float))>0
        # Keep outer silhouette extrema fixed and constrain changes to 0.7 mm.
        extreme=((abs(p-p.min(0))<2e-6)|(abs(p-p.max(0))<2e-6)).any(axis=1)
        movable=mask&~extreme
        e,f=seam_edges(t,mask)
        report=dict(fusion=m1,selected="exact_manifold",seamVertices=int(new.sum()),
                    movableVertices=int(movable.sum()),candidates=[])
        if not len(e) or not movable.any(): return report
        base=roughness(p,t,e,f);report["baselineAngleDeg"]=base
        vol=oriented_volume(p,t); n=normals(p,t)
        best=(base,p)
        methods=backends if backends is not None else [("scipy_taubin",lambda:taubin(p,adj)),("vtk_sinc",lambda:vtk_sinc(p,t))]
        for label,method in methods:
            row={"backend":label}
            try:
                raw=np.asarray(method(),float)
                if raw.shape!=p.shape or not np.isfinite(raw).all(): raise ValueError("Invalid backend result")
                d=raw-p;d[~movable]=0
                d*=np.minimum(1,.0007/np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-20))
                # Try several strengths; do not assume one smoothing coefficient fits all meshes.
                for strength in (1.,.5,.25):
                    q=p+d*strength
                    try:
                        validate(q,t)
                        if (np.sum(normals(q,t)*n,axis=1)<.5).any(): raise ValueError("Face rotation >60 degrees")
                        if abs(oriented_volume(q,t)/vol-1)>.01: raise ValueError("Volume drift >1%")
                        if not np.allclose([q.min(0),q.max(0)],[p.min(0),p.max(0)],rtol=0,atol=2e-6): raise ValueError("Bounds drift")
                        import manifold3d as mf
                        check=mf.Manifold(mf.Mesh(vert_properties=np.ascontiguousarray(q,dtype=np.float32),tri_verts=np.ascontiguousarray(t,dtype=np.uint32)))
                        if check.status()!=mf.Error.NoError or check.is_empty(): raise ValueError("Solid rejected")
                        score=roughness(q,t,e,f)
                        row.setdefault("valid",[]).append(dict(strength=strength,angleDeg=score,maxMoveMm=float(np.linalg.norm(q-p,axis=1).max()*1000)))
                        if score<best[0] and score<=base*.97:
                            best=(score,q);report["selected"]=label;report["strength"]=strength
                    except ValueError as exc:
                        row.setdefault("rejected",[]).append(dict(strength=strength,reason=str(exc)))
            except (ValueError,RuntimeError,ImportError) as exc:
                row["error"]=str(exc)
            report["candidates"].append(row)
        report["resultAngleDeg"]=best[0]
        report["maxMoveMm"]=float(np.linalg.norm(best[1]-p,axis=1).max()*1000)
        parts.groups[name]=[(best[1],t,w)]
        return report
    except Exception:
        parts.groups[name]=original
        raise
