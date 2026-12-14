"""Hybrid clothing: body-derived hood and belt, independent free-hanging cloth panels.
No simulation. All geometry is in metres, bound to existing creature skeleton.
"""
import numpy as np
from .garments import panel
from .surface_garments import clip_patch, shell, normals

def radial_sampler(points, center):
    """Conservative sampled radial envelope around the garment attachment."""
    q=points-center
    angle=np.arctan2(q[:,0],q[:,2])
    radius=np.hypot(q[:,0],q[:,2])
    def sample(y,theta,minimum):
        d=np.abs(np.arctan2(np.sin(angle-theta),np.cos(angle-theta)))
        mask=(d<.30)&(np.abs(q[:,1]-y)<.048)
        if mask.any():
            return max(minimum,float(radius[mask].max()))
        return minimum
    return sample

def fit_drape(parts):
    r=parts.rig
    p,t,w=parts.mesh("Organic")
    h,c,hip=[r.j[k] for k in ("head","chest","pelvis")]
    local=p-h
    face_open=1-((local[:,0]/.095)**2+((local[:,1]+.015)/.14)**2)
    face_open=np.minimum(face_open,(local[:,2]-.033)/.035)
    mask=np.minimum((local[:,1]+.100)/.045,-face_open)
    mask=np.minimum(mask,(.17-abs(local[:,0]))/.05)
    mask=np.minimum(mask,(w[:,r.names.index("head")]+.65*w[:,r.names.index("neck")]-.42)*3)
    pp,tt,ww,nn=clip_patch(p,t,w,mask)
    # A modest crown clearance. Face rim stays open.
    folds=.008*(1+np.cos(50*pp[:,0]+12*pp[:,2]))
    parts.add("ScavengerHood","cloth",*shell(pp,tt,ww,nn,.035,fold=folds))
    # Collar and narrow drape over the back. Do not copy the shape of the deltoid.
    torso=w[:,[r.names.index(k) for k in ("waist","chest","neck")]].sum(axis=1)>.55
    sample=radial_sampler(p[torso],c)
    def mantle(u,v):
        th=.62+(2*np.pi-1.24)*v
        y=.136-.33*u+u**4*(.026*np.sin(17*th)+.015*np.cos(31*th))
        base=.115+.085*u
        rad=sample(y,th,base)+.037+.018*u*(1+np.cos(18*th+u*2))
        return c+[rad*np.sin(th),y,rad*np.cos(th)]
    pp,tt=panel(mantle,20,48)
    ww=np.zeros((len(pp),len(r.names)))
    blend=np.repeat(.36*(1-np.linspace(0,1,21))**2,49)
    ww[:,r.names.index("neck")]=blend
    ww[:,r.names.index("chest")]=1-blend
    parts.add("ScavengerMantle","cloth",*shell(pp,tt,ww,normals(pp,tt),0,thick=.002))
    # A belt follows the pelvis surface; the skirt itself does not follow the legs.
    q=p-hip
    mask=np.minimum((q[:,1]-.072)/.02,(.125-q[:,1])/.02)
    mask=np.minimum(mask,(.25-abs(q[:,0]))/.04)
    pp,tt,ww,nn=clip_patch(p,t,w,mask)
    parts.add("ScavengerBelt","cloth",*shell(pp,tt,ww,nn,.056))
    legs=w[:,[r.names.index(k) for k in ("pelvis","thigh_l","thigh_r")]].sum(axis=1)>.55
    sample=radial_sampler(p[legs],hip)
    lengths=[.52,.41,.46,.39,.56,.47,.42,.49,.35]
    for i,length in enumerate(lengths):
        angle=2*np.pi*i/len(lengths)
        def lappet(u,v):
            # Each independent piece starts at the belt and hangs loosely.
            th=angle+(v-.5)*(.71-.19*u)
            hem=.035*np.sin(15*v+i)+.022*np.cos(26*v+2*i)
            y=.105-u*(length+hem*u**5)
            base=.175+.052*u
            rad=sample(y,th,base)+.040+.025*u+.016*np.sin(12*v+i+2*u)
            return hip+[rad*np.sin(th),y,rad*np.cos(th)]
        pp,tt=panel(lappet,18,10)
        ww=np.zeros((len(pp),len(r.names)))
        follow=np.repeat(.62*np.linspace(0,1,19)**1.25,11)
        # Central front/back panels follow both thighs instead of snapping to one side.
        share=.5+.5*np.clip(np.sin(angle)*2,-1,1)
        ww[:,r.names.index("thigh_l")]=follow*share
        ww[:,r.names.index("thigh_r")]=follow*(1-share)
        ww[:,r.names.index("pelvis")]=1-follow
        parts.add("ScavengerLappets","cloth",*shell(pp,tt,ww,normals(pp,tt),0,thick=.002))
