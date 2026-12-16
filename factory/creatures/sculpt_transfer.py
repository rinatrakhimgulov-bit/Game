"""A8.1 high-to-low surface transfer using existing VTK and xatlas.
Triangle reduction is not animation-directed quad retopology. Closest-surface
transfer is bounded by distance and orientation, not a full cage ray baker.
"""
import numpy as np
from vtkmodules.vtkCommonCore import reference
from vtkmodules.vtkCommonDataModel import vtkStaticCellLocator
from vtkmodules.vtkFiltersCore import vtkDecimatePro
from vtkmodules.util.numpy_support import vtk_to_numpy
from surface import poly
from compile_asset import ensure
from .geometry import topology
from .normal_atlas import source_normals, unit

class Surface:
    def __init__(self,p,t):
        self.p=np.asarray(p,float)
        self.t=np.asarray(t,int)
        self.mesh=poly(self.p,self.t)
        self.locator=vtkStaticCellLocator()
        self.locator.SetDataSet(self.mesh);self.locator.BuildLocator()
    def nearest(self,q):
        q=np.asarray(q,float);closest=np.empty_like(q);ids=np.empty(len(q),int);dist=np.empty(len(q))
        c=[0.,0.,0.];cid=reference(0);sub=reference(0);d=reference(0.)
        for i,v in enumerate(q):
            self.locator.FindClosestPoint(v,c,cid,sub,d)
            closest[i]=c;ids[i]=int(cid);dist[i]=float(d)
        ensure((ids>=0).all() and (ids<len(self.t)).all() and np.isfinite(dist).all(),"Surface correspondence failed")
        tri=self.t[ids];a,b,c=self.p[tri].transpose(1,0,2)
        e=b-a;f=c-a;v=closest-a
        ee=np.einsum("ij,ij->i",e,e);ff=np.einsum("ij,ij->i",f,f);ef=np.einsum("ij,ij->i",e,f)
        ve=np.einsum("ij,ij->i",v,e);vf=np.einsum("ij,ij->i",v,f)
        den=ee*ff-ef*ef
        ensure((den>1e-25).all(),"Degenerate source triangle")
        u=(ve*ff-vf*ef)/den;w=(vf*ee-ve*ef)/den
        bary=np.maximum(0,np.column_stack([1-u-w,u,w]))
        bary/=bary.sum(axis=1,keepdims=True)
        return tri,bary,np.sqrt(np.maximum(0,dist))
    def sample(self,q,attribute):
        tri,bary,dist=self.nearest(q)
        return np.einsum("ij,ijk->ik",bary,np.asarray(attribute)[tri]),dist

def reduce_sculpt(p,t,w,target=18000):
    ensure(4<=target<len(t) and len(t)<=180000,"High/low face budget")
    ensure(topology(p,t)==dict(boundary=0,nonManifold=0,components=1),"High sculpt must be a closed connected surface")
    source=Surface(p,t)
    reduce=vtkDecimatePro()
    reduce.SetInputData(source.mesh);reduce.SetTargetReduction(1-target/len(t))
    reduce.PreserveTopologyOn();reduce.SplittingOff();reduce.BoundaryVertexDeletionOff();reduce.Update()
    mesh=reduce.GetOutput()
    q=vtk_to_numpy(mesh.GetPoints().GetData()).astype(float)
    f=vtk_to_numpy(mesh.GetPolys().GetConnectivityArray()).reshape(-1,3).astype(int)
    ensure(len(f)<=target*1.1 and len(f)<len(t),"Reduction failed to reach budget")
    ensure(topology(q,f)==dict(boundary=0,nonManifold=0,components=1),"Reduction changed surface topology")
    low=Surface(q,f)
    # Bidirectional vertex-to-triangle distance, sampled deterministically.
    _,_,from_high=low.nearest(p[::max(1,len(p)//20000)])
    ww,from_low=source.sample(q,w)
    ww=np.maximum(0,ww);ensure((ww.sum(1)>0).all(),"Invalid transferred weights")
    ww/=ww.sum(1,keepdims=True)
    max_dist=max(float(from_high.max()),float(from_low.max()))
    ensure(max_dist<=.015 and np.quantile(from_high,.95)<=.006,"Reduction exceeds 15 mm / 6 mm p95 surface budget")
    stats=dict(highFaces=len(t),lowFaces=len(f),highVertices=len(p),lowVertices=len(q),
               highToLowP95Mm=float(np.quantile(from_high,.95)*1000),maxSampleDistanceMm=max_dist*1000,
               weightsNormalized=bool(np.allclose(ww.sum(1),1)),**topology(q,f))
    return q,f,ww,stats

class NormalTransfer:
    def __init__(self,p,t,mode="area_angle",limit=.015):
        self.surface=Surface(p,t)
        self.normals=source_normals(p,np.arange(len(p)),t,mode)
        self.limit=limit
        self.total=0;self.rejected=0;self.error_before=0.;self.error_after=0.;self.max_distance=0.
    def __call__(self,q,n,du,dv):
        n=unit(n)
        tangent=unit(du-n*np.sum(du*n,axis=1,keepdims=True))
        cross=np.cross(n,tangent)
        bitangent=cross*np.where(np.sum(cross*dv,axis=1,keepdims=True)<0,-1.,1.)
        high,dist=self.surface.sample(q,self.normals);high=unit(high)
        facing=np.sum(high*n,axis=1)
        accepted=(dist<=self.limit)&(facing>.45)&(np.linalg.norm(tangent,axis=1)>.9)
        v=np.stack([np.sum(high*tangent,axis=1),np.sum(high*bitangent,axis=1),facing],axis=1)
        v=unit(v);v[~accepted]=[0,0,1]
        # Verify the quantized tangent-space normal reconstructed into object space.
        decoded=unit(np.floor(np.clip(v*.5+.5,0,1)*255+.5)/255*2-1)
        restored=unit(tangent*decoded[:,0,None]+bitangent*decoded[:,1,None]+n*decoded[:,2,None])
        self.error_before+=float(np.degrees(np.arccos(np.clip(facing[accepted],-1,1))).sum())
        self.error_after+=float(np.degrees(np.arccos(np.clip(np.sum(restored[accepted]*high[accepted],axis=1),-1,1))).sum())
        self.total+=len(q);self.rejected+=int((~accepted).sum())
        self.max_distance=max(self.max_distance,float(dist[accepted].max(initial=0)))
        return v
    def report(self):
        accepted=self.total-self.rejected
        ensure(accepted>0 and accepted/self.total>=.98,"High-low normal transfer coverage below 98%")
        return dict(transferTexels=self.total,transferRejected=self.rejected,transferCoverage=accepted/self.total,
                    transferMaxDistanceMm=self.max_distance*1000,
                    meanNormalErrorBeforeDeg=self.error_before/accepted,meanNormalErrorAfterDeg=self.error_after/accepted,
                    method="closest_triangle_barycentric_v1",tangentBasis="per_triangle_uv_derivative",visualApproved=False)
