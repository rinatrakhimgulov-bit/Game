"""M5: bounded offline candidate grasp fitting; never changes runtime motion.

Compare independent phalanx angles (SciPy Powell) with a deterministic
one-parameter curl search. Evaluate both on a fixed, declared cylinder.
Only an experimental pose, not force closure or a game weapon socket.
"""
import numpy as np
from scipy.optimize import minimize, minimize_scalar
from scipy.spatial.transform import Rotation
from .anatomy import Parts
from .articulated_hand import finger_layout, add_articulated_hand
from .geometry import unit
from .motion import Pose
from .grip_diagnostics import cylinder_sdf, skin_local, samples, inspect_pose

def axis_for(r,finger):
    if r.hand_profile=="articulated_v2" and not finger["thumb"]:
        return np.array([-1.,0.,0.])
    return unit(np.cross(unit(finger["delta"]),[0.,0.,1.]))

def install(frame,r,finger,angles):
    axis=axis_for(r,finger)
    for name,angle in zip(finger["names"],angles):
        frame.local[name]=Rotation.from_rotvec(axis*np.deg2rad(angle)).as_matrix()

def evaluate(r,s,f,center,method):
    parts=Parts(r);add_articulated_hand(parts,s,f)
    frame=Pose(r); fitted=[]
    for finger,(p,t,w) in zip(finger_layout(r,s,f),parts.groups["Digits"]):
        limits=np.array([30.,48.,35.] if not finger["thumb"] else [23.,34.])
        def objective(x):
            install(frame,r,finger,x)
            q=skin_local(r,frame,p,w,"hand"+f)
            d=cylinder_sdf(samples(q,t),center,.016,.11)*1000
            # Target 0..1 mm surface gap. Penalize negative clearance,
            # including samples away from the single deepest vertex.
            return float(12*max(-d.min(),0)**2+max(d.min()-.7,0)**2+
                         2*np.mean(np.minimum(d,0)**2)+.00003*np.sum((x-.4*limits)**2))
        grid=np.linspace(0,1,13)
        vals=[objective(limits*u) for u in grid]
        idx=int(np.argmin(vals))
        a,b=grid[max(0,idx-1)],grid[min(len(grid)-1,idx+1)]
        opt=minimize_scalar(lambda u:objective(limits*u),bounds=(a,b),method="bounded",
                            options=dict(xatol=.001,maxiter=30))
        angle=limits*opt.x
        if vals[idx]<objective(angle): angle=limits*grid[idx]
        if method=="scipy_powell":
            res=minimize(objective,angle,bounds=list(zip(np.zeros(len(limits)),limits)),
                         method="Powell",options=dict(maxiter=14,xtol=.1,ftol=.001))
            if np.isfinite(res.fun) and res.fun<objective(angle):
                angle=np.clip(res.x,0,limits)
        score=objective(angle)
        install(frame,r,finger,angle)
        fitted.append(dict(finger=finger["names"][0],bones=finger["names"],
                           anglesDeg=angle.round(6).tolist(),objective=score))
    info=inspect_pose(r,frame,s,f,center)
    touching=sum(z["nearSamples"]>0 for z in info["fingers"])
    penetration=sum(z["penetrationSamples"] for z in info["fingers"])
    worst=min(z["minGapMm"] for z in info["fingers"])
    pass_gate=not info["intersections"] and penetration==0 and touching==len(fitted)
    return dict(method=method,angles=fitted,touchingFingers=touching,
                penetrationSamples=penetration,worstGapMm=worst,
                gate=pass_gate,**info)

def fit_grip(r):
    # Defined before search; same gauge for both methods. This differs from
    # M4's diagnostic probe, which intersects the bind knuckles by design.
    center=[0.,-.168*r.shape["palm"],.108*r.shape["palm"]]
    result=[]
    for s,f in ((-1,"_r"),(1,"_l")):
        methods=[evaluate(r,s,f,center,m) for m in ("bounded_curl","scipy_powell")]
        def rank(v):
            return (not v["gate"],len(v["intersections"]),v["penetrationSamples"],
                    -v["touchingFingers"],max(0,-v["worstGapMm"]))
        best=min(methods,key=rank)
        result.append(dict(hand=f,selected=best["method"] if best["gate"] else None,
                           bestDiagnostic=best["method"],candidates=methods))
    return dict(status="candidate_only",probe=dict(center=center,radiusMm=16,halfLengthMm=110,axis="hand local X"),
                hands=result)
