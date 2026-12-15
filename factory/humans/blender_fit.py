"""H1 human-only offline Blender BVH fit; no runtime writes.

Use the actual Astra mixer matrices for both installed MPFB55 humans.
Separate hidden contacts from intersections with rendered skin in the
default clothing. Try a bounded displacement of the shirt only.
"""
import bpy
import sys,json,subprocess
from pathlib import Path
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"astra/tools"))
from patterns import Reference,Mesh
from glb import File
from avatar import normalize

def part(ref,name):
    _,a,t,mat=ref.part(name)
    return dict(p=a["POSITION"].astype(float),t=t.astype(int),
                ids=a["JOINTS_0"],w=a["WEIGHTS_0"].astype(float),
                uv=a.get("TEXCOORD_0"),mat=mat)

def posed(piece,rig,p=None):
    if p is None:p=piece["p"]
    m=np.einsum("ni,nijk->njk",piece["w"],rig[piece["ids"]])
    return np.einsum("nij,nj->ni",m[:,:,:3],p)+m[:,:,3],m[:,:,:3]

def tree(p,t):
    return BVHTree.FromPolygons(p.tolist(),t.tolist(),all_triangles=True,epsilon=0.)

def overlaps(a,b):
    return np.array(a.overlap(b),dtype=int).reshape(-1,2)

