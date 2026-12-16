"""Bind-space microrelief for an existing glTF UV atlas, offline only."""
import numpy as np
from .surface_paint import noise3


def height_gradient(q, seed):
    """Height field in meters. Central differences in object space."""
    def h(x):
        broad = noise3(x, 35, seed+71)-.5
        grain = noise3(x, 105, seed+72)-.5
        pores = np.maximum(0., .34-noise3(x, 260, seed+73))
        return .00065*broad + .00035*grain - .0005*pores**2
    eps=.00015
    return np.column_stack([(h(q+axis)-h(q-axis))/(2*eps) for axis in np.eye(3)*eps])


def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)


def source_normals(p, source, faces, mode='area'):
    # Match File.mesh: accumulate oriented triangle area on original vertices,
    # before UV splitting, so chart boundaries do not split geometric normals.
    a,b,c=p[source[faces]].transpose(1,0,2)
    n=np.zeros_like(p,dtype=float)
    cross=np.cross(b-a,c-a)
    if mode=='area':
        np.add.at(n,source[faces].ravel(),np.repeat(cross,3,axis=0))
    elif mode=='area_angle':
        for i,(x,y,z) in enumerate(((a,b,c),(b,c,a),(c,a,b))):
            u,v=y-x,z-x
            angle=np.arctan2(np.linalg.norm(np.cross(u,v),axis=1),np.einsum("ij,ij->i",u,v))
            np.add.at(n,source[faces[:,i]],cross*angle[:,None])
    else:
        raise ValueError('Unknown normal weighting mode')
    n[np.linalg.norm(n,axis=1)<1e-10]=[0,1,0]
    return unit(n)[source]


def tangent_normal(gradient, n, dpdu, dpdv):
    """Use increasing exported U/V, respecting reflected charts."""
    n=unit(n)
    tangent=unit(dpdu-n*np.sum(dpdu*n,axis=-1,keepdims=True))
    cross=np.cross(n,tangent)
    handed=np.where(np.sum(cross*dpdv,axis=-1,keepdims=True)<0,-1.,1.)
    bitangent=cross*handed
    slope_u=np.sum(gradient*tangent,axis=-1)
    slope_v=np.sum(gradient*bitangent,axis=-1)
    return unit(np.stack([-slope_u,-slope_v,np.ones_like(slope_u)],axis=-1))


def bake_normal(p, faces, uv, normals, size, valid, seed, sampler=None):
    """Rasterize the exact UV layout used for albedo. Default to neutral.
    No cross-island finite differences; all height samples are in 3D.
    """
    normal=np.empty((size,size,3),np.uint8); normal[:]=[128,128,255]
    seen=np.zeros((size,size),bool)
    max_angle=0.; degenerate=0
    pending=[]; count=0
    def flush():
        nonlocal pending,count,max_angle
        if not pending: return
        yy,xx,q,n,du,dv=[np.concatenate(v,axis=0) for v in zip(*pending)]
        v=tangent_normal(height_gradient(q,seed),n,du,dv) if sampler is None else sampler(q,n,du,dv)
        if not np.isfinite(v).all(): raise ValueError('Nonfinite atlas normal')
        max_angle=max(max_angle,float(np.degrees(np.arccos(np.clip(v[:,2],-1,1))).max()))
        normal[yy,xx]=np.uint8(np.clip(v*.5+.5,0,1)*255+.5)
        seen[yy,xx]=True
        pending=[]; count=0
    for tri in faces:
        q=uv[tri]*size-.5
        a,b=q[1]-q[0],q[2]-q[0]
        det=a[0]*b[1]-a[1]*b[0]
        if abs(det)<1e-10:
            degenerate+=1; continue
        lo=np.maximum(0,np.ceil(q.min(0)).astype(int)); hi=np.minimum(size-1,np.floor(q.max(0)).astype(int))
        if np.any(hi<lo): continue
        x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1))
        dx,dy=x-q[0,0],y-q[0,1]
        u=(dx*b[1]-dy*b[0])/det; v=(a[0]*dy-a[1]*dx)/det
        mask=(u>=-1e-7)&(v>=-1e-7)&(u+v<=1+1e-7)
        if not mask.any(): continue
        yy,xx=y[mask],x[mask]; u,v=u[mask,None],v[mask,None]
        e,f=p[tri[1]]-p[tri[0]],p[tri[2]]-p[tri[0]]
        xyz=p[tri[0]]+u*e+v*f
        n=normals[tri[0]]+u*(normals[tri[1]]-normals[tri[0]])+v*(normals[tri[2]]-normals[tri[0]])
        du=(b[1]*e-a[1]*f)/det; dv=(-b[0]*e+a[0]*f)/det
        pending.append((yy,xx,xyz,n,np.broadcast_to(du,xyz.shape),np.broadcast_to(dv,xyz.shape)))
        count+=len(yy)
        if count>=90000: flush()
    flush()
    if not np.array_equal(seen,valid): raise ValueError('Normal map coverage does not match color atlas')
    return normal,dict(normalCovered=int(seen.sum()),normalDegenerateUV=degenerate,normalMaxAngleDeg=round(max_angle,3))
