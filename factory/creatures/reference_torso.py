"""M10: continuous reference upper body, experimental offline assembly only."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from compile_asset import Reference, File
from .reference_head import head_shape, normal, require, transform
from .head_neck import edges, welded
from .geometry import topology
from .motion import pose, ROLES
from .grip_diagnostics import skin_local

REGIONS=('head','neck','torso','shoulders','pelvis')

def mapping(ref,r,p,method):
    # Match vertical axis from pelvis to head; preserve face above head pivot.
    source=np.array([ref.j['pelvis'],ref.j['spine_02'],(ref.j['upperarm_l']+ref.j['upperarm_r'])/2,ref.j['neck_01'],ref.j['head']])
    dest=np.array([r.j[k] for k in ('pelvis','waist','chest','neck','head')])
    y=source[:,1]; Y=dest[:,1]; require((np.diff(y)>0).all() and (np.diff(Y)>0).all(),'Landmarks not ordered')
    z=source[:,2]; Z=dest[:,2]
    sx=abs(r.j['upperarm_l'][0]/ref.j['upperarm_l'][0]); skull=r.shape['skull']
    scales=np.array([r.shape['pelvis'],r.shape['bulk'],sx,skull,skull])
    yy=p[:,1]; clipped=np.clip(yy,y[0],y[-1]);
    if method=='linear': fn=lambda vals:np.interp(clipped,y,vals)
    elif method=='pchip': fn=lambda vals:PchipInterpolator(y,vals)(clipped)
    else: raise ValueError('Unknown mapping')
    out=p.copy(); out[:,1]=fn(Y)+(yy-clipped)*skull
    out[:,0]=p[:,0]*fn(scales)
    out[:,2]=(p[:,2]-fn(z))*fn(scales)+fn(Z)
    return out

def create(ref,r,method='linear',binding='source'):
    _,a,faces,_=ref.part('Body'); selected=[]; labels=[]
    for name,_,start,count in ref.ranges:
        if name in REGIONS:
            selected.append(faces[start//3:(start+count)//3]); labels.extend([name]*(count//3))
    subset=np.vstack(selected); ids,rev=np.unique(subset,return_inverse=True); t=rev.reshape(-1,3)
    p=ref.p[ids]; uv=a['TEXCOORD_0'][ids].astype(float)*[1,-1]+[0,1]
    q=mapping(ref,r,head_shape(p,ref,1.,.12),method)
    first,back,tw=welded(p,t)
    require(np.allclose(q[first[back]],q,atol=1e-10,rtol=0),'Bind seam gap')
    labels=np.array(labels); shared={}
    for A,B in [('head','neck'),('neck','torso'),('neck','shoulders'),('torso','shoulders'),('torso','pelvis')]:
        def keys(mask):
            e=edges(tw[mask]); return np.unique(e[:,0]*len(first)+e[:,1])
        shared[A+'_'+B]=int(len(np.intersect1d(keys(labels==A),keys(labels==B))))
    topo=topology(q[first],tw); require(topo['nonManifold']==0 and topo['components']==1,'Topology mismatch')
    # Retarget original authored skin weights; shoulder influences stay with arm joints.
    # Omitted lower limbs are not installed; keep their interface weights for future fit.
    lookup={'Root':'Root','pelvis':'pelvis','spine_01':'waist','spine_02':'waist','spine_03':'chest','neck_01':'neck','head':'head'}
    for side in ('_r','_l'):
        for a1,b1 in [('clavicle','chest'),('upperarm','upperarm'),('lowerarm','forearm'),('hand','hand'),('thigh','thigh'),('calf','calf'),('foot','foot'),('ball','foot'),('eye','head')]:
            lookup[a1+side]=b1+side if b1!='head' and a1!='clavicle' else b1
    w=np.zeros((len(p),len(r.names)))
    for i,name in enumerate(ref.names):
        if name in lookup:w[:,r.names.index(lookup[name])]+=ref.w[ids,i]
        else: require(ref.w[ids,i].max()<1e-8,'Unmapped weighted joint '+name)
    # Identical seam copies must have identical weights. Average authored copies only at coincident vertices.
    sums=np.zeros((len(first),len(r.names)));np.add.at(sums,back,w)
    w=sums[back];w/=w.sum(1,keepdims=True)
    if binding=='axial':
        # Torso-only axial support; transition near arms and thighs deferred to limb fitting.
        centers=np.array([r.j[k][1] for k in ('pelvis','waist','chest','neck','head')]); y=q[:,1]
        w[:]=0
        for i,k in enumerate(('pelvis','waist','chest','neck','head')):
            vals=np.eye(5)[i]; w[:,r.names.index(k)]=np.interp(y,centers,vals)
    elif binding!='source': raise ValueError('Unknown binding')
    # Match File.mesh's four influence limit.
    keep=np.argsort(-w,axis=1,kind='stable')[:,:4];mask=np.zeros_like(w,dtype=bool);np.put_along_axis(mask,keep,True,axis=1);w*=mask;w/=w.sum(1,keepdims=True)
    _,a0=normal(p,t); _,a1=normal(q,t);require((a0>1e-12).all() and (a1>1e-12).all(),'Degenerate surface')
    e=np.unique(edges(t),axis=0); rest=np.linalg.norm(q[e[:,0]]-q[e[:,1]],axis=1);ok=rest>1e-8
    ratios=[];area=[];gap=0.
    for role in ROLES:
        for phase in (0.,.46,1.):
            v=skin_local(r,pose(r,role,phase,{}),q,w,'head');d=np.linalg.norm(v[e[:,0]]-v[e[:,1]],axis=1)[ok]/rest[ok];ratios.extend([float(d.min()),float(d.max())]);_,ar=normal(v,t);area.append(float((ar/a1).min()));gap=max(gap,float(np.linalg.norm(v[first[back]]-v,axis=1).max()))
    return (q,t,w,uv),dict(method=method,binding=binding,source=ref.id,sourceSha256=ref.signature,triangles=len(t),regions={k:int((labels==k).sum()) for k in REGIONS},topology=topo,sharedEdges=shared,bindAreaRatio=[float((a1/a0).min()),float((a1/a0).max())],animatedEdgeRatio=[min(ratios),max(ratios)],animatedMinAreaRatio=min(area),maxSeamGapMm=gap*1000,poses=39,status='experimental_open_limb_interfaces')

def export(ref,r,mesh,path,method='linear'):
    p,t,w,uv=mesh; model=File(r);model.mesh('ReferenceTorso','skin_preview',p,t,uv=uv,weights=w)
    _,a,f,_=ref.part('Eyes'); eye=mapping(ref,r,a['POSITION'].astype(float),method)
    ew=np.zeros((len(eye),len(r.names)));ew[:,r.names.index('head')]=1
    model.mesh('ReferenceEyes','eye_preview',eye,f,weights=ew)
    model.doc['materials'][0]['pbrMetallicRoughness']['baseColorFactor']=[.39,.38,.35,1.]
    model.doc['materials'][1]['pbrMetallicRoughness']['baseColorFactor']=[.13,.14,.13,1.]
    model.save(path.resolve())
