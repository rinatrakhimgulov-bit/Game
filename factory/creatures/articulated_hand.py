"""M3: reusable articulated mutant hand, authored in bind space.

Uses existing SciPy interpolated sweeps and continuous weights. Each finger
has independent proximal, middle and distal phalanges; thumb has two.
This is a creature module, not a validated human weapon-grip solution.
"""
import numpy as np
from scipy.spatial.transform import Rotation
from .geometry import sweep, unit

def finger_layout(r,s,f):
    """Describe geometry and joint positions once for both rig and mesh."""
    a=r.shape
    scale=a["palm"]*(1-.5*s*a["asymmetry"])
    short=.78 if r.garment_profile!="none" else 1.
    refined=r.hand_profile=="articulated_v2"
    pitch=min(.045,.15/max(1,a["digits"]-1))
    for i in range(a["digits"]):
        off=i-(a["digits"]-1)*.5
        name="talon"+str(i)+f
        root=r.j[name]
        delta=np.array([s*(.014 if refined else .052)*off,-.154+.018*abs(off),.047])*scale*short
        yield dict(names=[name,"talon"+str(i)+"_mid"+f,"talon"+str(i)+"_tip"+f],
                   root=root,delta=delta,breaks=[0.,.39,.72],
                   radius=(min(.018,.39*pitch) if refined else .024)*scale,thumb=False)
    root=r.j["hand"+f]+np.array([-s*(.087 if refined else .059),-.041,.019])*scale
    delta=np.array([-s*(.055 if refined else .075),-.092,.074])*scale
    yield dict(names=["thumb"+f,"thumb_tip"+f],root=root,delta=delta,
               breaks=[0.,.54],radius=(.020 if refined else .029)*scale,thumb=True)

def add_hand_joints(r,s,f):
    for finger in finger_layout(r,s,f):
        parent="hand"+f
        for name,u in zip(finger["names"],finger["breaks"]):
            if name not in r.j:
                r.add(name,parent,finger["root"]+u*finger["delta"])
            parent=name

def smooth(x):
    x=np.clip(x,0.,1.)
    return x*x*(3-2*x)

def finger_weights(p,r,finger,hand):
    root,delta=finger["root"],finger["delta"]
    u=(p-root)@delta/(delta@delta)
    w=np.zeros((len(p),len(r.names)))
    current=np.ones(len(p))
    parent=hand
    for i,(name,start) in enumerate(zip(finger["names"],finger["breaks"])):
        # Smooth transition on both sides of each anatomical joint.
        width=.17 if i==0 else .13
        next_weight=smooth((u-start+width)/(2*width))
        w[:,r.names.index(parent)]=current*(1-next_weight)
        current*=next_weight
        parent=name
    w[:,r.names.index(parent)]=current
    return w

def add_articulated_hand(parts,s,f):
    r=parts.rig
    for finger in finger_layout(r,s,f):
        root,delta=finger["root"],finger["delta"]
        tip=root+delta
        radius=finger["radius"]
        params=[-.17,0.,*finger["breaks"][1:],1.]
        centers=[root+u*delta for u in params]
        radii=[radius*(1.05-.43*max(0.,u)) for u in params]
        p,t=sweep(centers,radii,sides=12)
        w=finger_weights(p,r,finger,"hand"+f)
        parts.add("Digits","muscle",p,t,w)
        if not finger["thumb"]:
            # The claw is rigid relative to the final phalanx, not the root.
            short=.78 if r.garment_profile!="none" else 1.
            parts.curve("Claws","bone",finger["names"][-1],
                        [tip+[0,.014,-.007],tip+np.array([0,-.046,.012])*short,
                         tip+np.array([-s*.014,-.091,.067])*short,
                         tip+np.array([-s*.039,-.093,.125])*short],
                        [.023,.019,.011,.0015],ridge=.13)

def animate_hand(r,m,s,f,guard,arc,brace,use,wave):
    for finger in finger_layout(r,s,f):
        direction=unit(finger["delta"])
        # Rotate the phalanges toward the local palm-facing direction.
        axis=unit(np.cross(direction,[0.,0.,1.]))
        if r.hand_profile=="articulated_v2" and not finger["thumb"]:
            axis=np.array([-1.,0.,0.]) # parallel curl planes preserve finger spacing
        curl=np.clip(.15+.40*guard+.35*brace+.24*use-.33*arc+.045*wave,0.,1.)
        limits=[30,48,35] if not finger["thumb"] else [23,34]
        for name,limit in zip(finger["names"],limits):
            m[name]=Rotation.from_rotvec(axis*np.deg2rad(limit*curl)).as_matrix()
