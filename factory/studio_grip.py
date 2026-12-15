"""S4.2: native virtual prop socket calibration. Offline, no runtime writes.
Search a bounded socket transform on a signed-distance grid of the actual
closed grip mesh. Independently validate exact triangle intersections and
signed samples, including the palm and every declared distal finger group.
"""
import argparse,json
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation,Slerp
from scipy.interpolate import RegularGridInterpolator
from scipy.optimize import minimize
from vtkmodules.vtkFiltersCore import vtkImplicitPolyDataDistance
from studio import Mesh,Reference,rig_from_mesh,source_path,weights,check,number,vec,load,write,digest
from compile_asset import ASTRA,CATALOG,SOCKETS
from creatures.geometry import topology
from surface import poly,contacts

def native_frames(motion,rig,clips,count):
    m=Mesh(motion);nodes=m.doc['nodes'];mapping={n:i for i,n in enumerate(rig.names)}
    rest=np.array([rig.heads[i]-(rig.heads[k] if k>=0 else 0) for i,k in enumerate(rig.parents)])
    for name in clips:
        clip=next(c for c in m.doc['animations'] if c['name']==name);tracks=[];duration=0
        for ch in clip['channels']:
            sam=clip['samplers'][ch['sampler']];target=ch['target'];kind=target['path']
            check(sam.get('interpolation','LINEAR')=='LINEAR' and kind in ('rotation','translation'),'Native linear motion only')
            times=m.get(sam['input']).ravel();v=m.get(sam['output']);duration=max(duration,float(times[-1]))
            tracks.append((mapping[nodes[target['node']]['name']],kind,times,v))
        for k,phase in enumerate(np.linspace(0,1,count) if duration else [0.]):
            local=np.tile(np.eye(3),(len(rest),1,1));trans=rest.copy()
            for i,kind,t,v in tracks:
                x=np.clip(duration*phase,t[0],t[-1])
                if kind=='rotation':local[i]=(Slerp(t,Rotation.from_quat(v))([x]) if len(t)>1 else Rotation.from_quat(v)).as_matrix()[0]
                else:trans[i]=[np.interp(x,t,v[:,a]) for a in range(3)]
            rot=local.copy();pos=trans.copy()
            for i,parent in enumerate(rig.parents):
                if parent>=0:rot[i]=rot[parent]@local[i];pos[i]=rot[parent]@trans[i]+pos[parent]
            yield dict(clip=name,phase=float(phase),training=k%2==0),rot,pos

def part(m,n):
    _,a,t,_=m.part(n);p,back=np.unique(a['POSITION'],axis=0,return_inverse=True)
    return p.astype(float),back.reshape(-1)[t]

def sdf(p,t):
    check(topology(p,t)==dict(boundary=0,nonManifold=0,components=1),'Grip must be one closed manifold')
    f=vtkImplicitPolyDataDistance();f.SetInput(poly(p,t))
    center=(p.min(0)+p.max(0))/2;check(f.EvaluateFunction(center)<0,'Grip has invalid orientation or non-interior center')
    return f

def distance(f,p):return np.array([f.EvaluateFunction(x) for x in p])
def samples(p,t):
    tri=p[t];return np.vstack([p,tri.mean(1),(tri[:,0]+tri[:,1])/2,(tri[:,1]+tri[:,2])/2,(tri[:,2]+tri[:,0])/2])

