"""S4.2.1: native virtual prop socket calibration. Offline, no runtime writes.
Search a bounded socket transform on a signed-distance grid of the actual
closed grip mesh. Independently validate exact triangle intersections and
signed samples, including the palm and every declared distal finger group.
"""
import argparse,json
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation,Slerp
from scipy.interpolate import RegularGridInterpolator
from scipy.optimize import least_squares
from scipy.spatial import ConvexHull
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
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
    chains=job.get('fingerChains',{});group=np.full(len(rig.names),-1,int);controls=[];roots=[]
    for i,(name,chain) in enumerate(chains.items()):
        check(name in pads and len(chain)>0,'Finger chain requires pad')
        for k,bone in enumerate(chain):
            j=rig.names.index(bone);check(j!=hand and mask[j] and group[j]<0,'Invalid or repeated finger joint')
            group[j]=len(controls);controls.append(bone)
            if k==0:roots.append(j)
    check(len(controls)>0,'Explicit finger chains required')
    n=len(controls);active=np.array([rig.names.index(x) for x in controls]);rootidx=np.array([group[j] for j in roots])
    palm=np.flatnonzero((w[:,hand]>.6)&(w[:,active].sum(1)<.25));check(len(palm)>0,'Missing palm samples')
    digit_faces={name:t[(w[:,[rig.names.index(x) for x in chain]].sum(1)>.8)[t].all(1)] for name,chain in chains.items()}
    basevec=None;spread=None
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
        if basevec is None:
            basevec=rotvec[active].copy();mag=np.linalg.norm(basevec,axis=1);check(mag.min()>.001,'Missing flexion axis')
            axes=basevec/mag[:,None];spread=[]
            for k,j in zip(rootidx,roots):
                child=next((x for x in active if rig.parents[x]==j),None);check(child is not None,'Missing child joint')
                v=rig.heads[child]-rig.heads[j];v/=np.linalg.norm(v);a=np.cross(axes[k],v);check(np.linalg.norm(a)>.1,'Invalid spread axis');spread.append(a/np.linalg.norm(a))
            spread=np.asarray(spread)
        def make_pose(rot=rot,pos=pos,loc=loc,trans=trans,rotvec=rotvec):
            def posed(scales):
                if len(scales):
                    local=loc.copy()
                    local[active]=Rotation.from_rotvec(axes*scales[:n,None]).as_matrix()
                    local[roots]=Rotation.from_rotvec(spread*scales[n:,None]).as_matrix()@local[roots]
                    rr=rot.copy();qq=pos.copy()
                    for i,k in enumerate(rig.parents):
                        if i!=hand and mask[i]:rr[i]=rr[k]@local[i];qq[i]=rr[k]@trans[i]+qq[k]
                else:rr,qq=rot,pos
                result=(np.einsum('nkij,nkj->nki',rr[ids],relative)+qq[ids])*ww[:,:,None]
                return (result.sum(1)-qq[hand])@rr[hand]
            return posed
        rows.append((meta,make_pose()))
    return t,pads,rows,controls,mag,palm,digit_faces,axes,roots,spread

