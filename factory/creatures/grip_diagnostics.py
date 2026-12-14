"""M4: offline grip contact diagnostics on actual skinned finger meshes.

The cylindrical gauge is NOT the game weapon; no claim of validated grip.
Use VTK triangle contacts for pair intersections and analytic finite cylinder
signed distances to quantify contact/penetration. Work in hand-local space.
"""
import numpy as np
from .articulated_hand import finger_layout,add_articulated_hand
from .anatomy import Parts
from .motion import pose
from surface import poly,contacts

def skin_local(r,frame,p,w,hand):
    origin,rotation=frame.world(hand)
    mats=[frame.world(name) for name in r.names]
    points=np.zeros_like(p,dtype=float)
    for i,(center,rot) in enumerate(mats):
        if not np.any(w[:,i]): continue
        points+=w[:,i,None]*((p-r.j[r.names[i]])@rot.T+center)
    return (points-origin)@rotation

def cylinder_sdf(p,center,radius,half_length):
    # Finite capped cylinder along local X. Signed distance in metres.
    q=np.asarray(p)-np.asarray(center)
    d=np.column_stack([np.linalg.norm(q[:,1:],axis=1)-radius,abs(q[:,0])-half_length])
    return np.linalg.norm(np.maximum(d,0),axis=1)+np.minimum(np.max(d,axis=1),0)

def samples(p,t):
    # Vertex, edge midpoint and triangle centroid samples. This is not a
    # continuous penetration proof; triangle crossings are reported separately.
    tri=p[t]
    return np.vstack([p,tri.mean(1),(tri[:,0]+tri[:,1])/2,(tri[:,1]+tri[:,2])/2,(tri[:,2]+tri[:,0])/2])

def inspect_pose(r,frame,s,f,center,radius=.016,half_length=.11):
    parts=Parts(r)
    add_articulated_hand(parts,s,f)
    layouts=list(finger_layout(r,s,f))
    results=[]; surfaces=[]
    for finger,(p,t,w) in zip(layouts,parts.groups["Digits"]):
        p=skin_local(r,frame,p,w,"hand"+f)
        dist=cylinder_sdf(samples(p,t),center,radius,half_length)
        surfaces.append((finger["names"][0],poly(p,t)))
        results.append(dict(finger=finger["names"][0],minGapMm=round(1000*float(dist.min()),4),
                            penetrationSamples=int((dist<-.001).sum()),
                            nearSamples=int((abs(dist)<=.001).sum()),samples=len(dist)))
    pairs=[]
    for i,(name,a) in enumerate(surfaces):
        for other,b in surfaces[i+1:]:
            hit=contacts(a,b)
            if len(hit): pairs.append(dict(a=name,b=other,trianglePairs=len(hit)))
    return dict(fingers=results,intersections=pairs)

def inspect_job(r,params):
    rows=[]
    for s,f in ((-1,"_r"),(1,"_l")):
        # Fixed, explicit probe in the palm coordinate frame. Do not optimize
        # the gauge to disguise an invalid pose.
        center=[0.,-.115*r.shape["palm"],.060*r.shape["palm"]]
        for role in ("Stand","Guard","Block","Use","High","Mid","Low"):
            for phase in (0.,.46,1.):
                rows.append(dict(hand=f,role=role,phase=phase,
                    **inspect_pose(r,pose(r,role,phase,params),s,f,center)))
    return dict(status="diagnostic_only",probe=dict(shape="finite cylinder",radiusMm=16,
           halfLengthMm=110,axis="hand local X",centerFormula=[0,-.115,.060],
           centerScaledBy="palm"),poses=rows,
           intersectingPoses=sum(bool(x["intersections"]) for x in rows),
           penetratingPoses=sum(any(z["penetrationSamples"] for z in x["fingers"]) for x in rows),
           noNearContactPoses=sum(not any(z["nearSamples"] for z in x["fingers"]) for x in rows))
