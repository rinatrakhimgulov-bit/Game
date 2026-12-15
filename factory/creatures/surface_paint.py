"""Object-space vertex painting. Inspired by Claude lab3d tex.py and paint_skin.
This is not a UV atlas or texel-space bake. No assets from the external lab are copied.
"""
import numpy as np

def noise3(p, frequency, seed):
    p=np.asarray(p,float)*frequency
    i=np.floor(p).astype(np.int64)
    f=p-i
    f=f*f*(3-2*f)
    out=np.zeros(len(p))
    for x in (0,1):
        for y in (0,1):
            for z in (0,1):
                q=i+[x,y,z]
                # Stable integer hash; bounded to 32-bit to avoid platform RNG state.
                h=(q[:,0]*73856093 ^ q[:,1]*19349663 ^ q[:,2]*83492791 ^ int(seed)*2654435761)&0xffffffff
                h=((h^(h>>13))*1274126177)&0xffffffff
                v=((h^(h>>16))&65535)/65535.
                weight=np.prod(np.where([x,y,z],f,1-f),axis=1)
                out+=v*weight
    return out

def falloff(p,center,radii):
    d=np.linalg.norm((p-np.asarray(center))/np.asarray(radii),axis=1)
    k=np.clip(1-d,0,1)
    return k*k*(3-2*k)

def surface_paint(p,job,rig,mat):
    """Paint anatomical regions in bind-space; duplicate vertices get equal color."""
    seed=job["seed"]
    broad=noise3(p,10,seed)
    mottled=noise3(p,36,seed+7)
    if mat=="cloth":
        # Dust at the hems, darker folds and irregular faded patches.
        hip=rig.j["pelvis"]
        hem=np.clip((hip[1]+.12-p[:,1])/.65,0,1)
        v=np.clip(.76+.22*broad+.10*(mottled-.5)-.12*hem,.42,1)
        return v[:,None]*np.ones((1,3))
    if mat!="skin":
        return None
    if job['materials'].get('paintProfile')=='pigment_v2':
        return pigment(p,job,rig)
    h=rig.j["head"]
    pale=falloff(p,h+[0,.015,.05],[.12,.15,.15])
    grime=np.zeros(len(p))
    for s in ("_l","_r"):
        for name,radii in (("hand",(.15,.23,.18)),("foot",(.14,.16,.22)),("calf",(.13,.15,.17))):
            grime=np.maximum(grime,falloff(p,rig.j[name+s],radii))
    warp=np.column_stack([noise3(p,12,seed+k)-.5 for k in (21,22,23)])*.026
    veins=np.clip(1-abs(noise3(p+warp,18,seed+31)-.5)/.052,0,1)
    veins*=.35+.65*grime
    value=np.clip(.83+.19*broad+.09*(mottled-.5)-.16*grime,.46,1)
    rgb=value[:,None]*np.ones((1,3))
    rgb*=1-veins[:,None]*[.21,.34,.25]
    rgb=rgb*(1-.23*pale[:,None])+pale[:,None]*.23*np.array([.99,.98,.91])
    for s in (-1,1):
        eye=falloff(p,h+[s*.046,.036,.088],[.046,.042,.076])
        cheek=falloff(p,h+[s*.07,-.020,.075],[.036,.051,.056])
        rgb*=1-np.maximum(.58*eye,.24*cheek)[:,None]
    return np.clip(rgb,.03,1)

def pigment(p,job,rig):
    """Bind-space pigments only; no normal, view or light dependent terms."""
    seed=job["seed"]
    p=np.asarray(p,float)
    h=rig.j["head"]
    broad=noise3(p,8,seed+101)-.5
    grain=noise3(p,57,seed+102)-.5
    # Subtle variation, not baked shadows in eye sockets or on downward faces.
    value=np.clip(.89+.16*broad+.035*grain,.76,1.)
    red=falloff(p,h+[0,-.015,.035],[.15,.12,.15])*.10
    for side in ("_l","_r"):
        red=np.maximum(red,.10*falloff(p,rig.j["hand"+side],[.12,.18,.13]))
    warp=np.column_stack([noise3(p,11,seed+k)-.5 for k in (111,112,113)])*.018
    veins=np.maximum(0,1-abs(noise3(p+warp,16,seed+114)-.5)/.045)*.11
    rgb=value[:,None]*np.ones((1,3))
    rgb*=1-red[:,None]*np.array([.04,.45,.50])
    rgb*=1-veins[:,None]*np.array([.34,.19,.08])
    return np.clip(rgb,0,1)