def prepare(job,source,rig,motion):
    m=Mesh(source);hand=rig.names.index(job['hand']);mask=np.zeros(len(rig.names),bool);mask[hand]=True
    for i,k in enumerate(rig.parents):
        if k>=0 and mask[k]:mask[i]=True
    pp=[];tt=[];ww=[];offset=0
    for part_name in job.get('parts',[job['body']]):
        node,a,t,_=m.part(part_name);check(not m.doc['meshes'][node['mesh']]['primitives'][0].get('targets'),'Morph-aware hand sampling unsupported')
        p=a['POSITION'].astype(float);w=weights(a,rig)
        keep=w[:,mask].sum(1)>.45;t=t[keep[t].any(1)]
        if not len(t):continue
        ids,idx=np.unique(t,return_inverse=True);tt.append(idx.reshape(-1,3)+offset);pp.append(p[ids]);ww.append(w[ids]);offset+=len(ids)
    p=np.vstack(pp);t=np.vstack(tt);w=np.vstack(ww)
    pads={n:np.flatnonzero(w[:,[rig.names.index(x) for x in bones]].sum(1)>.5) for n,bones in job['pads'].items()}
    check(len(pads)>=2 and all(len(x)>0 for x in pads.values()),'Missing distal contact regions')
    chains=job.get('fingerChains',{});group=np.full(len(rig.names),-1,int)
    for i,(name,chain) in enumerate(chains.items()):
        check(name in pads and len(chain)>0,'Finger chain requires pad')
        for bone in chain:
            j=rig.names.index(bone);check(j!=hand and mask[j] and group[j]<0,'Invalid or repeated finger joint');group[j]=i
    # Sparse four strongest nonzero weights (already native), no re-skinning.
    ids=np.argsort(-w,axis=1)[:,:4];ww=np.take_along_axis(w,ids,axis=1)
    check(np.allclose(ww.sum(1),1,atol=1e-5),'Native skin influence count')
    relative=p[:,None,:]-rig.heads[ids]
    rows=[]
    for meta,rot,pos in native_frames(motion,rig,job['clips'],job.get('samples',5)):
        loc=rot.copy();trans=pos.copy()
        for i,k in enumerate(rig.parents):
            if k>=0:loc[i]=rot[k].T@rot[i];trans[i]=rot[k].T@(pos[i]-pos[k])
        rotvec=Rotation.from_matrix(loc).as_rotvec()
        def make_pose(rot=rot,pos=pos,loc=loc,trans=trans,rotvec=rotvec):
            def posed(scales):
                if len(scales):
                    local=loc.copy();active=np.flatnonzero(group>=0)
                    local[active]=Rotation.from_rotvec(rotvec[active]*scales[group[active],None]).as_matrix()
                    rr=rot.copy();qq=pos.copy()
                    for i,k in enumerate(rig.parents):
                        if i!=hand and mask[i]:rr[i]=rr[k]@local[i];qq[i]=rr[k]@trans[i]+qq[k]
                else:rr,qq=rot,pos
                result=(np.einsum('nkij,nkj->nki',rr[ids],relative)+qq[ids])*ww[:,:,None]
                return (result.sum(1)-qq[hand])@rr[hand]
            return posed
        rows.append((meta,make_pose()))
    return t,pads,rows,list(chains)

def solve(gp,gt,others,t,pads,frames,initial,shift,ang,chains):
    f=sdf(gp,gt);gpoly=poly(gp,gt);opolys={n:poly(*v) for n,v in others.items()}
    # 5 mm acceleration grid. Exact VTK distances are used for acceptance.
    axes=[np.linspace(a-.075,b+.075,int(np.ceil((b-a+.15)/.005))+1) for a,b in zip(gp.min(0),gp.max(0))]
    check(np.prod([len(a) for a in axes])<800000,'Grip search grid budget')
    grid=np.stack(np.meshgrid(*axes,indexing='ij'),axis=-1);values=distance(f,grid.reshape(-1,3)).reshape(grid.shape[:-1]);interp=RegularGridInterpolator(axes,values,bounds_error=False,fill_value=.075)
    center=vec(initial['position']);r0=Rotation.from_quat(initial['rotation'])
    def transform(x):return center+x[:3]*shift,Rotation.from_rotvec(x[3:6]*ang)*r0
    def objective(x):
        c,r=transform(x);score=[]
        for meta,posed in frames:
            if not meta['training']:continue
            p=posed(x[6:]);d=interp(r.inv().apply(p-c))*1000
            score.append(4*np.mean(np.minimum(d,0)**2)+2*max(0,-d.min())**2+sum(max(0,d[i].min()-1.5)**2 for i in pads.values()))
        return float(np.mean(score)+.1*np.sum(x*x))
    def evaluate(x):
        c,r=transform(x);result=[]
        for meta,posed in frames:
            p=posed(x[6:]);q=r.inv().apply(p-c);s=samples(q,t);d=distance(f,s);handpoly=poly(q,t)
            hits=len(np.unique(contacts(handpoly,gpoly)[:,0]));other={n:len(np.unique(contacts(handpoly,v)[:,0])) for n,v in opolys.items()}
            pad={n:float(distance(f,q[i]).min()*1000) for n,i in pads.items()}
            result.append(dict(**meta,penetrationSamples=int((d<-.0005).sum()),minGapMm=float(d.min()*1000),gripCrossingFaces=hits,otherCrossings=other,padsMm=pad,nearPads=sum(-.5<=a<=2 for a in pad.values())))
        gate=all(z['penetrationSamples']==0 and z['gripCrossingFaces']==0 and not any(z['otherCrossings'].values()) and z['nearPads']==len(pads) for z in result)
        return dict(fingerScales=dict(zip(chains,x[6:].tolist())),socket={'bone':initial['bone'],'position':c.tolist(),'rotation':r.as_quat().tolist()},gate=gate,frames=result,penetrationSum=sum(z['penetrationSamples'] for z in result),gripCrossings=sum(z['gripCrossingFaces'] for z in result),otherCrossings=sum(sum(z['otherCrossings'].values()) for z in result),nearPads=sum(z['nearPads'] for z in result),worstGapMm=min(z['minGapMm'] for z in result))
    base=evaluate(np.r_[np.zeros(6),np.ones(len(chains))]);candidates=[base]
    for seed in [np.r_[np.zeros(6),np.ones(len(chains))],np.r_[np.array([.3,0,-.3,0,.2,0]),np.full(len(chains),.75)]]:
        res=minimize(objective,seed,bounds=[(-1/np.sqrt(3),1/np.sqrt(3))]*6+[(.1,1.3)]*len(chains),method='Powell',options={'maxiter':10,'xtol':.04,'ftol':.004})
        candidates.append(evaluate(res.x))
    return base,candidates[1:]

