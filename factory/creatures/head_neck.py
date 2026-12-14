"""M8: source-topology head + neck modules, bounded landmark retargeting.

Keep the shared MPFB surface; never independently cap or weld the head/neck
seam. Lower collar interface stays open for subsequent torso fit.
"""
import numpy as np
from compile_asset import Reference, File
from .reference_head import head_shape, transform, normal, require
from .geometry import topology
from .motion import pose, ROLES
from .grip_diagnostics import skin_local

def edges(t):
    return np.sort(np.vstack([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),axis=1)

def welded(p,t):
    _,idx,back=np.unique(p,axis=0,return_index=True,return_inverse=True)
    return idx,back.reshape(-1),back.reshape(-1)[t]

def selection(ref):
    _,a,faces,_=ref.part("Body")
    by={}
    for name,_,start,count in ref.ranges:
        if name in ("head","neck"):
            by.setdefault(name,[]).append(faces[start//3:(start+count)//3])
    require(set(by)=={"head","neck"},"Missing authored head or neck region")
    h,n=(np.concatenate(by[k]) for k in ("head","neck"))
    all_faces=np.vstack([h,n])
    ids,remap=np.unique(all_faces,return_inverse=True)
    t=remap.reshape(-1,3)
    p=a["POSITION"][ids].astype(float)
    uv=a["TEXCOORD_0"][ids].astype(float)*[1,-1]+[0,1]
    first,back,tw=welded(p,t)
    he=np.unique(edges(tw[:len(h)]),axis=0)
    ne=np.unique(edges(tw[len(h):]),axis=0)
    shared=np.intersect1d(he[:,0]*len(first)+he[:,1],ne[:,0]*len(first)+ne[:,1])
    require(len(shared)>0,"No shared head/neck edges in source")
    return p,t,uv,len(h),first,back,tw,len(shared)

def smooth(x):
    x=np.clip(x,0,1)
    return x*x*(3-2*x)

def create(ref,r,strength=1.,asymmetry=.12,method="landmark_blend"):
    p,t,uv,nh,first,back,tw,seam=selection(ref)
    shaped=head_shape(p,ref,strength,asymmetry)
    q=transform(shaped,ref,r)
    base=q.copy()
    src_head=ref.j["head"]
    src_neck=ref.j["neck_01"]
    length=src_head[1]-src_neck[1]
    require(length>.005,"Source neck landmarks must be vertically ordered")
    level=np.clip((p[:,1]-src_neck[1])/length,0,1)
    u=smooth(level)
    delta=r.j["neck"]-transform(src_neck,ref,r)
    if method=="landmark_blend":
        q+=(1-u[:,None])*delta
    elif method=="axial_linear":
        # Piecewise affine shear with positive vertical derivative. Unlike
        # smooth displacement, it cannot reverse the order of Y layers.
        require(r.j["head"][1]>r.j["neck"][1],"Target neck landmarks not vertically ordered")
        q+=(1-level[:,None])*delta
    elif method!="rigid": raise ValueError("Unknown retarget method")
    # Stable shared weights for coincident UV seam vertices.
    w=np.zeros((len(p),len(r.names)))
    w[:,r.names.index("head")]=u
    w[:,r.names.index("neck")]=1-u
    no,a=normal(base,t);nn,b=normal(q,t)
    good=a>1e-12
    require(good.all() and (b>1e-12).all(),"Degenerate head/neck geometry")
    align=np.sum(no*nn,axis=1)
    require(np.isfinite(q).all(),"Nonfinite retarget")
    if method=="axial_linear":
        # For a shear, raw source/target normals can legitimately rotate.
        # Check orientation against the local positive-determinant Jacobian,
        # using a per-triangle effective slope across each clipped Y interval.
        y=base[t,1]; lev=level[t]
        yc=y-y.mean(1,keepdims=True)
        slope=np.sum(yc*(lev-lev.mean(1,keepdims=True)),axis=1)/np.maximum(np.sum(yc*yc,axis=1),1e-20)
        J=np.repeat(np.eye(3)[None,:,:],len(t),axis=0)
        J[:,:,1]-=slope[:,None]*delta[None,:]
        det=np.linalg.det(J)
        require(det.min()>0,"Axial transform reverses local volume")
        expected=np.einsum("nij,nj->ni",np.linalg.inv(J).transpose(0,2,1),no)
        expected/=np.maximum(np.linalg.norm(expected,axis=1,keepdims=True),1e-20)
        corrected=np.sum(expected*nn,axis=1)
        require(corrected.min()>.05,"Axial retarget folds local surface")
        require((b/a).min()>.10,"Axial retarget excessively compresses triangles")
    else:
        require(align.min()>.05,"Retarget folds local surface")
    require(np.allclose(q[first[back]],q,atol=1e-9,rtol=0),"Geometry seam opened")
    require(np.array_equal(w[first[back]],w),"Skin seam weights differ")
    topo=topology(q[first],tw)
    require(topo["nonManifold"]==0,"Nonmanifold source interface")
    # Evaluate deformed triangle area, edge length and seam coincidence in
    # actual authored clip poses. Not a complete mesh self-collision test.
    e=np.unique(edges(t),axis=0)
    rest=np.linalg.norm(q[e[:,0]]-q[e[:,1]],axis=1)
    good_edge=rest>1e-8
    strains=[];areas=[];max_gap=0.
    for role in ROLES:
        for phase in (0.,.46,1.):
            frame=pose(r,role,phase,{})
            posed=skin_local(r,frame,q,w,"head")
            ratio=np.linalg.norm(posed[e[:,0]]-posed[e[:,1]],axis=1)[good_edge]/rest[good_edge]
            strains.extend([float(ratio.min()),float(ratio.max())])
            _,area=normal(posed,t)
            areas.append(float((area/b).min()))
            max_gap=max(max_gap,float(np.linalg.norm(posed[first[back]]-posed,axis=1).max()))
    report=dict(method=method,sourceSha256=ref.signature,triangles=len(t),headTriangles=nh,
                neckTriangles=len(t)-nh,sharedEdges=seam,weldedTopology=topo,
                neckLandmarkErrorMm=float(np.linalg.norm(delta)*1000 if method=="rigid" else 0),
                maxRetargetMoveMm=float(np.linalg.norm(q-base,axis=1).max()*1000),
                minNormalDot=float(align.min()),poses=39,edgeRatio=[min(strains),max(strains)],
                minAreaRatio=min(areas),maxSeamGapMm=max_gap*1000,
                status="experimental_open_collar")
    if method=="axial_linear":
        report.update(minJacobianDet=float(det.min()),minCorrectedNormalDot=float(corrected.min()),minBindAreaRatio=float((b/a).min()))
    require(max_gap<1e-8,"Animated UV seam gap")
    return (q,t,w,uv),report

def export(ref,r,mesh,path):
    p,t,w,uv=mesh
    model=File(r);model.mesh("HeadNeck","head_preview",p,t,uv=uv,weights=w)
    # Keep eye meshes unchanged relative to the head transform; the head
    # morph and neck mapping are not permitted to retarget the eye geometry.
    _,a,faces,_=ref.part("Eyes")
    eye=transform(a["POSITION"].astype(float),ref,r)
    ew=np.zeros((len(eye),len(r.names)));ew[:,r.names.index("head")]=1
    model.mesh("ReferenceEyes","eye_preview",eye,faces,weights=ew)
    model.doc["materials"][0]["pbrMetallicRoughness"]["baseColorFactor"]=[.39,.38,.35,1.]
    model.doc["materials"][1]["pbrMetallicRoughness"]["baseColorFactor"]=[.13,.14,.13,1.]
    model.save(path.resolve())
