"""Offline fit of reusable garments against actual skinned body surfaces.

Correct in bind space using the inverse of blended joint transforms. Corrections
are bounded, so the solver cannot silently destroy the concept to pass QA.
The existing independent Three.js review remains authoritative.
"""
import numpy as np
from surface import Surface, contacts, poly
from .motion import pose
from .surface_garments import clip_patch, shell
from .drape_garments import fit_drape

POSES=(("Stand",0),("Guard",.25),("Walk",.25),("High",.46),
       ("Mid",.46),("Low",.46),("Recoil",.5),("Down",1.))

def top_four(w):
    ids=np.argsort(-w,axis=1)[:,:4]
    out=np.zeros_like(w)
    np.put_along_axis(out,ids,np.take_along_axis(w,ids,axis=1),axis=1)
    return out/np.maximum(out.sum(1,keepdims=True),1e-12)

def transforms(r, frame):
    if frame is None:
        return np.tile(np.eye(3),(len(r.names),1,1)),np.zeros((len(r.names),3))
    pairs=[frame.world(name) for name in r.names]
    rot=np.asarray([m for _,m in pairs])
    xyz=np.asarray([p for p,_ in pairs])
    return rot,xyz-np.einsum("nij,nj->ni",rot,r.heads)

def blended(w,rot,shift):
    return np.einsum("nb,bij->nij",w,rot),w@shift

def skin(p,mat,offset):
    return np.einsum("nij,nj->ni",mat,p)+offset

def limited(delta,cap):
    size=np.linalg.norm(delta,axis=1,keepdims=True)
    return delta*np.minimum(1,cap/np.maximum(size,1e-12))

def neighbours(t,n):
    edges=np.vstack((t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]))
    edges=np.unique(np.vstack((edges,edges[:,::-1])),axis=0)
    degree=np.maximum(np.bincount(edges[:,0],minlength=n),1)[:,None]
    return edges,degree

def solve_panel(p,t,w,targets,cap=.055,passes=4):
    # Solve welded original vertices, before UV duplication. Preserve the shell.
    original=p.copy()
    x=p.copy()
    w4=top_four(w)
    edges,degree=neighbours(t,len(p))
    frames=[(surface,*blended(w4,rot,shift)) for surface,rot,shift in targets]
    for _ in range(passes):
        for surface,mat,off in frames:
            pts=skin(x,mat,off)
            _,normal,gap,_,_=surface.nearest(pts)
            need=np.maximum(.008-gap,0)
            hits=contacts(poly(pts,t),surface.poly)
            if len(hits):
                ids=np.unique(t[hits[:,0]])
                need[ids]=np.maximum(need[ids],.009)
            # Ignore distant extrapolated normals and handle only near-surface contacts.
            need=np.minimum(need,.025)
            active=need>1e-5
            if not active.any():
                continue
            delta=np.zeros_like(x)
            # Pseudoinverse handles nearly singular blended joint matrices.
            delta[active]=np.einsum("nij,nj->ni",np.linalg.pinv(mat[active]),
                                    normal[active]*need[active,None])
            delta=limited(delta,.018)
            smooth=np.zeros_like(delta)
            np.add.at(smooth,edges[:,0],delta[edges[:,1]])
            x=original+limited(x-original+.78*delta+.22*smooth/degree,cap)
    return x

def fit_pose_rags(parts,params):
    r=parts.rig
    fit_drape(parts)
    p,t,w=parts.mesh("Organic")
    # Replace the failed rigid shoulder ring with a narrow, body-derived collar.
    c=r.j["chest"]
    local=p-c
    hem=-.20+.025*np.sin(34*local[:,0])+.016*np.cos(49*local[:,2])
    collar=np.minimum((local[:,1]-hem)/.055,(.17-local[:,1])/.045)
    collar=np.minimum(collar,(.23-abs(local[:,0]))/.05)
    front=np.minimum((local[:,2]-.040)/.06,(.075-abs(local[:,0]))/.05)
    collar=np.minimum(collar,-front)
    torso=w[:,[r.names.index(k) for k in ("waist","chest","neck")]].sum(axis=1)
    collar=np.minimum(collar,(torso-.48)*3)
    pp,tt,ww,nn=clip_patch(p,t,w,collar)
    parts.groups.pop("ScavengerMantle")
    parts.mats.pop("ScavengerMantle")
    parts.add("ScavengerMantle","cloth",*shell(pp,tt,ww,nn,.035,
        fold=.007*(1+np.sin(42*pp[:,0]+8*pp[:,1]))))
    # Same body, same skinning as output (strongest four weights).
    targets=[]
    for frame in [None]+[pose(r,role,phase,params) for role,phase in POSES]:
        rot,off=transforms(r,frame)
        mat,shift=blended(top_four(w),rot,off)
        targets.append((Surface(skin(p,mat,shift),t),rot,off))
    # Keep the already successful hood unchanged. Fit only the failing pieces.
    for name in ("ScavengerMantle","ScavengerBelt","ScavengerLappets"):
        fitted=[]
        for pp,tt,ww in parts.groups[name]:
            q=solve_panel(pp,tt,ww,targets)
            fitted.append((q,tt,ww))
        parts.groups[name]=fitted
