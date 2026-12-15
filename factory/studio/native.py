"""Astra S1: recipe-driven mesh authoring, no catalog installation.

Create arbitrary independently rigged organic modules or sculpt an existing
native human/creature mesh while preserving its skin, UV and skeleton.
Optional Blender remesh is a candidate operation, never an implicit fallback.
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from compile_asset import HERE, File, Mesh, Reference, ensure, load, write, digest
from creatures.geometry import Volume, sweep, topology, unwrap

ROOT=HERE.parent
VERSION="S1.0"
def check(ok,msg):
    if not ok: raise ValueError(msg)
def vec(x,n=3):
    a=np.asarray(x,float);check(a.shape==(n,) and np.isfinite(a).all(),"Expected finite vector")
    return a
def name(x):
    check(isinstance(x,str) and re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,62}",x),"Invalid name")
    return x
def number(x,lo,hi):
    x=float(x);check(np.isfinite(x) and lo<=x<=hi,f"Value outside {lo}..{hi}")
    return x
def rig_from_list(bones):
    check(4<=len(bones)<=96,"Rig supports 4..96 bones")
    names=[];parents=[];heads=[]
    for b in bones:
        n=name(b["name"]);check(n not in names,"Duplicate bone")
        parent=b.get("parent")
        check((not names and parent is None) or (names and parent in names),"One root; parents precede children")
        parents.append(-1 if parent is None else names.index(parent))
        names.append(n);heads.append(vec(b["head"]))
    return SimpleNamespace(names=names,parents=parents,heads=np.asarray(heads))
def rig_from_mesh(m):
    check(len(m.doc.get("skins",[]))==1,"Exactly one native skin required")
    s=m.doc["skins"][0];ids=s["joints"];nodes=m.doc["nodes"]
    check(4<=len(ids)<=96,"Unsupported rig size")
    names=[nodes[i]["name"] for i in ids];parents=[-1]*len(ids)
    check(len(set(names))==len(names),"Duplicate joints")
    for j,i in enumerate(ids):
        check(not any(k in nodes[i] for k in ("rotation","scale","matrix")),"Native translation-only bind required")
        for c in nodes[i].get("children",[]):
            if c in ids: parents[ids.index(c)]=j
    check(parents[0]==-1 and all(0<=p<i for i,p in enumerate(parents[1:],1)),"Native ordered joint tree required")
    ibm=m.get(s["inverseBindMatrices"]).reshape(-1,4,4).astype(float)
    expected=np.tile(np.eye(4),(len(ids),1,1));expected[:,3,:3]=ibm[:,3,:3]
    check(np.allclose(ibm,expected,atol=1e-6),"Non-native inverse binds")
    return SimpleNamespace(names=names,parents=parents,heads=-ibm[:,3,:3],
                           locals=[nodes[i].get("translation",[0,0,0]) for i in ids])
def weights(a,rig):
    w=np.zeros((len(a["POSITION"]),len(rig.names)))
    ids=a["JOINTS_0"];raw=a["WEIGHTS_0"].astype(float)
    check(ids.min()>=0 and ids.max()<len(rig.names) and raw.min()>=0 and np.allclose(raw.sum(1),1,atol=1e-5),"Invalid skin")
    np.add.at(w,(np.arange(len(w))[:,None],ids),raw)
    return w
def material(color,rough):
    return {"name":"studio_material","pbrMetallicRoughness":{"baseColorFactor":[*vec(color).tolist(),1.0],"roughnessFactor":number(rough,0,1),"metallicFactor":0}}
def build(job):
    check(job["family"]=="creature","Free anatomy uses creature family; human uses installed native base")
    rig=rig_from_list(job["bones"]);v=Volume()
    forms=job["forms"];check(1<=len(forms)<=256,"1..256 forms")
    for f in forms:
        check(f["bone"] in rig.names,"Unknown form bone")
        r=vec(f["radius"],2);check(np.min(r)>=.003 and np.max(r)<=1.0,"Invalid radius")
        v.muscle(f["bone"],vec(f["a"]),vec(f["b"]),r,number(f.get("blend",.018),.001,.1),vec(f.get("axis",[1,0,0])))
    for c in job.get("cuts",[]):
        r=vec(c["radius"]);check(np.min(r)>=.003 and np.max(r)<=1.0,"Invalid cut")
        v.carve(vec(c["center"]),r,number(c.get("blend",.004),.001,.05))
    p,t,w=v.sculpt(rig,target=int(number(job.get("triangles",12000),500,40000)),step=number(job.get("voxel",.009),.003,.04))
    return rig,p,t,w,None,None,material(job.get("color",[.35,.27,.22]),job.get("roughness",.8)),{"volume":v.stats}
def source_path(job):
    if job["family"]=="human":
        check(job["source"] in ("male","female"),"Human sources are installed human bases")
        return Reference(job["source"]).path
    check(job["family"]=="creature","Unknown family")
    path=Path(job["source"]).resolve()
    check(path.is_file() and path.suffix==".glb" and path.stat().st_size<=128*1024**2,"Native source GLB required")
    return path
def edit(job):
    m=Mesh(source_path(job));rig=rig_from_mesh(m)
    if job["family"]=="creature":
        check(rig.names!=Reference("male").names and rig.names!=Reference("female").names,"Human rig cannot be creature source")
    node,a,t,mat=m.part(name(job["part"]));p=a["POSITION"].astype(float);w=weights(a,rig)
    uv=a.get("TEXCOORD_0");uv=None if uv is None else uv.astype(float)*[1,-1]+[0,1]
    return rig,p,t.astype(int),w,uv,node.get("extras"),mat,{"source":digest(source_path(job)),"colors":a.get("COLOR_0")}
def sculpt(p,operations,rig=None):
    q=p.copy()
    check(len(operations)<=128,"Too many sculpt strokes")
    for s in operations:
        c=vec(s["center"])
        if "anchor" in s:
            check(rig is not None and s["anchor"] in rig.names,"Unknown sculpt anchor")
            c=c+rig.heads[rig.names.index(s["anchor"])]
        r=vec(s["radius"]);check(np.min(r)>=.002 and np.max(r)<=2.0,"Bad sculpt radius")
        d=q-c;u=np.clip(np.linalg.norm(d/r,axis=1),0,1)
        f=(1-u*u)**3
        op=s["op"]
        if op=="push": q+=f[:,None]*vec(s["delta"])
        elif op=="scale":
            scale=vec(s["scale"]);check(np.min(scale)>=.5 and np.max(scale)<=1.5,"Scale out of range")
            q+=f[:,None]*d*(scale-1)
        elif op=="crease":
            axis=vec(s["axis"]);check(abs(np.linalg.norm(axis)-1)<1e-5,"Crease axis unit length")
            q+=f[:,None]*axis*number(s["depth"],-.03,.03)
        else: raise ValueError("Unknown sculpt operation "+str(op))
    check(np.isfinite(q).all(),"Non-finite sculpt")
    return q
def shape_check(p,q,t):
    n=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]])
    m=np.cross(q[t[:,1]]-q[t[:,0]],q[t[:,2]]-q[t[:,0]])
    a=np.linalg.norm(n,axis=1);b=np.linalg.norm(m,axis=1);keep=a>1e-12
    check(keep.any(),"No valid source triangles")
    ratio=b[keep]/a[keep];dot=(n[keep]*m[keep]).sum(1)/np.maximum(a[keep]*b[keep],1e-30)
    stats=dict(minAreaRatio=float(ratio.min()),maxAreaRatio=float(ratio.max()),minNormalDot=float(dot.min()),
               maxMoveMm=float(np.linalg.norm(q-p,axis=1).max()*1000),sourceDegenerate=int((~keep).sum()),
               newDegenerate=int(((b<=1e-12)&keep).sum()))
    check(stats["minAreaRatio"]>.5 and stats["maxAreaRatio"]<2 and stats["minNormalDot"]>.5 and not stats["newDegenerate"],
          "Sculpt rejected: "+json.dumps(stats))
    return stats
def describe(job):
    path=source_path(job);m=Mesh(path);rig=rig_from_mesh(m)
    if job["family"]=="creature":
        check(rig.names not in (Reference("male").names,Reference("female").names),"Human rig cannot be creature source")
    parts=[]
    for node in m.doc["nodes"]:
        if "mesh" not in node:continue
        n,a,t,mat=m.part(node["name"]);p=a["POSITION"]
        parts.append({"name":node["name"],"triangles":len(t),"bounds":np.round([p.min(0),p.max(0)],4).tolist(),
                      "material":mat["name"],"uv":"TEXCOORD_0" in a,"skinned":"JOINTS_0" in a})
    return {"sourceSha256":digest(path),"units":"m","axes":"Y up, Z forward","parts":parts,
            "bones":[{"name":n,"parent":None if k<0 else rig.names[k],"head":rig.heads[i].round(5).tolist()}
                     for i,(n,k) in enumerate(zip(rig.names,rig.parents))]}
def apply_native_sculpt(p,t,rig,strokes):
    q=sculpt(p,strokes,rig);return q,shape_check(p,q,t)
def fingerprint(job,blender):
    import scipy,vtk
    deps=[Path(__file__),HERE/"studio_blender.py",HERE/"creatures/geometry.py",ROOT/"astra/tools/glb.py",ROOT/"astra/tools/patterns.py",HERE/"compile_asset.py"]
    data={"version":VERSION,"job":job,"code":{str(x.relative_to(ROOT)):digest(x) for x in deps},
          "numpy":np.__version__,"scipy":scipy.__version__,"vtk":vtk.vtkVersion.GetVTKVersion(),"python":sys.version}
    if job["operation"]=="edit":data["sourceSha256"]=digest(source_path(job))
    if job.get("remesh"):data["blender"]=subprocess.check_output([blender,"--version"],text=True).splitlines()[0]
    return hashlib.sha256(json.dumps(data,sort_keys=True,allow_nan=False).encode()).hexdigest()
def process(job,out,blender):
    operation=job["operation"];check(operation in ("create","edit"),"Unknown operation")
    rig,p,t,w,uv,extras,mat,meta=(build(job) if operation=="create" else edit(job))
    colors=meta.pop("colors",None);q=sculpt(p,job.get("sculpt",[]),rig)
    report={"operation":operation,"family":job["family"],"source":meta,"sculpt":shape_check(p,q,t)}
    p=q
    if job.get("remesh"):
        check(operation=="create","Remesh changes topology/UV: only new creature modules allowed in S1")
        cfg=job["remesh"]
        step=number(cfg["voxel"],.003,.025);target=int(number(cfg["triangles"],500,40000))
        np.savez(out/"blender_input.npz",p=p,t=t,w=w)
        subprocess.run([blender,"-b","-t","2","--python-use-system-env","--python-exit-code","1","--python",str(HERE/"studio_blender.py"),"--",str(out/"blender_input.npz"),str(out/"blender_output.npz"),str(step),str(target)],check=True)
        a=np.load(out/"blender_output.npz",allow_pickle=False);p,t,w=a["p"],a["t"],a["w"]
        report["blender"]={"maxTransferMm":float(a["maxDistance"]*1000),"volumeRatio":float(a["volumeRatio"]),"version":str(a["version"])}
        check(report["blender"]["maxTransferMm"]<=step*3000 and .85<=report["blender"]["volumeRatio"]<=1.15,"Remesh rejected by transfer/volume limits")
    if operation=="create":
        stats=topology(p,t);check(stats=={"boundary":0,"nonManifold":0,"components":1},"Created module must be a closed component")
        report["topology"]=stats
        src,faces,uv=unwrap(p,t)
    else:
        # Weld exact source positions for consistent seam normals; retain UV corners.
        original_p,original_w,original_colors=p,w,colors
        p,first,src=np.unique(p,axis=0,return_index=True,return_inverse=True)
        src=src.reshape(-1);w=w[first]
        check(np.allclose(w[src],original_w,atol=1e-7),"Coincident vertices disagree in skinning")
        if colors is not None:
            colors=colors[first];check(np.allclose(colors[src],original_colors,atol=1e-7),"Coincident vertices disagree in color")
        faces=t
    m=File(rig);part=name(job.get("name",job.get("part","Organic")))
    m.mesh(part,mat["name"],p,faces,source=src,uv=uv,weights=w,colors=colors)
    m.doc["materials"][-1]=mat
    if extras is not None:m.doc["nodes"][-1]["extras"]=extras
    m.save((out/"module.glb").resolve())
    actual=Mesh(out/"module.glb");_,a,tri,_=actual.part(part)
    actual_rig=rig_from_mesh(actual)
    check(actual_rig.names==rig.names and actual_rig.parents==rig.parents and np.allclose(actual_rig.heads,rig.heads,atol=1e-7),"Export bind changed")
    check(np.allclose(a["WEIGHTS_0"].sum(1),1,atol=1e-6),"Export weights not normalized")
    if operation=="edit":
        # File.mesh may reorder unused vertices; original UV/skin and triangles are compared by source corner.
        np.testing.assert_allclose(a["POSITION"][tri],original_p[t],atol=1e-7)
        if uv is not None:np.testing.assert_allclose(a["TEXCOORD_0"][tri],(uv*[1,-1]+[0,1])[t],atol=1e-7)
        np.testing.assert_allclose(weights(a,rig)[tri],original_w[t],atol=1e-6)
    report.update(bones=len(rig.names),triangles=len(tri),vertices=len(a["POSITION"]),moduleSha256=digest(out/"module.glb"),
                  status="staged_not_game_ready",limitations=["No animation or garment/contact/artistic approval","Module only, not a game catalog package"])
    write(out/"report.json",report)
    write(out/"recipe.json",job)
    return report
def run(job,root,blender="blender"):
    key=fingerprint(job,blender);root=Path(root).resolve();root.mkdir(parents=True,exist_ok=True)
    dest=root/key
    if dest.exists():
        r=load(dest/"report.json");check(r["moduleSha256"]==digest(dest/"module.glb"),"Cache corruption")
        check(load(dest/"recipe.json")==job,"Cache recipe mismatch")
        return dest,True,r
    temp=Path(tempfile.mkdtemp(prefix=".studio-",dir=root))
    try:
        r=process(job,temp,blender);temp.rename(dest)
        return dest,False,r
    except BaseException:
        shutil.rmtree(temp,ignore_errors=True);raise
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("recipe",type=Path);ap.add_argument("--out",type=Path);ap.add_argument("--blender",default="blender")
    a=ap.parse_args();job=load(a.recipe)
    if job["operation"]=="inspect":
        print(json.dumps(describe(job),ensure_ascii=False,allow_nan=False));sys.exit(0)
    check(a.out is not None,"--out is required for production jobs")
    dest,hit,r=run(job,a.out,a.blender)
    print(json.dumps({"directory":str(dest),"cacheHit":hit,"report":r},ensure_ascii=False,allow_nan=False))

if __name__=="__main__":
    main()
