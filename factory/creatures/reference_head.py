"""M7: reusable human-topology head module, derived from installed MPFB assets.

This is an isolated anatomy candidate, not an installed replacement for the
creature's continuous neck/head or articulated jaw. Keep original UVs and
triangles; morph only positions. No inferred multi-view reconstruction.
"""
import numpy as np
from compile_asset import Reference, File
from .geometry import topology

def require(ok,msg):
    if not ok: raise ValueError(msg)

def gaussian(p,center,width):
    q=(p-np.asarray(center))/np.asarray(width)
    return np.exp(-.5*np.sum(q*q,axis=1))

def head_shape(p,ref,strength=0.,asymmetry=0.):
    require(0<=strength<=1 and abs(asymmetry)<=.3,"Unsupported morph range")
    if strength==0: return p.copy()
    local=p-ref.j["head"]
    eye=ref.j["eye_l"]-ref.j["head"]
    result=local.copy()
    for s in (-1,1):
        # Head-relative anatomical landmarks, from MPFB eye spacing.
        x=s*abs(eye[0])
        cheek=gaussian(local,[x*1.52,eye[1]-.061,eye[2]-.004],[.021,.025,.026])
        temple=gaussian(local,[x*2.15,eye[1]+.027,eye[2]-.058],[.023,.033,.036])
        jaw=gaussian(local,[x*1.45,eye[1]-.098,eye[2]-.027],[.026,.026,.032])
        # Preserve lips, nose and ocular centers; thin cheek and temporal tissue.
        protect=gaussian(local,[x,eye[1],eye[2]+.009],[.019,.018,.022])
        blend=strength*(1+s*asymmetry)*(1-protect)
        result[:,0]-=s*blend*(.006*cheek+.007*temple+.003*jaw)
        result[:,2]-=blend*(.011*cheek+.004*temple+.003*jaw)
    return result+ref.j["head"]

def normal(p,t):
    a,b,c=p[t].transpose(1,0,2)
    v=np.cross(b-a,c-a)
    area=np.linalg.norm(v,axis=1)
    return v/np.maximum(area[:,None],1e-20),area

def quality(source,p,t):
    n,a=normal(source,t); q,b=normal(p,t)
    good=a>1e-12
    require(good.any(),"No nondegenerate source faces")
    require(np.isfinite(p).all(),"Nonfinite head")
    require(not np.any(b[good]<=1e-12),"Morph introduced degenerate triangle")
    alignment=np.sum(n[good]*q[good],axis=1)
    require(alignment.min()>.15,"Morph folds face")
    move=np.linalg.norm(p-source,axis=1)
    require(move.max()<=.020,"Morph exceeds 20 mm source-space budget")
    # UV-split vertices remain welded geometrically when deformed.
    _,first,reverse=np.unique(source,axis=0,return_index=True,return_inverse=True)
    require(np.allclose(p[first[reverse.reshape(-1)]],p,atol=1e-9,rtol=0),"UV seam opened")
    return dict(vertices=len(p),triangles=len(t),sourceDegenerate=int((~good).sum()),
                maxMoveMm=float(move.max()*1000),minNormalDot=float(alignment.min()))

def transform(p,ref,rig):
    # Source head pivot is the reusable origin. Rigid scale only; neck fit
    # to the target torso is a separate task, never asserted here.
    return (p-ref.j["head"])*rig.shape["skull"]+rig.j["head"]

def candidate(ref,rig,strength=0.,asymmetry=0.):
    _,a,faces,_=ref.part("Body")
    ranges=[(start,count) for name,_,start,count in ref.ranges if name=="head"]
    require(bool(ranges),"Source has no head region")
    subset=np.concatenate([faces[start//3:(start+count)//3] for start,count in ranges])
    ids,remap=np.unique(subset,return_inverse=True)
    t=remap.reshape(-1,3)
    source=a["POSITION"][ids].astype(float)
    p=head_shape(source,ref,strength,asymmetry)
    report=quality(source,p,t)
    p=transform(p,ref,rig)
    # Head-only skinning for this standalone module. No source jaw joint
    # exists in mpfb55; do not pretend this exports facial animation.
    w=np.zeros((len(p),len(rig.names)));w[:,rig.names.index("head")]=1
    uv=a["TEXCOORD_0"][ids].astype(float)*[1,-1]+[0,1]
    require(np.isfinite(uv).all(),"Invalid source UV")
    return (p,t,w,uv),dict(**report,sourceSha256=ref.signature,sourceRig="mpfb55",
                           targetJoint="head",strength=strength,asymmetry=asymmetry,
                           openInterface=True,approval="experimental")

def export_candidate(ref,rig,path,strength=0.,asymmetry=0.):
    (p,t,w,uv),report=candidate(ref,rig,strength,asymmetry)
    model=File(rig);model.mesh("ReferenceHead","head_preview",p,t,uv=uv,weights=w)
    # Eyes are independent source mesh, transformed with the identical pivot.
    _,a,faces,_=ref.part("Eyes")
    eye=transform(a["POSITION"].astype(float),ref,rig)
    ew=np.zeros((len(eye),len(rig.names)));ew[:,rig.names.index("head")]=1
    model.mesh("ReferenceEyes","eye_preview",eye,faces,weights=ew)
    model.doc["materials"][0]["pbrMetallicRoughness"]["baseColorFactor"]=[.39,.38,.35,1.]
    model.doc["materials"][1]["pbrMetallicRoughness"]["baseColorFactor"]=[.13,.14,.13,1.]
    model.save(path.resolve())
    report["eyesTriangles"]=len(faces)
    return report
