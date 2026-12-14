"""Surface-derived clothing modules with inherited skin weights.

Independent implementation of the surface clipping and offset idea reviewed
in Claude's supplied lab3d prototype (pipeline/core.py: clip, shell).
No third-party character meshes or texture bytes are used here.
"""
import numpy as np
from compile_asset import ensure

def normals(p,t):
    n=np.zeros_like(p)
    cross=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]])
    for i in range(3):
        np.add.at(n,t[:,i],cross)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)

def clip_patch(p,t,w,field):
    """Clip triangles at the implicit boundary, interpolating positions, normals and weights."""
    n=normals(p,t)
    attrs=np.column_stack((p,n,w))
    values=np.asarray(field,float)
    ensure(values.shape==(len(p),) and np.isfinite(values).all(),"Invalid patch mask")
    # Resolve exact-zero vertices without emitting coincident intersection points.
    values=np.where(abs(values)<1e-7,1e-7,values)
    new=list(attrs)
    faces=[]
    cache={}
    def intersection(a,b):
        key=tuple(sorted((int(a),int(b))))
        if key not in cache:
            f=values[a]/(values[a]-values[b])
            cache[key]=len(new)
            new.append(attrs[a]+f*(attrs[b]-attrs[a]))
        return cache[key]
    for tri in t:
        poly=[]
        for a,b in zip(tri,np.roll(tri,-1)):
            if values[a]>0:
                poly.append(int(a))
            if (values[a]>0)!=(values[b]>0):
                poly.append(intersection(a,b))
        faces.extend((poly[0],poly[i],poly[i+1]) for i in range(1,len(poly)-1))
    ensure(len(faces)>0,"Empty cloth pattern")
    faces=np.asarray(faces,int)
    all_attrs=np.asarray(new)
    q=all_attrs[faces,:3]
    faces=faces[np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)>1e-10]
    used,inv=np.unique(faces,return_inverse=True)
    data=all_attrs[used]
    return data[:,:3],inv.reshape(-1,3),data[:,6:],data[:,3:6]

def shell(p,t,w,n,offset,thick=.0025,fold=None):
    """Offset a patch and add a real hem wall along each boundary edge."""
    n=n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
    gap=np.broadcast_to(offset,(len(p),)).copy()
    if fold is not None:
        gap+=np.maximum(fold,0)
    outer=p+n*(gap+thick)[:,None]
    inner=p+n*gap[:,None]
    directed=t[:,[[0,1],[1,2],[2,0]]].reshape(-1,2)
    _,inv,counts=np.unique(np.sort(directed,axis=1),axis=0,return_inverse=True,return_counts=True)
    edges=directed[counts[inv]==1]
    count=len(p)
    rim=[]
    for a,b in edges:
        rim.extend(((a,a+count,b),(b,a+count,b+count)))
    outp=np.vstack((outer,inner))
    outt=np.vstack((t,t[:,::-1]+count,np.asarray(rim,int).reshape(-1,3)))
    outw=np.vstack((w,w))
    q=outp[outt]
    good=np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)>1e-10
    return outp,outt[good],outw

def fit_surface_rags(parts):
    r=parts.rig
    p,t,w=parts.mesh("Organic")
    # Keep weights inherited from the actual body, rather than a second
    # independently posed approximation of the anatomy.
    h,c,hip=[r.j[k] for k in ("head","chest","pelvis")]
    x,y,z=p.T
    head=p-h
    face_open=1-((head[:,0]/.086)**2+((head[:,1]+.015)/.128)**2)
    face_open=np.minimum(face_open,(head[:,2]-.040)/.035)
    hood=np.minimum((head[:,1]+.094)/.045,-face_open)
    hood=np.minimum(hood,(.17-abs(head[:,0]))/.05)
    # Back and crown follow the sculpt. Avoid closing over the face.
    def add(name,mask,offset,fold):
        pp,tt,ww,nn=clip_patch(p,t,w,mask)
        ff=fold(pp) if fold else None
        parts.add(name,"cloth",*shell(pp,tt,ww,nn,offset,fold=ff))
    add("ScavengerHood",hood,.026,lambda q:.007*(1+np.cos(50*q[:,0]+12*q[:,2])))
    # Shoulder mantle with open chest, jagged bottom and separate neck/crown.
    local=p-c
    hem= -.18+.024*np.sin(34*local[:,0])+ .016*np.cos(49*local[:,2])
    collar=np.minimum((local[:,1]-hem)/.055,(.17-local[:,1])/.045)
    collar=np.minimum(collar,(.30-abs(local[:,0]))/.05)
    front=np.minimum((local[:,2]-.040)/.06,(.075-abs(local[:,0]))/.05)
    collar=np.minimum(collar,-front)
    add("ScavengerMantle",collar,.040,lambda q:.011*(1+np.sin(42*q[:,0]+8*q[:,1])))
    # A waist wrap follows the real pelvis surface. Each strip has its own
    # jagged hem and inherits the weights of the thigh it covers.
    local=p-hip
    theta=np.arctan2(local[:,0],local[:,2])
    hem=-.37+.075*np.sin(5*theta)+.035*np.cos(11*theta)
    strips=np.minimum((local[:,1]-hem)/.06,(.12-local[:,1])/.04)
    strips=np.minimum(strips,(.29-abs(local[:,0]))/.04)
    cuts=.87-np.cos(8*theta+1.5*local[:,1])
    strips=np.minimum(strips,np.maximum(cuts,(local[:,1]+.07)/.04))
    add("ScavengerLappets",strips,.032,lambda q:.009*(1+np.cos(53*q[:,0]+15*q[:,2])))
    belt=np.minimum((local[:,1]-.072)/.02,(.125-local[:,1])/.02)
    belt=np.minimum(belt,(.25-abs(local[:,0]))/.04)
    add("ScavengerBelt",belt,.051,None)
