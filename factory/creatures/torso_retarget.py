"""M10.1: compare bounded 3D landmark retargeting and continuous skin weights.
Offline research only; no runtime installation. Original M10 comparator retained.
"""
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.spatial.transform import Rotation
from scipy.sparse import coo_matrix,diags,eye
from scipy.sparse.linalg import spsolve
from .reference_torso import REGIONS, mapping, create as control
from .reference_head import head_shape, normal, require
from .head_neck import edges,welded
from .geometry import topology
from .motion import pose,ROLES
from .anatomy import SIDES
from .grip_diagnostics import skin_local

def anchors(ref,r,rotate,protect=False):
    src=np.array([ref.j['pelvis'],ref.j['spine_02'],(ref.j['upperarm_l']+ref.j['upperarm_r'])/2,ref.j['neck_01'],ref.j['head']])
    dst=np.array([r.j[k] for k in ('pelvis','waist','chest','neck','head')]);scale=np.array([r.shape['pelvis'],r.shape['bulk'],abs(r.j['upperarm_l'][0]/ref.j['upperarm_l'][0]),r.shape['skull'],r.shape['skull']]);
    a=src[-1]-src[-2]; b=dst[-1]-dst[-2]; angle=np.arctan2(b[2],b[1])-np.arctan2(a[2],a[1]);
    A=[];B=[]
    for i,(s,d,k) in enumerate(zip(src,dst,scale)):
        rot=Rotation.from_rotvec([angle*rotate if i==3 else angle*rotate*.25 if i==2 else 0.,0.,0.]).as_matrix()
        for v in ([0,0,0],[.10,0,0],[-.10,0,0],[0,0,.065],[0,0,-.065]):
            v=np.array(v); A.append(s+v); B.append(d+rot@(v*k))
    # Upper skull moves as one part: keep face dimensions and eyes aligned.
    for v in ([0,.10,0],[.07,.08,.04],[-.07,.08,.04],[0,.05,.10],[0,.08,-.08]):
        A.append(src[-1]+v);B.append(dst[-1]+np.asarray(v)*scale[-1])
    if protect:
        for v in ([0,-.055,.075],[.055,-.035,.035],[-.055,-.035,.035],[0,-.025,-.065]):
            A.append(src[-1]+v);B.append(dst[-1]+np.asarray(v)*scale[-1])
    return np.array(A),np.array(B)

def geometry(ref,r,p,method):
    if method=='linear': return mapping(ref,r,p,'linear'),None
    angle={'rbf_translation':0.,'rbf_rotated':1.,'rbf_face':0.}[method]
    a,b=anchors(ref,r,angle,method=='rbf_face')
    fn=RBFInterpolator(a,b-a,kernel='thin_plate_spline',smoothing=1e-8)
    q=p+fn(p)
    return q,float(np.linalg.norm(a+fn(a)-b,axis=1).max()*1000)

def smooth_weights(r,q,t,first,back,mode):
    centers=np.array([r.j[k][1] for k in ('pelvis','waist','chest','neck','head')])
    names=('pelvis','waist','chest','neck','head'); y=q[first,1]; w=np.zeros((len(first),len(names)))
    if mode=='axial':
        for i in range(len(names)):w[:,i]=np.interp(y,centers,np.eye(len(names))[i])
    else:
        # Broad transitions; interpolate cumulative support, not independent
        # bell curves (ordered ramps telescope to a partition of unity).
        mids=(centers[:-1]+centers[1:])/2
        widths=np.array([.22,.25,.20,.20])
        ramps=np.clip((y[:,None]-mids)/widths+.5,0,1)
        ramps=ramps*ramps*(3-2*ramps)
        ramps=np.minimum.accumulate(ramps,axis=1)
        w=np.column_stack([1-ramps[:,0],ramps[:,:-1]-ramps[:,1:],ramps[:,-1]])
        # Laplacian diffusion on the geometrically welded graph. Keep lower
        # pelvis and upper skull fixed. Equal weights on UV duplicates.
        e=np.unique(edges(back[t]),axis=0);e=e[e[:,0]!=e[:,1]]
        A=coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(len(first),len(first))).tocsr()
        L=diags(np.asarray(A.sum(1)).ravel())-A
        fixed=(y<centers[0]-.03)|(y>centers[-1]+.06); free=~fixed
        w[free]=spsolve((eye(len(first),format='csr')+2*L)[free][:,free],w[free]-2*L[free][:,fixed]@w[fixed])
    w=np.maximum(w,0); w/=w.sum(1,keepdims=True)
    keep=np.argsort(-w,axis=1,kind='stable')[:,:4]; mask=np.zeros_like(w,dtype=bool);np.put_along_axis(mask,keep,True,axis=1);w*=mask; w/=w.sum(1,keepdims=True)
    out=np.zeros((len(q),len(r.names)))
    for i,k in enumerate(names):out[:,r.names.index(k)]=w[back,i]
    return out

