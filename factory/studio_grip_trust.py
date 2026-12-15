"""S4.2.2 contact refinement on actual prop surface distance grids.
Research only: existing exact gate retained; exterior proximity also required.
"""
import argparse,time
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.interpolate import RegularGridInterpolator
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from vtkmodules.vtkImagingHybrid import vtkSampleFunction
from vtkmodules.util.numpy_support import vtk_to_numpy
import studio_grip_components as g

def field(f,axes,unsigned=False):
    s=vtkSampleFunction();s.SetImplicitFunction(f)
    s.SetModelBounds(*[v for a in axes for v in (a[0],a[-1])]);s.SetSampleDimensions(*map(len,axes));s.ComputeNormalsOff();s.Update()
    v=vtk_to_numpy(s.GetOutput().GetPointData().GetScalars()).reshape(tuple(map(len,axes)),order='F').copy()
    return abs(v) if unsigned else v

def run(recipe,prior_paths,out,continuation=None,resume=None,validate=None,trust=None,budget=30):
    j=g.load(recipe);source=g.source_path(j);rig=g.rig_from_mesh(g.Mesh(source));motion=g.ASTRA/g.CATALOG['heroes'][j['source']]['motion'] if j['family']=='human' else Path(j['motion']);prop=Path(j['prop'])
    old=[g.load(x) for x in prior_paths]
    for r in old:
        for k,p in [('sourceSha256',source),('motionSha256',motion),('propSha256',prop)]:g.check(g.digest(p)==r[k],k+' mismatch')
    t,pads,frames,controls,mag,palm,df,aj,roots,spread=g.prepare(j,source,rig,motion)
    obj=g.Mesh(prop);gp,gt=g.part(obj,j['grip']);f=g.sdf(gp,gt);gpoly=g.poly(gp,gt)
    op={n['name']:g.poly(*g.part(obj,n['name'])) for n in obj.doc['nodes'] if 'mesh' in n and n['name']!=j['grip']};fs={}
    for k in j.get('contactEnvelopeParts',['Binding','Tang','Rivets']):
        if k in op:
            h=g.vtkImplicitPolyDataDistance();h.SetInput(op[k]);fs[k]=h
    center=np.array(j['socket']['position']);r0=Rotation.from_quat(j['socket']['rotation']);shift=j['maxShiftMm']/1000;ang=np.radians(j['maxAngleDeg']);n=len(controls);k=len(roots)
    def trans(x):return center+x[:3]*shift,Rotation.from_rotvec(x[3:6]*ang)*r0
    def pose(x,frame):
        c,r=trans(x);return r.inv().apply(frame[1](x[6:])-c)
    groups={**pads,'palm':palm}
    def exact(x,subset=None):
        rows=[]
        for frame in (frames if subset is None else subset):
            q=pose(x,frame);hp=g.poly(q,t);d=g.distance(f,g.samples(q,t));hits=len(np.unique(g.contacts(hp,gpoly)[:,0]));others={k:len(np.unique(g.contacts(hp,v)[:,0])) for k,v in op.items()}
            grip={k:float(g.distance(f,q[v]).min()*1000) for k,v in groups.items()}
            exterior={k:float(min(np.min(abs(g.distance(h,q[v]))) for h in [f,*fs.values()])*1000) for k,v in groups.items()}
            ds={k:g.poly(q,faces) for k,faces in df.items() if len(faces)};ns=list(ds);pairs=sum(len(g.contacts(ds[a],ds[b])) for i,a in enumerate(ns) for b in ns[i+1:])
            good=sum(-.5<=grip[k]<=2 for k in pads);ext=sum(exterior[k]<=2 for k in pads)
            gate=not (d<-.0005).any() and hits==0 and not any(others.values()) and pairs==0 and good==len(pads) and -.5<=grip['palm']<=3
            rows.append(dict(**frame[0],penetration=int((d<-.0005).sum()),gripCrossings=hits,otherCrossings=others,digitPairs=pairs,gripMm=grip,exteriorMm=exterior,nearPads=good,exteriorNearPads=ext,oldGate=bool(gate),gate=bool(gate and ext==len(pads) and exterior['palm']<=3)))
        return dict(parameters=x.tolist(),frames=rows,penetration=sum(r['penetration'] for r in rows),gripCrossings=sum(r['gripCrossings'] for r in rows),otherCrossings=sum(sum(r['otherCrossings'].values()) for r in rows),digitPairs=sum(r['digitPairs'] for r in rows),nearPads=sum(r['nearPads'] for r in rows),exteriorNearPads=sum(r['exteriorNearPads'] for r in rows),worstExteriorMm={k:max(r['exteriorMm'][k] for r in rows) for k in groups},worstGripMm={k:max(r['gripMm'][k] for r in rows) for k in groups},gate=all(r['gate'] for r in rows))
    if trust:
        saved=g.load(trust)
        for key,path in [('sourceSha256',source),('motionSha256',motion),('propSha256',prop)]:g.check(g.digest(path)==saved[key],key+' mismatch')
        x=np.array(saved['record']['parameters']);hi=np.r_[np.full(6,1/np.sqrt(3)),np.full(n,np.radians(110)),np.full(k,np.radians(40))];lo=np.r_[-np.full(6,1/np.sqrt(3)),np.zeros(n),-np.full(k,np.radians(40))]
        g.check(x.shape==hi.shape and np.isfinite(x).all() and (x>=lo-1e-8).all() and (x<=hi+1e-8).all(),'Invalid seed')
        def clear(row):return not any(row[v] for v in ('penetration','gripCrossings','otherCrossings','digitPairs'))
        def score(row):return sum(max(v-(3 if key=='palm' else 2),0) for field in ('worstGripMm','worstExteriorMm') for key,v in row[field].items())
        def quick(q):
            v=pose(q,frames[0]);total=0.
            for key,ids in groups.items():
                lim=3 if key=='palm' else 2
                a=g.distance(f,v[ids])*1000;b=min(np.min(abs(g.distance(h,v[ids]))) for h in [f,*fs.values()])*1000
                total+=max(a.min()-lim,0)+max(b-lim,0)
            return total
        base=exact(x);g.check(clear(base),'Need collision-free seed');best=score(base);records=[base];trials=[]
        start=time.monotonic();rng=np.random.default_rng(42)
        def save():g.write(out/'trust.json',dict(status='research_only',record=records[-1],records=records,trials=trials,sourceSha256=g.digest(source),motionSha256=g.digest(motion),propSha256=g.digest(prop),objective='sum of excess worst gaps, no sampled collision accepted'))
        save();print('BASE',best,base['worstGripMm'],base['worstExteriorMm'],flush=True)
        scales=np.r_[np.full(3,.035),np.full(3,.045),np.full(n,np.radians(3)),np.full(k,np.radians(3))]
        for cycle in range(12):
            factor=1. if cycle<4 else .5 if cycle<8 else .25;dirs=[]
            for i in range(len(x)):
                for sign in (-1,1):
                    d=np.zeros_like(x);d[i]=sign*scales[i]*factor;dirs.append(d)
            for label in ('index','pinky'):
                if label not in j['fingerChains']:continue
                idx=list(j['fingerChains']).index(label);ids=np.r_[np.arange(6),[6+controls.index(b) for b in j['fingerChains'][label]],6+n+idx]
                for _ in range(24):
                    d=np.zeros_like(x);d[ids]=rng.normal(size=len(ids))*scales[ids]*factor*.7;dirs.append(d)
            local=quick(x);rank=[]
            for d in dirs:
                if time.monotonic()-start>budget:break
                q=np.clip(x+d,lo,hi)
                if np.array_equal(q,x):continue
                val=quick(q)
                if val<local-1e-5:rank.append((val,q))
            rank.sort(key=lambda z:z[0]);accepted=False
            for val,q in rank[:18]:
                if time.monotonic()-start>budget:break
                r=exact(q,[frames[0]]);trial=dict(cycle=cycle,score=val,screenClear=clear(r));trials.append(trial)
                if not clear(r):continue
                r=exact(q);trial.update(fullClear=clear(r),fullScore=score(r))
                if clear(r) and score(r)<best-1e-5:
                    x=q;best=score(r);records.append(r);accepted=True;print('ACCEPT',cycle,best,r['worstGripMm'],r['worstExteriorMm'],flush=True);save();break
            if not accepted:print('NO_STEP',cycle,len(rank),flush=True)
            if time.monotonic()-start>budget or records[-1]['gate']:break
        save();print('RESULT',len(records)-1,len(trials),best,records[-1]['gate'],flush=True);return records
    if validate:
        saved=g.load(validate)
        for key,path in [('sourceSha256',source),('motionSha256',motion),('propSha256',prop)]:g.check(g.digest(path)==saved[key],key+' mismatch')
        x=np.array(saved['records'][-1]['parameters']);row=exact(x)
        g.write(out/'validation.json',dict(status='research_only',record=row,sourceSha256=g.digest(source),motionSha256=g.digest(motion),propSha256=g.digest(prop)))
        print({k:v for k,v in row.items() if k not in ('parameters','frames')},flush=True);return [row]
    if continuation:
        saved=g.load(continuation);seed=np.array(saved['records'][0]['parameters']);target=np.array(saved['records'][1]['parameters'])
        def clear(row):return not any(row[k] for k in ('penetration','gripCrossings','otherCrossings','digitPairs'))
        def score(row):
            return sum(max(v-(3 if k=='palm' else 2),0) for k,v in row['worstGripMm'].items())+sum(max(v-(3 if k=='palm' else 2),0) for k,v in row['worstExteriorMm'].items())
        full=exact(seed);g.check(clear(full),'Continuation needs clean seed');records=[dict(**full,method='original_clear_seed')];trials=[]
        if resume:
            previous=g.load(resume);records=previous['records'];trials=previous['trials'];seed=np.array(records[-1]['parameters']);full=exact(seed);g.check(clear(full),'Resume needs clean seed')
        # Single-frame screening then full original pose suite before committing a step.
        x=seed.copy();best=score(full)
        blocks=[np.arange(len(seed)),np.arange(6)]
        for i,chain in enumerate(j['fingerChains'].values()):blocks.append(np.array([6+controls.index(b) for b in chain]+[6+n+i]))
        if resume:
            blocks=[blocks[4],blocks[2],blocks[1]] # pinky, index, socket
        for cycle in range(1 if resume else 2):
            for block in blocks:
                for alpha in ((.5,.25,.125,.0625,.03125) if resume else (1.,.5,.25,.125,.0625)):
                    q=x.copy();q[block]+=alpha*(target[block]-x[block]);r=exact(q,[frames[0]])
                    trial=dict(cycle=cycle,block=block.tolist(),alpha=alpha,clearScreen=clear(r),scoreScreen=score(r));trials.append(trial)
                    if not clear(r) or score(r)>=best:continue
                    r=exact(q);trial.update(fullClear=clear(r),fullScore=score(r))
                    if clear(r) and score(r)<best-1e-5:
                        x=q;best=score(r);records.append(dict(**r,method='accepted_clear_step',cycle=cycle,block=block.tolist(),alpha=alpha));print('accepted',cycle,block.tolist(),alpha,best,r['exteriorNearPads'],r['nearPads'],flush=True)
                        break
                g.write(out/'continuation.json',dict(status='research_only',records=records,trials=trials,sourceSha256=g.digest(source),motionSha256=g.digest(motion),propSha256=g.digest(prop)))
        return records
    seeds=[np.array(r['candidates'][-1]['parameters']) for r in old];records=[]
    lo=gp.min(0)-.055;hi=gp.max(0)+.055
    axes=[np.linspace(a,b,int(np.ceil((b-a)/.0015))+1) for a,b in zip(lo,hi)];g.check(np.prod(list(map(len,axes)))<4000000,'grid budget')
    d=field(f,axes);ex=abs(d)
    for h in fs.values():ex=np.minimum(ex,field(h,axes,True))
    signed=RegularGridInterpolator(axes,d,bounds_error=False,fill_value=.075);ext=RegularGridInterpolator(axes,ex,bounds_error=False,fill_value=.075)
    print('grid',list(map(len,axes)),flush=True)
    upper=np.r_[np.full(6,1/np.sqrt(3)),np.full(n,np.radians(110)),np.full(k,np.radians(40))];lower=np.r_[-np.full(6,1/np.sqrt(3)),np.zeros(n),-np.full(k,np.radians(40))]
    def save():g.write(out/'report.json',dict(status='research_only',sourceSha256=g.digest(source),motionSha256=g.digest(motion),propSha256=g.digest(prop),gridSpacingMaxMm=1.5,records=records))
    for seedidx,seed in enumerate(seeds):
        before=exact(seed);before.update(method='saved_seed',seed=seedidx);records.append(before);save()
        print('seed',seedidx,{k:v for k,v in before.items() if k not in ('frames','parameters')},flush=True)
        q0=pose(seed,frames[0]);s0=g.samples(q0,t);sel=np.flatnonzero((signed(s0)<.012)|(ext(s0)<.012))[::3]
        drift=max(float(np.linalg.norm(pose(seed,fr)-q0,axis=1).max()) for fr in frames)
        chosen=[frames[0]] if drift<1e-5 else [frames[0],frames[-1]]
        pairs=[];ns=list(df)
        for i,a in enumerate(ns):
            for b in ns[i+1:]:
                ia=np.unique(df[a]);ib=np.unique(df[b]);
                if not len(ia) or not len(ib):continue
                ds,ix=cKDTree(q0[ib]).query(q0[ia]);keep=ds<.009;pairs.extend(zip(ia[keep],ib[ix[keep]]))
        pairs=np.array(pairs,dtype=int).reshape(-1,2)
        for target in (.8,1.3):
            def objective(x):
                res=[]
                for fr in chosen:
                    q=pose(x,fr);s=g.samples(q,t)[sel];d=signed(s)*1000;e=ext(s)*1000
                    res.extend(4*np.minimum(d-.4,0));res.extend(2*np.minimum(e-.55,0))
                    for key,v in groups.items():
                        lim=3 if key=='palm' else 2;dg=signed(q[v])*1000;de=ext(q[v])*1000
                        res.extend([4*max(dg.min()-(lim-.25),0),3*(de.min()-target)])
                    if len(pairs):res.extend(3*np.minimum(np.linalg.norm(q[pairs[:,0]]-q[pairs[:,1]],axis=1)*1000-1.0,0))
                res.extend(.8*(x-seed));return np.asarray(res)
            window=np.r_[np.full(6,.25),np.full(n,np.radians(18)),np.full(k,np.radians(18))];low=np.maximum(lower,seed-window);high=np.minimum(upper,seed+window)
            a=time.perf_counter();res=least_squares(objective,np.clip(seed,low+1e-8,high-1e-8),bounds=(low,high),max_nfev=35,ftol=1e-4,xtol=1e-4,gtol=1e-4,diff_step=1e-3)
            row=exact(res.x);row.update(method='exact_field_refinement',seed=seedidx,targetMm=target,nfev=res.nfev,seconds=time.perf_counter()-a,activeSamples=len(sel),optimizerFrames=len(chosen));records.append(row);save()
            print('candidate',{k:v for k,v in row.items() if k not in ('frames','parameters')},flush=True)
    return records
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('recipe',type=Path);a.add_argument('prior',nargs='+',type=Path);a.add_argument('--out',required=True,type=Path);a.add_argument('--continuation',type=Path);a.add_argument('--resume',type=Path);a.add_argument('--validate',type=Path);a.add_argument('--trust',type=Path);a.add_argument('--budget',type=float,default=30);p=a.parse_args();p.out.mkdir(parents=True,exist_ok=False);g.write(p.out/'recipe.json',g.load(p.recipe));run(p.recipe,p.prior,p.out,p.continuation,p.resume,p.validate,p.trust,p.budget)
