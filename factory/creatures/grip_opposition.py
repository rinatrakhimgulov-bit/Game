"""M6: fit opposing thumbs and finger flexion to fixed handle gauges.

Offline experimental solver. Never install a pose automatically. Compare
one-axis and opposition-enabled candidates on identical geometry and gauges.
"""
import numpy as np
from scipy.optimize import minimize
from scipy.spatial.transform import Rotation
from .anatomy import Parts
from .articulated_hand import finger_layout, add_articulated_hand
from .grip_fit import axis_for
from .grip_diagnostics import cylinder_sdf, skin_local, samples
from .motion import Pose
from surface import poly,contacts

def install(frame,r,finger,angles,opposition,s):
    axis=axis_for(r,finger)
    for i,(name,a) in enumerate(zip(finger["names"],angles)):
        rot=Rotation.from_rotvec(axis*np.deg2rad(a)).as_matrix()
        if i==0 and finger["thumb"]:
            rot=Rotation.from_rotvec([0.,0.,s*np.deg2rad(opposition)]).as_matrix()@rot
        frame.local[name]=rot

def mesh_local(r,frame,item,hand):
    p,t,w=item
    return skin_local(r,frame,p,w,hand),t

def fit(r,s,f,radius,method):
    hand="hand"+f
    center=np.array([0.,-.168,.108])*r.shape["palm"]
    parts=Parts(r);add_articulated_hand(parts,s,f)
    layouts=list(finger_layout(r,s,f))
    digits=parts.groups["Digits"];claws=parts.groups["Claws"]
    frame=Pose(r);parameters=[]
    for i,(finger,item) in enumerate(zip(layouts,digits)):
        p,t,w=item
        distal=((p-finger["root"])@finger["delta"]/(finger["delta"]@finger["delta"]))>.65
        limits=np.array([30.,48.,35.] if not finger["thumb"] else [23.,34.])
        oppose=finger["thumb"] and method=="opposition"
        bounds=list(zip(np.zeros(len(limits)),limits))+([(-15.,70.)] if oppose else [])
        def set_angles(x):
            install(frame,r,finger,x[:len(limits)],x[-1] if oppose else 0.,s)
        def objective(x):
            set_angles(x)
            q,t=mesh_local(r,frame,item,hand)
            d=cylinder_sdf(samples(q,t),center,radius,.11)*1000
            pad=cylinder_sdf(q[distal],center,radius,.11)*1000
            cost=20*max(.15-d.min(),0)**2+2*np.mean(np.minimum(d,0)**2)
            cost+=max(pad.min()-.65,0)**2+.00003*np.sum((x[:len(limits)]-.4*limits)**2)
            if not finger["thumb"]:
                cp,ct=mesh_local(r,frame,claws[i],hand)
                cd=cylinder_sdf(samples(cp,ct),center,radius,.11)*1000
                cost+=20*max(-cd.min(),0)**2
            return float(cost)
        seeds=[np.r_[limits*u,theta] if oppose else limits*u
               for u in (.15,.65) for theta in ((0.,45.) if oppose else (0.,))]
        best=None
        for seed in seeds:
            opt=minimize(objective,seed,bounds=bounds,method="Powell",
                         options=dict(maxiter=14,xtol=.1,ftol=.001))
            for x in (seed,opt.x):
                x=np.clip(x,[a for a,b in bounds],[b for a,b in bounds])
                val=objective(x)
                if np.isfinite(val) and (best is None or val<best[0]): best=(val,x.copy())
        if best is None: raise ValueError("No finite grip candidate")
        set_angles(best[1])
        parameters.append(dict(finger=finger["names"][0],bones=finger["names"],
            anglesDeg=best[1][:len(limits)].tolist(),oppositionDeg=float(best[1][-1]) if oppose else 0.))
    # Independent check of complete finger and claw meshes after all angles are fixed.
    surfaces=[];results=[]
    for i,(finger,item) in enumerate(zip(layouts,digits)):
        p,t,w=item;q,t=mesh_local(r,frame,item,hand)
        distal=((p-finger["root"])@finger["delta"]/(finger["delta"]@finger["delta"]))>.65
        d=cylinder_sdf(samples(q,t),center,radius,.11)*1000
        pad=cylinder_sdf(q[distal],center,radius,.11)*1000
        row=dict(finger=finger["names"][0],minGapMm=float(d.min()),
                 penetrationSamples=int((d<-.25).sum()),
                 distalNear=int(((pad>=-.25)&(pad<=1.)).sum()))
        surfaces.append((i,"finger",poly(q,t)))
        if not finger["thumb"]:
            cp,ct=mesh_local(r,frame,claws[i],hand)
            cd=cylinder_sdf(samples(cp,ct),center,radius,.11)*1000
            row.update(clawMinGapMm=float(cd.min()),clawPenetrationSamples=int((cd<-.25).sum()))
            surfaces.append((i,"claw",poly(cp,ct)))
        results.append(row)
    overlaps=[]
    for i,(owner,kind,a) in enumerate(surfaces):
        for other,okind,b in surfaces[i+1:]:
            if owner==other: continue # authored same-digit claw attachment
            hit=contacts(a,b)
            if len(hit): overlaps.append(dict(a=owner,aKind=kind,b=other,bKind=okind,pairs=len(hit)))
    near=sum(x["distalNear"]>0 for x in results)
    penetration=sum(x["penetrationSamples"]+x.get("clawPenetrationSamples",0) for x in results)
    worst=min(min(x["minGapMm"],x.get("clawMinGapMm",float("inf"))) for x in results)
    return dict(method=method,radiusMm=radius*1000,hand=f,center=center.tolist(),
                parameters=parameters,digits=results,overlaps=overlaps,
                distalContactDigits=near,penetrationSamples=penetration,worstGapMm=worst,
                gate=near==len(layouts) and not overlaps and penetration==0)

def compare(r):
    rows=[]
    for radius in (.012,.016,.020):
        for s,f in ((-1,"_r"),(1,"_l")):
            rows.append(dict(radiusMm=radius*1000,hand=f,
                candidates=[fit(r,s,f,radius,m) for m in ("flexion_only","opposition")]))
    return dict(status="experimental_static_sample_gate",cases=rows,
                limitations=["no palm/handle clearance","no force closure","no continuous collision check","not actual game weapon"])