def distributed_pose(r,role,phase,params,fraction=0.):
    frame=pose(r,role,phase,params)
    if role!='Down' or fraction==0.:return frame
    # Experimental redistribution; upper torso orientation unchanged, but
    # its position changes. Does NOT guarantee garment/floor clearance.
    v=Rotation.from_matrix(frame.local['waist']).as_rotvec()
    k=fraction*phase*phase*(3-2*phase)
    frame.local['pelvis']=Rotation.from_rotvec(v*k).as_matrix()
    frame.local['waist']=Rotation.from_rotvec(v*(1-k)).as_matrix()
    for _,side in SIDES:
        frame.plant([x+side for x in ('thigh','calf','hock','foot')],np.zeros(3))
    return frame

def assess(ref,r,params,method,binding,fraction=0.):
    _,a,faces,_=ref.part('Body');selected=[]; labels=[]
    for name,_,start,count in ref.ranges:
        if name in REGIONS:
            selected.append(faces[start//3:(start+count)//3]);labels.extend([name]*(count//3))
    ids,rev=np.unique(np.vstack(selected),return_inverse=True);t=rev.reshape(-1,3);p=ref.p[ids];uv=a['TEXCOORD_0'][ids].astype(float)*[1,-1]+[0,1]
    first,back,tw=welded(p,t);q,error=geometry(ref,r,head_shape(p,ref,1.,.12),method)
    w=smooth_weights(r,q,t,first,back,binding); require(np.isfinite(q).all() and np.isfinite(w).all(),'Nonfinite')
    require(np.allclose(q[first[back]],q,atol=1e-10,rtol=0) and np.array_equal(w[first[back]],w),'Bind seam mismatch')
    _,area0=normal(p,t);_,area1=normal(q,t);require((area0>1e-12).all() and (area1>1e-12).all(),'Degenerate surface')
    e=np.unique(edges(t),axis=0);rest=np.linalg.norm(q[e[:,0]]-q[e[:,1]],axis=1); ok=rest>1e-8; e=e[ok];rest=rest[ok]
    lo=10.;hi=0.;armin=10.;gap=0.;worst={};regions=np.array(labels);bind=area1/area0;roles={};foot=0.;head=0.;count=0
    for role in ROLES:
        row=[10.,0.,10.]
        phases=np.unique(np.r_[np.linspace(0,1,25),.46]) if role=='Down' else (0.,.46,1.)
        for phase in phases:
            count+=1
            frame=distributed_pose(r,role,phase,params,fraction)
            if role=='Down':
                original=pose(r,role,phase,params)
                head=max(head,float(np.linalg.norm(frame.world('head')[0]-original.world('head')[0])))
                foot=max(foot,*(float(np.linalg.norm(frame.world('foot'+side)[0]-r.j['foot'+side])) for _,side in SIDES))
            v=skin_local(r,frame,q,w,'head');d=np.linalg.norm(v[e[:,0]]-v[e[:,1]],axis=1)/rest;_,area=normal(v,t);ar=area/area1
            if ar.min()<armin:worst=dict(role=role,phase=phase,region=str(regions[ar.argmin()]),triangle=int(ar.argmin()))
            lo=min(lo,float(d.min()));hi=max(hi,float(d.max()));armin=min(armin,float(ar.min()));gap=max(gap,float(np.linalg.norm(v[first[back]]-v,axis=1).max()))
            row=[min(row[0],float(d.min())),max(row[1],float(d.max())),min(row[2],float(ar.min()))]
        roles[role]=dict(edgeRatio=row[:2],minAreaRatio=row[2])
    topo=topology(q[first],tw)
    result=dict(source=ref.id,sourceSha256=ref.signature,method=method,binding=binding,triangles=len(t),topology=topo,bindAreaRatio=[float(bind.min()),float(bind.max())],animatedEdgeRatio=[lo,hi],animatedMinAreaRatio=armin,maxSeamGapMm=gap*1000,anchorErrorMm=error,worstArea=worst,poses=count,parameters=params,downRedistribution=fraction,maxDownHeadShiftMm=head*1000,maxDownFootDriftMm=foot*1000,roles=roles,accepted=lo>=.5 and hi<=1.5 and armin>=.5 and bind.min()>=.25 and topo['nonManifold']==0 and topo['components']==1 and gap<1e-8,status='research_open_limb_interfaces')
    return (q,t,w,uv),result

def export(ref,r,mesh,path,method):
    from compile_asset import File
    p,t,w,uv=mesh;f=File(r);f.mesh('ReferenceTorso','skin_preview',p,t,uv=uv,weights=w)
    _,a,faces,_=ref.part('Eyes');q,_=geometry(ref,r,a['POSITION'].astype(float),method);ew=np.zeros((len(q),len(r.names)));ew[:,r.names.index('head')]=1
    f.mesh('ReferenceEyes','eye_preview',q,faces,weights=ew)
    f.doc['materials'][0]['pbrMetallicRoughness']['baseColorFactor']=[.39,.38,.35,1.]
    f.doc['materials'][1]['pbrMetallicRoughness']['baseColorFactor']=[.13,.14,.13,1.]
    f.save(path.resolve())
