"""Opt-in skin atlas for Creature Factory. CPU offline, no runtime dependency.

xatlas 0.0.11 (MIT) creates UV islands; original vertex positions, normals,
joint weights and triangles are retained. The position-map rasterizer is the
previously tested workshop implementation, with chunked anatomical painting.
Texture coordinates at the bake stage are glTF (V down).
"""
import hashlib
import numpy as np
from scipy.ndimage import distance_transform_edt
from PIL import Image
from compile_asset import ensure
from .materials import color
from .surface_paint import surface_paint, noise3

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



def unwrap_unique(p,t,size=2048,chart_cost=2.0,padding=12,iterations=1):
    import xatlas
    atlas=xatlas.Atlas()
    atlas.add_mesh(np.ascontiguousarray(p,dtype=np.float32),
                   np.ascontiguousarray(t,dtype=np.uint32))
    opt=xatlas.PackOptions()
    opt.resolution=size
    opt.padding=padding
    opt.bilinear=True
    chart=xatlas.ChartOptions()
    chart.max_cost=chart_cost
    chart.max_iterations=iterations
    atlas.generate(chart_options=chart,pack_options=opt)
    ensure(atlas.atlas_count == 1, "Expected one atlas page")
    src,faces,uv=atlas[0]
    src=np.asarray(src,dtype=int)
    faces=np.asarray(faces,dtype=int).reshape(-1,3)
    uv=np.asarray(uv,dtype=float)
    ensure(len(src)<65536 and len(faces)==len(t),"Atlas mesh budget/topology")
    ensure(np.isfinite(uv).all() and uv.min()>=-1e-6 and uv.max()<=1+1e-6,"Atlas UV bounds")
    # Require exactly the original oriented triangles (cyclic corner rotation is fine).
    def canonical(a):
        start=np.argmin(a,axis=1)
        a=np.take_along_axis(a,(start[:,None]+np.arange(3))%3,axis=1)
        return a[np.lexsort((a[:,2],a[:,1],a[:,0]))]
    ensure(np.array_equal(canonical(src[faces]),canonical(t)),"UV unwrap changed geometry")
    # xatlas may pack a non-square image. Preserve its aspect in the square map.
    w,h=int(atlas.width),int(atlas.height)
    uv*=np.array([w,h])/max(w,h)
    # Reserve an explicit border; GLB writer later flips V.
    uv=uv*(1-16/size)+8/size
    return src,faces,uv,dict(charts=int(atlas.get_mesh_chart_count(0)),packed=[w,h],
                             sourceVertices=len(p),uvVertices=len(src),
                             chartCost=chart_cost,packPadding=padding,chartIterations=iterations)


def linear_to_srgb(x):
    return np.where(x<=.0031308,12.92*x,1.055*np.maximum(x,0)**(1/2.4)-.055)


def checked_layout(p,t,size=2048):
    """Retry chart segmentation/packing, never discard conflicting texels.
    Keep the original overlap and utilization gates on every candidate.
    """
    attempts=[]
    for cost,pad,iters in ((2.,12,1),(1.,12,4),(.5,12,4),(.25,8,2)):
        src,faces,uv,stats=unwrap_unique(p,t,size,cost,pad,iters)
        # File.mesh writes (u,1-v); runtime TextureLoader uses flipY=False.
        pos,valid,conflict=position_map(p[src],faces,uv*[1,-1]+[0,1],size)
        attempt=dict(**stats,conflicts=int(conflict.sum()),coverage=float(valid.mean()))
        attempts.append(attempt)
        print("UV candidate",attempt,flush=True)
        if not conflict.any() and valid.mean()>.20:
            stats["attempts"]=attempts
            return src,faces,uv,stats,pos,valid,conflict
        del pos,valid,conflict
    raise ValueError("No UV layout meets original gates: "+str(attempts))


def bake_skin(p,t,job,rig,out,size=2048):
    src,faces,uv,stats,pos,valid,conflict=checked_layout(p,t,size)
    yy,xx=np.where(valid)
    albedo=np.zeros((size,size,3),np.uint8)
    rough=np.zeros((size,size),np.uint8)
    base=color(job["materials"],"skin")
    seed=job["seed"]
    for start in range(0,len(yy),160000):
        y=yy[start:start+160000]; x=xx[start:start+160000]
        q=pos[y,x]
        tint=surface_paint(q,job,rig,"skin")
        fine=noise3(q,95,seed+7); pores=noise3(q,420,seed+9)
        rgb=linear_to_srgb(np.clip(base[None,:]*tint*(.94+.14*(fine-.5))[:,None],0,1))
        albedo[y,x]=np.uint8(np.clip(rgb,0,1)*255+.5)
        rough[y,x]=np.uint8(np.clip(.82+.18*(fine-.5)+.07*(pores-.5),.55,.97)*255+.5)
    del pos
    distance,indices=distance_transform_edt(~valid,return_indices=True)
    rim=(~valid)&(distance<=6)
    albedo[rim]=albedo[indices[0][rim],indices[1][rim]]
    rough[rim]=rough[indices[0][rim],indices[1][rim]]
    maps={}
    for slot,pixels in (("map",albedo),("roughnessMap",rough)):
        leaf=job["id"]+"_atlas_"+slot.lower()+".webp"
        Image.fromarray(pixels).convert("RGB").save(out/("textures_"+leaf),"WEBP",quality=94,method=5)
        maps[slot]="assets/textures/"+leaf
    stats.update(size=size,covered=int(valid.sum()),coverage=float(valid.mean()),
                 conflicts=int(conflict.sum()),paddingTexels=int(rim.sum()),
                 triangles=len(t),sourceGeometry=hashlib.sha256(
                     p.astype("<f4").tobytes()+t.astype("<u4").tobytes()).hexdigest(),
                 mapsSha256=hashlib.sha256(albedo.tobytes()+rough.tobytes()).hexdigest())
    return src,faces,uv,maps,stats
