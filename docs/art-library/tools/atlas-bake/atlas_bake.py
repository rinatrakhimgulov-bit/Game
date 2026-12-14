"""CPU position-map bake for an existing unique glTF UV layout (v down).
No new UV unwrapping, skinning, or runtime changes. Uncovered pixels are padded.
"""
import numpy as np
from scipy.ndimage import distance_transform_edt
from PIL import Image


def position_map(p, t, uv, size):
    pos = np.full((size,size,3), np.nan, np.float32)
    overlap = np.zeros((size,size),bool)
    for tri in t:
        q = uv[tri]*size-.5
        a,b = q[1]-q[0],q[2]-q[0]
        det = a[0]*b[1]-a[1]*b[0]
        if abs(det)<1e-10: continue
        lo = np.maximum(0,np.ceil(q.min(0)).astype(int))
        hi = np.minimum(size-1,np.floor(q.max(0)).astype(int))
        if np.any(hi<lo): continue
        x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1))
        dx,dy=x-q[0,0],y-q[0,1]
        u=(dx*b[1]-dy*b[0])/det; v=(a[0]*dy-a[1]*dx)/det
        inside=(u>=-1e-7)&(v>=-1e-7)&(u+v<=1+1e-7)
        yy,xx=y[inside],x[inside]
        xyz=p[tri[0]]+u[inside,None]*(p[tri[1]]-p[tri[0]])+v[inside,None]*(p[tri[2]]-p[tri[0]])
        old=pos[yy,xx]
        conflict=np.isfinite(old[:,0])&(np.linalg.norm(old-xyz,axis=1)>.002)
        overlap[yy[conflict],xx[conflict]]=True
        pos[yy,xx]=xyz
    valid=np.isfinite(pos[:,:,0])
    if not valid.any(): raise ValueError('UV atlas covers no texels')
    return pos,valid,overlap


def noise3(p,freq,seed):
    q=p*freq; i=np.floor(q).astype(np.int64); f=q-i; f=f*f*(3-2*f)
    result=np.zeros(len(p))
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1):
                k=i+[dx,dy,dz]
                h=(k[:,0]*73856093 ^ k[:,1]*19349663 ^ k[:,2]*83492791 ^ int(seed)*2654435761)&0xffffffff
                h=((h^(h>>13))*1274126177)&0xffffffff
                result+=((h^(h>>16))&65535)/65535.*np.prod(np.where([dx,dy,dz],f,1-f),axis=1)
    return result


def paint(p,seed=913):
    broad=noise3(p,12,seed); fine=noise3(p,95,seed+7); pores=noise3(p,420,seed+9)
    warp=np.column_stack([noise3(p,12,seed+k)-.5 for k in (21,22,23)])*.026
    vein=np.clip(1-abs(noise3(p+warp,22,seed+31)-.5)/.027,0,1)
    rgb=(.78+.22*broad+.10*(fine-.5))[:,None]*np.array([[.57,.50,.42]])
    rgb*=1-vein[:,None]*[.28,.45,.32]
    rgb*=1-.15*np.clip((.7-p[:,1])/.7,0,1)[:,None]
    rough=np.clip(.75+.17*(fine-.5)+.08*(pores-.5),.55,.95)
    return np.clip(rgb,0,1),rough


def bake(p,t,uv,size=2048,seed=913,padding=8):
    pos,valid,overlap=position_map(p,t,uv,size)
    if overlap.any(): raise ValueError(f'UV position conflicts: {overlap.sum()} texels')
    rgb,rough=paint(pos[valid],seed)
    albedo=np.zeros((size,size,3),np.uint8); albedo[valid]=np.uint8(rgb*255+.5)
    gloss=np.zeros((size,size),np.uint8); gloss[valid]=np.uint8(rough*255+.5)
    dist,ids=distance_transform_edt(~valid,return_indices=True)
    rim=(~valid)&(dist<=padding)
    albedo[rim]=albedo[ids[0][rim],ids[1][rim]]; gloss[rim]=gloss[ids[0][rim],ids[1][rim]]
    return albedo,gloss,dict(size=size,covered=int(valid.sum()),coverage=float(valid.mean()),conflicts=int(overlap.sum()),paddingTexels=int(rim.sum()))