def visible(ref):
    hide={"Shirt","Pants","Belt","Boots"}
    take=np.ones(len(ref.faces),bool)
    for name,covers,start,count in ref.ranges:
        if hide.intersection(covers):take[start//3:(start+count)//3]=False
    return take

def score(ref,pieces,frames,displacement=None,collect=False):
    shirt=pieces["Shirt"]; body=pieces["Body"]; mask=visible(ref)
    p=shirt["p"] if displacement is None else shirt["p"]+displacement
    acc=np.zeros_like(p); n=np.zeros(len(p))
    records=[]
    for clip,samples in frames.items():
        for frame in samples:
            rig=np.array(frame["matrices"]).reshape(-1,4,4).transpose(0,2,1)[:,:3]
            bp,_=posed(body,rig); sp,M=posed(shirt,rig,p)
            bvh=tree(bp,body["t"]); svh=tree(sp,shirt["t"])
            pairs=overlaps(svh,bvh)
            seen=pairs[mask[pairs[:,1]]] if len(pairs) else pairs
            layer={}
            for name in ("Pants","Belt","Boots"):
                piece=pieces[name]; q,_=posed(piece,rig)
                h=overlaps(svh,tree(q,piece["t"]))
                layer[name]=len(np.unique(h[:,0]))
            records.append(dict(clip=clip,phase=frame["phase"],hiddenOrVisible=len(np.unique(pairs[:,0])),
                                exposed=len(np.unique(seen[:,0])),layers=layer))
            if collect and len(seen):
                for i in np.unique(shirt["t"][seen[:,0]]):
                    loc,normal,idx,d=bvh.find_nearest(Vector(sp[i]))
                    if loc is None or d>.03:continue
                    normal=np.array(normal);gap=(sp[i]-np.array(loc))@normal
                    if gap>.004:continue
                    push=np.clip(.003-gap,.0005,.012)*normal
                    v=np.linalg.lstsq(M[i],push,rcond=None)[0]
                    if np.isfinite(v).all():acc[i]+=v;n[i]+=1
    return records,acc,n

def correction(shirt,acc,n,passes=2):
    p,t=shirt["p"],shirt["t"]
    # Weld only in the solver; preserve exact UV and source triangle order.
    _,back=np.unique(p,axis=0,return_inverse=True)
    back=back.reshape(-1);size=int(back.max()+1)
    delta=np.zeros((size,3));count=np.zeros(size)
    np.add.at(delta,back,acc);np.add.at(count,back,n)
    delta/=np.maximum(count[:,None],1)
    e=np.unique(np.sort(back[t][:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1),axis=0)
    e=np.vstack((e,e[:,::-1]));degree=np.maximum(np.bincount(e[:,0],minlength=size),1)
    for _ in range(passes):
        s=np.zeros_like(delta);np.add.at(s,e[:,0],delta[e[:,1]])
        delta=.65*delta+.35*s/degree[:,None]
    length=np.linalg.norm(delta,axis=1)
    delta*=np.minimum(1,.012/np.maximum(length,1e-12))[:,None]
    return delta[back]

def measures(records):
    return dict(poses=len(records),exposedFrames=sum(r["exposed"]>0 for r in records),
                exposedSum=sum(r["exposed"] for r in records),exposedMax=max(r["exposed"] for r in records),
                layerSums={k:sum(r["layers"][k] for r in records) for k in ("Pants","Belt","Boots")})

def geometry(shirt,p):
    t=shirt["t"]; a,b,c=shirt["p"][t].transpose(1,0,2);x,y,z=p[t].transpose(1,0,2)
    n=np.cross(b-a,c-a);m=np.cross(y-x,z-x);v=np.linalg.norm(n,axis=1);w=np.linalg.norm(m,axis=1)
    good=v>1e-12
    return dict(minAreaRatio=float(np.min(w[good]/v[good])),
                minNormalDot=float(np.min(np.sum(n[good]*m[good],axis=1)/(v[good]*np.maximum(w[good],1e-20)))),
                maxMoveMm=float(np.linalg.norm(p-shirt["p"],axis=1).max()*1000))

def export(ref,shirt,p,path):
    w=np.zeros((len(p),len(ref.names)))
    np.add.at(w,(np.arange(len(p))[:,None],shirt["ids"]),shirt["w"])
    m=File(ref)
    m.mesh("Shirt",shirt["mat"]["name"],p,shirt["t"],uv=shirt["uv"]*[1,-1]+[0,1],weights=w)
    m.doc["materials"][-1]=shirt["mat"];m.save(path.resolve())
    _,a,t,_=Mesh(path).part("Shirt")
    np.testing.assert_array_equal(t,shirt["t"])
    np.testing.assert_allclose(a["TEXCOORD_0"],shirt["uv"],atol=1e-7)
    np.testing.assert_allclose(a["POSITION"],p,atol=1e-7)

def main():
    out=Path(sys.argv[sys.argv.index("--")+1]).resolve();out.mkdir(parents=True,exist_ok=True)
    report=[]
    for sex in ("male","female"):
        ref=Reference(sex);pieces={n:part(ref,n) for n in ("Body","Shirt","Pants","Belt","Boots")}
        frames=json.loads(subprocess.check_output(["node","tools/sample-rigs.mjs",sex],cwd=ROOT/"astra"))
        base,acc,n=score(ref,pieces,frames,collect=True)
        result={"sex":sex,"sourceSha256":ref.signature,"blender":bpy.app.version_string,"baseline":measures(base),"candidates":[]}
        for passes,factor in ((2,.5),(2,1.),(8,.75),(8,1.5),(16,1.),(16,2.),(32,2.),(32,3.)):
            d=correction(pieces["Shirt"],acc,n,passes)
            # Bound actual displacement after scaling as well.
            factor=min(factor,.012/max(np.linalg.norm(d,axis=1).max(),1e-12))
            p=pieces["Shirt"]["p"]+factor*d
            rows,_,_=score(ref,pieces,frames,factor*d)
            g=geometry(pieces["Shirt"],p)
            m=measures(rows)
            # Strict per-pose guard for exposed skin and other clothing layers.
            regression=sum(b["exposed"]>a["exposed"] or any(b["layers"][k]>a["layers"][k] for k in a["layers"])
                           for a,b in zip(base,rows))
            accepted=(m["exposedSum"]<result["baseline"]["exposedSum"] and regression==0
                      and g["minAreaRatio"]>.5 and g["minNormalDot"]>.5)
            rec=dict(passes=passes,factor=factor,**m,**g,regressionFrames=regression,gate=accepted)
            result["candidates"].append(rec)
            name=f"{sex}_shirt_s{passes}_{factor:.3f}"
            export(ref,pieces["Shirt"],p,out/(name+".glb"))
            (out/(name+"_samples.json")).write_text(json.dumps(rows,indent=2))
        (out/(sex+"_baseline.json")).write_text(json.dumps(base,indent=2))
        report.append(result)
        print("H1_HUMAN",json.dumps(result),flush=True)
    (out/"report.json").write_text(json.dumps(report,indent=2)+"\n")
    print("H1 complete, no runtime changes",flush=True)
if __name__=="__main__":main()
