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
from .normal_atlas import bake_normal, source_normals

def position_map(p, t, uv, size, conflict_faces=None):
    pos = np.full((size,size,3), np.nan, np.float32)
    overlap = np.zeros((size,size),bool)
    owners = np.full((size,size), -1, np.int32) if conflict_faces is not None else None
    for face_id, tri in enumerate(t):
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
        if owners is not None:
            if conflict.any():
                conflict_faces.add(face_id)
                conflict_faces.update(int(i) for i in owners[yy[conflict],xx[conflict]] if i >= 0)
            owners[yy,xx]=face_id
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



def repair_sparse_conflicts(p,src,faces,uv,size):
    """Quarantine a small number of conflicting triangles into padded islands.

    Reserve a strip by uniformly shrinking the atlas. No source faces are
    removed and no position-map conflict is tolerated. If the repair needs
    too many faces, lacks padding, or fails coverage, return None.
    """
    cap=min(96,int(len(faces)*.01))
    if cap<2 or size<512:
        return None
    scale=.875
    base_uv=np.asarray(uv,dtype=float)*scale
    affected=set()
    # Record conflicts before rescaling; a disappearing sampled pixel must
    # not be mistaken for an actual repair of the original triangles.
    original_pos,original_valid,original_conflict=position_map(
        p[src],faces,uv*[1,-1]+[0,1],size,affected)
    has_conflicts=bool(original_conflict.any())
    del original_pos,original_valid,original_conflict
    if not has_conflicts or len(affected)<2 or len(affected)>cap:
        return None
    # The final atlas is always re-rasterized, including after any face move.
    for _ in range(4):
        if not affected:
            a_src,a_faces,a_uv=src,faces,base_uv
        else:
            ids=np.array(sorted(affected),dtype=int)
            n=len(ids)
            # Square cells in a reserved right-hand strip, 8 px minimum rim.
            strip=int(size*(1-scale))
            cols=max(1,int(np.ceil(np.sqrt(n*strip/size))))
            rows=int(np.ceil(n/cols))
            cell=min((strip-16)//cols,(size-16)//rows)
            if cell<24:
                return None
            islands=[]
            for k,face_id in enumerate(ids):
                xyz=np.asarray(p[src[faces[face_id]]],float)
                edge=xyz[1]-xyz[0]
                length=np.linalg.norm(edge)
                if length<1e-10:
                    return None
                axis=edge/length
                delta=xyz[2]-xyz[0]
                along=float(delta@axis)
                height=float(np.linalg.norm(delta-along*axis))
                if height<1e-10:
                    return None
                q=np.array([[0.,0.],[length,0.],[along,height]])
                q-=q.min(axis=0)
                extent=float(q.max())
                original_extent=float(np.ptp(base_uv[faces[face_id]],axis=0).max()*size)
                # Retain original approximate texel density, with a small
                # minimum for previously undersampled triangles.
                target=min(cell-16,max(6.,original_extent))
                q*=target/extent
                x0=scale*size+8+(k%cols)*cell
                y0=8+(k//cols)*cell
                q+=(np.array([x0,y0])+(cell-q.max(axis=0))/2)
                islands.append(q/size)
            a_src=np.concatenate([src,src[faces[ids]].reshape(-1)])
            a_faces=faces.copy()
            a_faces[ids]=np.arange(len(src),len(a_src)).reshape(-1,3)
            a_uv=np.vstack([base_uv,np.vstack(islands)])
        if len(a_src)>=65536 or not np.array_equal(a_src[a_faces],src[faces]):
            return None
        found=set()
        pos,valid,conflict=position_map(p[a_src],a_faces,a_uv*[1,-1]+[0,1],size,found)
        if not conflict.any():
            if valid.mean()>.20 and affected:
                return a_src,a_faces,a_uv,pos,valid,conflict,sorted(affected)
            if valid.mean()>.20:
                return a_src,a_faces,a_uv,pos,valid,conflict,[]
            return None
        new=found-affected
        if not new or len(affected|found)>cap:
            return None
        affected.update(found)
        del pos,valid,conflict
    return None


def checked_layout(p,t,size=2048):
    """Retry chart segmentation/packing, never discard conflicting texels.
    Keep the original overlap and utilization gates on every candidate.
    """
    attempts=[]
    best=None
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
        if conflict.any() and (best is None or attempt["conflicts"]<best[4]):
            best=(src,faces,uv,stats.copy(),attempt["conflicts"])
        del pos,valid,conflict
    if best is not None:
        src,faces,uv,stats,_=best
        repaired=repair_sparse_conflicts(p,src,faces,uv,size)
        if repaired is not None:
            src,faces,uv,pos,valid,conflict,ids=repaired
            stats.update(uvVertices=len(src),charts=stats["charts"]+len(ids),
                         repair="sparse_islands_v1",repairedFaces=ids,
                         attempts=attempts)
            print("UV repair",{"faces":ids,"conflicts":int(conflict.sum()),
                               "coverage":float(valid.mean())},flush=True)
            return src,faces,uv,stats,pos,valid,conflict
    raise ValueError("No UV layout meets original gates: "+str(attempts))


def bake_skin(p,t,job,rig,out,size=2048,high_source=None):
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
    normal=None
    normal_profile=job['materials'].get('normalProfile')
    if normal_profile in ('bind_microrelief_v1','sculpt_transfer_v1'):
        mode='area_angle' if job.get('surfaceQuality')=='detail_v1' else 'area'
        sampler=None
        if normal_profile=='sculpt_transfer_v1':
            from .sculpt_transfer import NormalTransfer
            ensure(high_source is not None,'Missing high sculpt')
            sampler=NormalTransfer(*high_source,mode=mode)
        normal,normal_stats=bake_normal(p[src],faces,uv*[1,-1]+[0,1],
                                        source_normals(p,src,faces,mode),size,valid,seed,sampler=sampler)
        if sampler is not None: stats.update(sampler.report())
        stats['normalWeighting']=mode
        stats.update(normal_stats)
        ensure(normal_stats['normalDegenerateUV']==0,'Degenerate UV in normal atlas')
    distance,indices=distance_transform_edt(~valid,return_indices=True)
    rim=(~valid)&(distance<=6)
    albedo[rim]=albedo[indices[0][rim],indices[1][rim]]
    rough[rim]=rough[indices[0][rim],indices[1][rim]]
    maps={}
    for slot,pixels in (("map",albedo),("roughnessMap",rough)):
        leaf=job["id"]+"_atlas_"+slot.lower()+".webp"
        Image.fromarray(pixels).convert("RGB").save(out/("textures_"+leaf),"WEBP",quality=94,method=5)
        maps[slot]="assets/textures/"+leaf
    if normal is not None:
        normal[rim]=normal[indices[0][rim],indices[1][rim]]
        leaf=job['id']+'_atlas_normalmap.webp'
        normal_path=out/('textures_'+leaf)
        Image.fromarray(normal).save(normal_path,'WEBP',lossless=True,method=4)
        with Image.open(normal_path) as check:
            ensure(np.array_equal(np.asarray(check.convert('RGB')),normal),'Normal map roundtrip')
        maps['normalMap']='assets/textures/'+leaf
        stats.update(normalProfile=normal_profile,normalBytes=normal_path.stat().st_size,
                     normalSha256=hashlib.sha256(normal_path.read_bytes()).hexdigest())
    stats.update(size=size,covered=int(valid.sum()),coverage=float(valid.mean()),
                 conflicts=int(conflict.sum()),paddingTexels=int(rim.sum()),
                 triangles=len(t),sourceGeometry=hashlib.sha256(
                     p.astype("<f4").tobytes()+t.astype("<u4").tobytes()).hexdigest(),
                 mapsSha256=hashlib.sha256(albedo.tobytes()+rough.tobytes()).hexdigest())
    return src,faces,uv,maps,stats