def solve(gp,gt,others,t,pads,frames,initial,shift,ang,controls,mag,palm,digit_faces,axes_joint,roots,spread,envelope_names):
    f=sdf(gp,gt);gpoly=poly(gp,gt);opolys={n:poly(*v) for n,v in others.items()}
    # 3 mm acceleration grid. Exact VTK distances are used for acceptance.
    axes=[np.linspace(a-.075,b+.075,int(np.ceil((b-a+.15)/.003))+1) for a,b in zip(gp.min(0),gp.max(0))]
    check(np.prod([len(a) for a in axes])<1800000,'Grip search grid budget')
    grid=np.stack(np.meshgrid(*axes,indexing='ij'),axis=-1);values=distance(f,grid.reshape(-1,3)).reshape(grid.shape[:-1]);interp=RegularGridInterpolator(axes,values,bounds_error=False,fill_value=.075)
    center=vec(initial['position']);r0=Rotation.from_quat(initial['rotation'])
    def transform(x):return center+x[:3]*shift,Rotation.from_rotvec(x[3:6]*ang)*r0
    n=len(controls);k=len(roots)
    # Separate conservative convex envelope of the assembled handle, not a
    # replacement for exact mesh intersections. Include surface trim, tang and rivets.
    # Tighter conservative union: one convex envelope per connected component
    # of each explicitly declared contact part, instead of filling all gaps.
    # Use max of supporting planes as a signed convex-distance proxy.
    components=[];flat=grid.reshape(-1,3);proxy=np.full(len(flat),np.inf)
    for name,(vp,vt) in [('Grip',(gp,gt)),*[(x,others[x]) for x in envelope_names]]:
        edges=np.concatenate((vt[:,[0,1]],vt[:,[1,2]],vt[:,[2,0]]))
        graph=coo_matrix((np.ones(len(edges)),edges.T),shape=(len(vp),len(vp))).tocsr()
        _,labels=connected_components(graph,directed=False)
        for label in np.unique(labels):
            v=vp[labels==label]
            if len(v)<4 or np.linalg.matrix_rank(v-v.mean(0),tol=1e-8)<3:
                components.append(dict(part=name,vertices=len(v),status='degenerate_proxy_skipped'));continue
            hull=ConvexHull(v);planes=np.unique(np.round(hull.equations,9),axis=0)
            for i in range(0,len(flat),4096):
                x=flat[i:i+4096];d=(x@planes[:,:3].T+planes[:,3]).max(1)
                proxy[i:i+len(x)]=np.minimum(proxy[i:i+len(x)],d)
            components.append(dict(part=name,vertices=len(v),planes=len(planes),status='proxy'))
    check(np.isfinite(proxy).all(),'Invalid component proxy')
    env=RegularGridInterpolator(axes,proxy.reshape(grid.shape[:-1]),bounds_error=False,fill_value=.075)
    # Sampled IK optimization: independent flexion per joint and root spread.
    p0=frames[0][1]([]);sel=np.unique(np.r_[np.arange(len(p0))[::3],palm[::3],*[v[::3] for v in pads.values()]])
    padidx=[np.searchsorted(sel,v[::3]) for v in pads.values()];palmidx=np.searchsorted(sel,palm[::3])
    def objective(x,use_envelope=False):
        c,r=transform(x);score=[]
        for meta,posed in (frames[0],frames[-1]):
            p=posed(x[6:]);q=r.inv().apply(p-c);d=interp(q[sel])*1000
            score.extend(2*np.minimum(d-.25,0))
            if use_envelope:
                # Conservative outer shell barrier includes triangle centres/edges,
                # rather than permitting between-vertex penetration.
                qsample=samples(q,t)[::3];e=env(qsample)*1000
                score.extend(2*np.minimum(e-.35,0))
                ev=env(q[sel])*1000
                score.extend([3*(ev[i].min()-.65) for i in padidx]);score.append(2*(ev[palmidx].min()-1))
            else:
                score.extend([3*(d[i].min()-.65) for i in padidx]);score.append(2*(d[palmidx].min()-1))
        score.extend(.8*x[:6]);score.extend(.5*(x[6:6+n]-mag));score.extend(x[6+n:]);return np.asarray(score)
    def evaluate(x):
        c,r=(center,r0) if x is None else transform(x);result=[]
        for meta,posed in frames:
            p=posed([] if x is None else x[6:]);q=r.inv().apply(p-c);s=samples(q,t);d=distance(f,s);handpoly=poly(q,t)
            hits=len(np.unique(contacts(handpoly,gpoly)[:,0]));other={n:len(np.unique(contacts(handpoly,v)[:,0])) for n,v in opolys.items()}
            pad={n:float(distance(f,q[i]).min()*1000) for n,i in pads.items()}
            palmgap=float(distance(f,q[palm]).min()*1000);cross=[]
            surfaces={name:poly(q,faces) for name,faces in digit_faces.items() if len(faces)};names=list(surfaces)
            for i,a in enumerate(names):
                for b in names[i+1:]:
                    hh=contacts(surfaces[a],surfaces[b]);
                    if len(hh):cross.append(dict(digits=[a,b],pairs=len(hh)))
            result.append(dict(**meta,palmGapMm=palmgap,digitCrossings=cross,penetrationSamples=int((d<-.0005).sum()),minGapMm=float(d.min()*1000),gripCrossingFaces=hits,otherCrossings=other,padsMm=pad,nearPads=sum(-.5<=a<=2 for a in pad.values())))
        gate=all(z['penetrationSamples']==0 and z['gripCrossingFaces']==0 and not any(z['otherCrossings'].values()) and z['nearPads']==len(pads) and -.5<=z['palmGapMm']<=3 and not z['digitCrossings'] for z in result)
        return dict(jointFlexionDeg={} if x is None else dict(zip(controls,np.degrees(x[6:6+n]).tolist())),rootSpreadDeg=[] if x is None else np.degrees(x[6+n:]).tolist(),digitCrossingPairs=sum(sum(c['pairs'] for c in z['digitCrossings']) for z in result),socket={'bone':initial['bone'],'position':c.tolist(),'rotation':r.as_quat().tolist()},gate=gate,frames=result,penetrationSum=sum(z['penetrationSamples'] for z in result),gripCrossings=sum(z['gripCrossingFaces'] for z in result),otherCrossings=sum(sum(z['otherCrossings'].values()) for z in result),nearPads=sum(z['nearPads'] for z in result),worstGapMm=min(z['minGapMm'] for z in result))
    base=evaluate(None);candidates=[base]
    upper=np.r_[np.full(6,1/np.sqrt(3)),np.full(n,np.radians(110)),np.full(k,np.radians(40))]
    lower=np.r_[-np.full(6,1/np.sqrt(3)),np.zeros(n),-np.full(k,np.radians(40))]
    for scale in (.65,1.):
        seed=np.clip(np.r_[np.zeros(6),mag*scale,np.zeros(k)],lower+1e-8,upper-1e-8)
        res=least_squares(objective,seed,bounds=(lower,upper),max_nfev=55,ftol=1e-4,xtol=1e-4,gtol=1e-4,diff_step=1e-3)
        result=evaluate(res.x);result['objective']=float(res.cost);result['nfev']=int(res.nfev)
        result['parameters']=res.x.tolist();candidates.append(result)
    # A second pass starts from the best first-stage solution and treats
    # the complete handle envelope as an additional geometric constraint.
    first=min(candidates[1:],key=lambda c:(c['penetrationSum'],c['otherCrossings']))
    seed=np.clip(np.asarray(first['parameters']),lower+1e-8,upper-1e-8)
    res=least_squares(lambda x:objective(x,True),seed,bounds=(lower,upper),max_nfev=60,ftol=1e-4,xtol=1e-4,gtol=1e-4,diff_step=1e-3)
    result=evaluate(res.x);result.update(objective=float(res.cost),nfev=int(res.nfev),parameters=res.x.tolist(),method='component_handle_envelopes',envelopeParts=envelope_names,components=components);candidates.append(result)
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
    t,pads,frames,controls,mag,palm,digit_faces,axes_joint,roots,spread=prepare(job,source,rig,motion)
    base,candidates=solve(gp,gt,others,t,pads,frames,job['socket'],number(job.get('maxShiftMm',15),1,30)/1000,np.radians(number(job.get('maxAngleDeg',20),1,35)),controls,mag,palm,digit_faces,axes_joint,roots,spread,job.get('contactEnvelopeParts',[x for x in ('Binding','Tang','Rivets') if x in others]))
    all_candidates=[base,*candidates];valid=[c for c in all_candidates if c['gate']];best=min(all_candidates,key=lambda c:(not c['gate'],c['penetrationSum'],c['otherCrossings'],c['gripCrossings'],-c['nearPads']))
    report=dict(controlAxes=dict(zip(controls,axes_joint.tolist())),rootSpreadAxes=dict(zip(job['fingerChains'],spread.tolist())),independentParameters=6+len(controls)+len(roots),status='staged_socket' if valid else 'rejected',sourceSha256=digest(source),motionSha256=digest(motion),propSha256=digest(prop),frames=len(frames),pads=list(pads),baseline=base,candidates=candidates,bestDiagnostic=best,limits=['Independent absolute flexion along inferred authored axes and root spread; no runtime blending','Sampled contact and separate digit-pair intersections only; no full hand self-collision, force closure, body/prop full-body check or physics','Other prop components: triangle crossings only, not containment','Independent Python sampler, not Three.js parity yet','Conservative component convex proxies may exclude valid nonconvex contacts; only exact source mesh gates determine acceptance','No runtime installation'])
    if valid:
        v=valid[0];rot=Rotation.from_rotvec(axes_joint*np.radians([v['jointFlexionDeg'][x] for x in controls])[:,None]).as_matrix()
        for i,chain in enumerate(job['fingerChains'].values()):
            k=controls.index(chain[0]);rot[k]=Rotation.from_rotvec(spread[i]*np.radians(v['rootSpreadDeg'][i])).as_matrix()@rot[k]
        write(out/'grasp.json',dict(socket=v['socket'],jointRotations=dict(zip(controls,Rotation.from_matrix(rot).as_quat().tolist()))))
    write(out/'recipe.json',job);write(out/'report.json',report);return report
if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('recipe',type=Path);a.add_argument('--out',type=Path,required=True);p=a.parse_args();r=run(load(p.recipe),p.out);print(json.dumps({k:v for k,v in r.items() if k not in ('baseline','candidates','bestDiagnostic')},ensure_ascii=False))