def run(job,out):
    out=Path(out).resolve();out.mkdir(parents=True,exist_ok=True);check(not (out/'report.json').exists(),'New output directory required')
    source=source_path(job);m=Mesh(source);rig=rig_from_mesh(m)
    if job['family']=='creature':check(rig.names not in (Reference('male').names,Reference('female').names),'Human rig forbidden for creature')
    motion=ASTRA/CATALOG['heroes'][job['source']]['motion'] if job['family']=='human' else Path(job['motion']).resolve()
    prop=Path(job['prop']).resolve();obj=Mesh(prop);grip=job['grip'];gp,gt=part(obj,grip)
    others={n['name']:part(obj,n['name']) for n in obj.doc['nodes'] if 'mesh'in n and n['name']!=grip}
    check(job['socket']['bone']==job['hand'],'Socket bone mismatch')
    check(1<=len(job['clips'])<=16 and 3<=job.get('samples',5)<=21 and job.get('samples',5)%2==1,'Sampling budget')
    t,pads,frames,chains=prepare(job,source,rig,motion)
    base,candidates=solve(gp,gt,others,t,pads,frames,job['socket'],number(job.get('maxShiftMm',15),1,30)/1000,np.radians(number(job.get('maxAngleDeg',20),1,35)),chains)
    all_candidates=[base,*candidates];valid=[c for c in all_candidates if c['gate']];best=min(all_candidates,key=lambda c:(c['penetrationSum'],c['otherCrossings'],c['gripCrossings'],-c['nearPads']))
    report=dict(status='staged_socket' if valid else 'rejected',sourceSha256=digest(source),motionSha256=digest(motion),propSha256=digest(prop),frames=len(frames),pads=list(pads),baseline=base,candidates=candidates,bestDiagnostic=best,limits=['Optional bounded scaling of authored local finger rotations; no independent axis changes','Sampled contact only; no force closure, finger self-collision, body/prop full-body check or physics','Other prop components: triangle crossings only, not containment','Independent Python sampler, not Three.js parity yet','No runtime installation'])
    if valid:write(out/'grasp.json',dict(socket=valid[0]['socket'],fingerScales=valid[0]['fingerScales'],fingerChains=job.get('fingerChains',{})))
    write(out/'recipe.json',job);write(out/'report.json',report);return report
if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('recipe',type=Path);a.add_argument('--out',type=Path,required=True);p=a.parse_args();r=run(load(p.recipe),p.out);print(json.dumps({k:v for k,v in r.items() if k not in ('baseline','candidates','bestDiagnostic')},ensure_ascii=False))
