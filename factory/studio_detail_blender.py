"""S2 offline high-poly sculpt and geometric normal transfer.

Runs in Blender; imports/exports plain NumPy arrays. No human template,
no runtime dependencies, no changes to low-poly skin or topology.
"""
import sys
import bpy
import numpy as np

def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)

def normals(p,t):
    n=np.zeros_like(p)
    np.add.at(n,t.ravel(),np.repeat(np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]),3,axis=0))
    return unit(n)

def surface(p,t,levels):
    # Deterministic midpoint subdivision with exact source-face lineage.
    # Shared edges are split once. Blender stores the editable detailed mesh.
    q=p.copy();f=t.copy();parent=np.arange(len(t))
    for _ in range(levels):
        edges=np.sort(f[:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1)
        unique,ids=np.unique(edges,axis=0,return_inverse=True)
        a,b,c=f.T;ab,bc,ca=(ids.reshape(-1,3)+len(q)).T
        q=np.vstack((q,q[unique].mean(1)))
        f=np.stack((np.column_stack((a,ab,ca)),np.column_stack((ab,b,bc)),
                    np.column_stack((ca,bc,c)),np.column_stack((ab,bc,ca))),axis=1).reshape(-1,3)
        parent=np.repeat(parent,4)
    return q,f,parent

def transfer(hp,ht,parent,q,bn,hn,a,levels):
    samples=a["samples"].astype(float);n=unit(a["normals"].astype(float))
    face=a["sourceFace"].astype(int);du=a["du"];dv=a["dv"]
    count=4**levels
    assert np.array_equal(parent,np.repeat(np.arange(len(parent)//count),count))
    detail=np.empty_like(samples);base=np.empty_like(samples)
    distance=np.zeros(len(samples));error=0.
    # Correspondence within the original triangle prevents opposite-side hits.
    for start in range(0,len(samples),8192):
        stop=min(start+8192,len(samples));x=samples[start:stop]
        tri=ht[face[start:stop,None]*count+np.arange(count)]
        v=hp[tri];e=v[:,:,1]-v[:,:,0];f=v[:,:,2]-v[:,:,0]
        d=x[:,None,:]-v[:,:,0]
        aa=(e*e).sum(2);ab=(e*f).sum(2);bb=(f*f).sum(2)
        da=(d*e).sum(2);db=(d*f).sum(2);det=aa*bb-ab*ab
        assert (det>1e-24).all(),"Degenerate subdivision triangle"
        u=(da*bb-db*ab)/det;w=(db*aa-da*ab)/det
        bary=np.stack((1-u-w,u,w),axis=2)
        k=bary.min(2).argmax(1);idx=np.arange(len(x))
        b=bary[idx,k];chosen=tri[idx,k]
        assert b.min()>-0.002,"Source correspondence outside triangle"
        b=np.maximum(b,0);b/=b.sum(1,keepdims=True)
        reconstructed=(hp[chosen]*b[:,:,None]).sum(1)
        error=max(error,float(np.linalg.norm(reconstructed-x,axis=1).max()))
        moved=(q[chosen]*b[:,:,None]).sum(1)
        distance[start:stop]=np.linalg.norm(moved-x,axis=1)
        base[start:stop]=(bn[chosen]*b[:,:,None]).sum(1)
        detail[start:stop]=(hn[chosen]*b[:,:,None]).sum(1)
    assert error<1e-5,"Source correspondence error"
    base=unit(base);detail=unit(detail)
    # Rotate differential detail from the subdivision frame into the authored
    # low-poly frame. Neutral source shading remains unchanged outside brushes.
    v=np.cross(base,n);c=np.sum(base*n,axis=1,keepdims=True)
    opposite=c[:,0]<-.99999
    rotated=detail+np.cross(v,detail)+np.cross(v,np.cross(v,detail))/np.maximum(1+c,1e-8)
    if opposite.any():
        b=base[opposite];axis=unit(np.cross(b,np.eye(3)[np.argmin(abs(b),axis=1)]))
        rotated[opposite]=2*axis*np.sum(axis*detail[opposite],axis=1,keepdims=True)-detail[opposite]
    tangent=unit(du-n*np.sum(du*n,axis=1,keepdims=True))
    cross=np.cross(n,tangent)
    bitangent=cross*np.where((cross*dv).sum(1,keepdims=True)<0,-1.,1.)
    rotated=unit(rotated)
    result=unit(np.column_stack([(rotated*tangent).sum(1),(rotated*bitangent).sum(1),(rotated*n).sum(1)]))
    reference=np.zeros_like(result);reference[:,2]=1
    assert np.isfinite(result).all() and (result[:,2]>0).all(),"Back-facing differential detail"
    return result,reference,distance,error

def detail(p,t,brushes):
    n=normals(p,t);height=np.zeros(len(p))
    for b in brushes:
        c=np.asarray(b["center"]);r=np.asarray(b["radius"]);a=np.asarray(b["axis"])
        d=p-c;u=np.clip(np.linalg.norm(d/r,axis=1),0,1)
        fall=(1-u*u)**3
        phase=(d@a)*2*np.pi/b["wavelength"]
        if b["type"]=="ridge": h=np.cos(phase)
        elif b["type"]=="groove": h=-np.exp(-8*np.sin(phase/2)**2)
        elif b["type"]=="nodules":
            side=np.cross(a,np.eye(3)[np.argmin(abs(a))]);side/=np.linalg.norm(side)
            h=(.5+.5*np.cos(phase))*(.5+.5*np.cos(d@side*2*np.pi/b["wavelength"]))
        elif b["type"]=="raise": h=np.ones(len(p))
        else: raise ValueError("Unknown brush")
        height+=b["depth"]*fall*h
    return p+n*height[:,None],height

def main():
    import json
    bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
    a,settings,out=sys.argv[sys.argv.index("--")+1:]
    a=np.load(a,allow_pickle=False);cfg=json.load(open(settings))
    p,t=a["p"],a["t"]
    hp,ht,parent=surface(p,t,cfg["levels"])
    assert len(ht)<=500000 and len(ht)==len(t)*4**cfg["levels"],"Subdivision budget/topology"
    q,h=detail(hp,ht,cfg["brushes"])
    bn=normals(hp,ht);hn=normals(q,ht)
    an=np.cross(hp[ht[:,1]]-hp[ht[:,0]],hp[ht[:,2]]-hp[ht[:,0]])
    dn=np.cross(q[ht[:,1]]-q[ht[:,0]],q[ht[:,2]]-q[ht[:,0]])
    area=np.linalg.norm(an,axis=1);good=area>1e-12
    ratio=np.linalg.norm(dn[good],axis=1)/area[good]
    dot=(unit(an[good])*unit(dn[good])).sum(1)
    assert good.all() and ratio.min()>.5 and ratio.max()<2 and dot.min()>.5,"High-poly brush folds or degeneracy"
    # Export an actual editable Blender master (not a generated image).
    mesh=bpy.data.meshes.new("High detail");mesh.from_pydata(q.tolist(),[],ht.tolist());mesh.update()
    obj=bpy.data.objects.new("Astra high detail",mesh);bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT");obj.select_set(True);bpy.context.view_layer.objects.active=obj
    bpy.ops.wm.save_as_mainfile(filepath=out+"/master.blend",compress=True)
    result,reference,distance,error=transfer(hp,ht,parent,q,bn,hn,a,cfg["levels"])
    miss=0
    angle=np.degrees(np.arccos(np.clip((result*reference).sum(1),-1,1)))
    np.savez(out+"/detail.npz",normal=result,baseline=reference,distance=distance,
             highVertices=len(q),highTriangles=len(ht),maxMove=float(abs(h).max()),miss=miss,
             minAreaRatio=ratio.min(),maxAreaRatio=ratio.max(),minNormalDot=dot.min(),
             meanDetailAngle=float(angle.mean()),maxDetailAngle=float(angle.max()),correspondenceError=error,version=bpy.app.version_string)
    print("S2 master",len(ht),"triangles, projected",len(result),"texels",flush=True)
if __name__=="__main__":main()
