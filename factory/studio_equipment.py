"""S4.1 recipe-driven, pose-tested equipment shell authoring and native fitting.

Reuse existing Astra surface clipping, VTK contacts, skinning, and GLB writer.
No dependency on a human template for creature work. Offline staging only.
"""
import argparse,json,subprocess,tempfile
from pathlib import Path
import numpy as np
from studio import HERE,Mesh,File,Reference,source_path,rig_from_mesh,weights,check,vec,number,name,digest,load,write
from compile_asset import ASTRA,CATALOG
from creatures.surface_garments import clip_patch,shell
from creatures.geometry import unwrap,topology
from creatures.pose_garments import top_four,blended,skin,limited,neighbours
from studio_corrective import area,normals
from surface import Surface,poly,contacts

def read_part(m,rig,n):
    node,a,t,mat=m.part(n)
    check(not m.doc["meshes"][node["mesh"]]["primitives"][0].get("targets"),
          "Morph-aware fitting not yet supported; use original native mesh")
    p=a["POSITION"].astype(float);w=weights(a,rig)
    pp,first,back=np.unique(p,axis=0,return_index=True,return_inverse=True)
    back=back.reshape(-1)
    check(np.allclose(w[first][back],w,atol=1e-6),"Skin seam disagreement")
    return pp,back[t],w[first],(node,a,t,mat,first,back)

def motion_path(job):
    if job["family"]=="human":
        return ASTRA/CATALOG["heroes"][job["source"]]["motion"]
    return Path(job["motion"]).resolve()

def frames_for(job,source,rig,body,out):
    clips=job["clips"];check(isinstance(clips,list) and 1<=len(clips)<=32 and len(set(clips))==len(clips),"Invalid clip selection")
    samples=int(number(job.get("samples",9),5,33));check(samples%2==1,"Odd sample count required")
    motion=motion_path(job)
    check(motion.is_file() and motion.stat().st_size<=128*1024**2,"Native motion required")
    mm=Mesh(motion)
    nodes=mm.doc["nodes"]
    # This route accepts the existing translation-only native rig and local
    # rotations, not arbitrary scaled or retargeted animation tracks.
    for clip in mm.doc["animations"]:
        if clip["name"] not in clips:continue
        for ch in clip["channels"]:
            target=ch["target"];n=nodes[target["node"]]["name"]
            check(n in rig.names and target["path"] in ("rotation","translation"),"Unsupported motion channel")
    config={"model":str(source),"motion":str(motion),"body":body,"joints":rig.names,"clips":clips,"samples":samples}
    cfg=out/"sampling.json";write(cfg,config)
    result=json.loads(subprocess.check_output(["node","tools/sample-equipment.mjs",str(cfg)],cwd=ASTRA))
    check(len(result)>=1+len(clips),"Missing sample frames")
    return result,digest(motion)

def prepare(frames,body,layers):
    p,t,w,_=body
    result=[]
    for f in frames:
        matrices=np.asarray(f["matrices"]).reshape(-1,4,4).transpose(0,2,1)[:,:3]
        rot,off=matrices[:,:,:3],matrices[:,:,3]
        def pose(part):
            pp,tt,ww,_=part
            return skin(pp,*blended(ww,rot,off)),tt
        bp,bt=pose(body)
        surfaces={n:poly(*pose(item)) for n,item in layers.items()}
        result.append((f["clip"],f["phase"],f["training"],rot,off,Surface(bp,bt),surfaces))
    return result

def inspect(p,t,w,frames):
    rest=area(p,t);check((rest>1e-10).all(),"Degenerate equipment face")
    rows=[]
    for clip,phase,training,rot,off,body,layers in frames:
        q=skin(p,*blended(w,rot,off));mesh=poly(q,t)
        hit=np.unique(contacts(mesh,body.poly)[:,0])
        _,_,gap,_,_=body.nearest(q)
        below=np.flatnonzero(gap<-.0005)
        ratio=area(q,t)/rest
        rows.append(dict(clip=clip,phase=phase,training=training,bodyFaces=hit.tolist(),
                         insideVertices=below.tolist(),minGapMm=float(gap.min()*1000),
                         layers={n:np.unique(contacts(mesh,b)[:,0]).tolist() for n,b in layers.items()},
                         collapsed=np.flatnonzero(ratio<.2).tolist(),minAreaRatio=float(ratio.min())))
    return rows

def metrics(rows):
    return {"poses":len(rows),"bodyCrossingSum":sum(len(r["bodyFaces"]) for r in rows),
            "insideVertexSum":sum(len(r["insideVertices"]) for r in rows),
            "layerCrossingSum":sum(sum(map(len,r["layers"].values())) for r in rows),
            "collapsedSum":sum(len(r["collapsed"]) for r in rows),
            "worstGapMm":min(r["minGapMm"] for r in rows),
            "minAreaRatio":min(r["minAreaRatio"] for r in rows)}

def shell_candidates(job,rig,body,frames):
    p,t,w,_=body;region=job["region"];c=vec(region["center"])
    if "anchor" in region:
        check(region["anchor"] in rig.names,"Unknown anchor");c=c+rig.heads[rig.names.index(region["anchor"])]
    r=vec(region["radius"]);check(r.min()>=.01 and r.max()<=1,"Invalid shell extent")
    field=1-np.linalg.norm((p-c)/r,axis=1)
    for cut in region.get("cuts",[]):
        cc=vec(cut["center"])+c;rr=vec(cut["radius"]);check(rr.min()>=.005 and rr.max()<=1,"Invalid cut")
        field=np.minimum(field,np.linalg.norm((p-cc)/rr,axis=1)-1)
    pp,tt,ww,nn=clip_patch(p,t,w,field)
    thick=number(job.get("thicknessMm",2),.5,12)/1000
    start=number(job.get("clearanceMm",8),1,60)/1000
    extra=number(job.get("maxExtraMm",12),0,30)/1000
    candidates=[];best=None
    # Increase gap only inside the explicitly allowed envelope.
    # Training phases select a candidate. Holdout phases must independently pass.
    for offset in np.unique(start+np.linspace(0,extra,5)):
        q,tri,sw=shell(pp,tt,ww,nn,offset,thick)
        sw=top_four(sw)
        topo=topology(q,tri)
        if topo!={"boundary":0,"nonManifold":0,"components":1}:
            candidates.append({"offsetMm":offset*1000,"gate":False,"topology":topo});continue
        rows=inspect(q,tri,sw,frames)
        def passed(sub):
            m=metrics(sub)
            return not any(m[k] for k in ("bodyCrossingSum","insideVertexSum","layerCrossingSum","collapsedSum"))
        train=[x for x in rows if x["training"]];hold=[x for x in rows if not x["training"]]
        gate=passed(train) and (not hold or passed(hold))
        rec={"offsetMm":float(offset*1000),"gate":gate,"topology":topo,"metrics":metrics(rows),
             "training":metrics(train),"holdout":metrics(hold) if hold else None,"frames":rows}
        candidates.append(rec)
        if gate and best is None:best=(q,tri,sw,rec)
        # Keep the first smallest clearance that passes every sample.
        if gate:break
    return best,candidates

def fitting_candidates(job,garment,frames):
    p,t,w,_=garment;cap=number(job.get("maxMoveMm",12),1,30)/1000
    base=inspect(p,t,w,frames);base_m=metrics(base)
    # Choose the worst training poses only; held-out phases are never used
    # to compute the displacement field.
    order=sorted([i for i,r in enumerate(base) if r["training"]],
                 key=lambda i:len(base[i]["bodyFaces"])+len(base[i]["insideVertices"]),reverse=True)[:6]
    acc=np.zeros_like(p);count=np.zeros(len(p))
    for i in order:
        _,_,_,rot,off,body,_=frames[i];M,b=blended(w,rot,off);q=skin(p,M,b)
        _,normal,gap,_,_=body.nearest(q)
        hit=np.unique(t[base[i]["bodyFaces"]]) if base[i]["bodyFaces"] else np.array([],int)
        need=np.maximum(.001-gap,0);need[hit]=np.maximum(need[hit],.002)
        active=(need>1e-5)&(abs(gap)<.04)
        if active.any():
            d=np.einsum("nij,nj->ni",np.linalg.pinv(M[active]),normal[active]*np.minimum(need[active],.018)[:,None])
            acc[active]+=limited(d,cap);count[active]+=1
    delta=acc/np.maximum(count[:,None],1)
    edges,degree=neighbours(t,len(p));candidates=[];best=None;score=float("inf")
    orig=area(p,t);orig_n=normals(p,t)
    for smooth in (4,12,24):
        d=delta.copy()
        for _ in range(smooth):
            avg=np.zeros_like(d);np.add.at(avg,edges[:,0],d[edges[:,1]])
            d=.5*d+.5*avg/degree
        for strength in (.5,1.):
            q=p+limited(d*strength,cap)
            ratio=area(q,t)/orig;dot=np.sum(orig_n*normals(q,t),axis=1)
            shape={"minAreaRatio":float(ratio.min()),"maxAreaRatio":float(ratio.max()),"minNormalDot":float(dot.min()),
                   "maxMoveMm":float(np.linalg.norm(q-p,axis=1).max()*1000)}
            if ratio.min()<.5 or ratio.max()>2 or dot.min()<.5:
                candidates.append({"smooth":smooth,"strength":strength,"gate":False,"shape":shape});continue
            rows=inspect(q,t,w,frames);m=metrics(rows)
            # Do not hide defects by exchanging one bad pose for another.
            def nonreg(a,b):
                return (len(b["bodyFaces"])<=len(a["bodyFaces"]) and len(b["insideVertices"])<=len(a["insideVertices"])
                        and not(set(b["collapsed"])-set(a["collapsed"]))
                        and all(len(b["layers"][k])<=len(v) for k,v in a["layers"].items()))
            gate=all(nonreg(a,b) for a,b in zip(base,rows)) and m["bodyCrossingSum"]+m["insideVertexSum"]<base_m["bodyCrossingSum"]+base_m["insideVertexSum"]
            rec={"smooth":smooth,"strength":strength,"gate":gate,"shape":shape,"metrics":m,"frames":rows}
            candidates.append(rec)
            val=m["bodyCrossingSum"]+m["insideVertexSum"]
            if gate and val<score:score=val;best=(q,t,w,rec)
    return best,candidates,base

def export(job,rig,best,garment,out):
    p,t,w,_=best;f=File(rig);part=name(job["name"])
    if garment is None:
        src,faces,uv=unwrap(p,t)
        f.mesh(part,"studio_equipment",p,faces,source=src,uv=uv,weights=w)
        mat=f.doc["materials"][-1]
        mat["pbrMetallicRoughness"]["baseColorFactor"]=[.21,.23,.22,1.]
    else:
        _,_,_,(node,a,faces,mat,first,back)=garment
        uv=a.get("TEXCOORD_0");uv=None if uv is None else uv*[1,-1]+[0,1]
        colors=a.get("COLOR_0");colors=None if colors is None else colors[first]
        src=back
        f.mesh(part,mat["name"],p,faces,source=src,uv=uv,weights=w,colors=colors)
        f.doc["materials"][-1]=mat
        if node.get("extras"):f.doc["nodes"][-1]["extras"]=node["extras"]
    path=out/"equipment.glb";f.save(path.resolve())
    actual=Mesh(path);ar=rig_from_mesh(actual);_,a,tt,_=actual.part(part)
    check(ar.names==rig.names and ar.parents==rig.parents and np.allclose(ar.heads,rig.heads,atol=1e-7),"Export bind")
    np.testing.assert_allclose(a["POSITION"][tt],p[src[faces]],atol=1e-7)
    np.testing.assert_allclose(weights(a,ar)[tt],w[src[faces]],atol=1e-6)
    if uv is not None:np.testing.assert_allclose(a["TEXCOORD_0"][tt],(uv*[1,-1]+[0,1])[faces],atol=1e-7)
    return path

def run(job,out,frame_provider=frames_for):
    out=Path(out).resolve();out.mkdir(parents=True,exist_ok=True)
    check(not (out/"report.json").exists() and not (out/"equipment.glb").exists(),"Use a new output directory")
    source=source_path(job);m=Mesh(source);rig=rig_from_mesh(m)
    if job["family"]=="creature":
        check(rig.names not in (Reference("male").names,Reference("female").names),"Human rig not creature source")
    body_name=job.get("body","Body" if job["family"]=="human" else "Organic")
    body=read_part(m,rig,body_name)
    mode=job["operation"];check(mode in ("shell","fit","inspect"),"Unknown equipment operation")
    layers={n:read_part(m,rig,n) for n in job.get("against",[])}
    check(body_name not in layers,"Duplicate body")
    garment=None if mode=="shell" else read_part(m,rig,job["part"])
    if garment is not None:check(job["part"] not in layers and job["part"]!=body_name,"Self contact not supported")
    raw,motion_sha=frame_provider(job,source,rig,body_name,out)
    frames=prepare(raw,body,layers)
    if mode=="shell":
        best,candidates=shell_candidates(job,rig,body,frames);base=None
    elif mode=="fit":
        best,candidates,base=fitting_candidates(job,garment,frames)
    else:
        best=None;candidates=[];base=inspect(*garment[:3],frames)
    report={"family":job["family"],"operation":mode,"body":body_name,"sourceSha256":digest(source),"motionSha256":motion_sha,
            "bones":len(rig.names),"clips":job["clips"],"samples":len(frames),"baseline":base,
            "baselineMetrics":metrics(base) if base is not None else None,"candidates":candidates,
            "status":"staged_not_game_ready" if best is not None else "inspection_only" if mode=="inspect" else "rejected",
            "limits":["Sampled poses only, not continuous collision detection","No garment self-collision, physical cloth or artistic approval",
                      "Signed closest surface gap is an oriented-distance proxy; exact triangle intersections are separate",
                      "Fit acceptance is relative improvement, not zero contact certification","S3 body morphs unsupported"]}
    if best is not None:
        path=export(job,rig,best,garment,out)
        report.update(selected=best[3],triangles=len(best[1]),fileSha256=digest(path))
        # Independent check on serialized float32 geometry, not only arrays.
        serialized=read_part(Mesh(path),rig,job["name"])
        post=inspect(*serialized[:3],frames)
        pre=best[3]["metrics"]
        post_m=metrics(post)
        for k in ("bodyCrossingSum","insideVertexSum","layerCrossingSum","collapsedSum"):
            check(post_m[k]<=pre[k],"Serialization regressed "+k)
        report["exportMetrics"]=post_m
    write(out/"recipe.json",job);write(out/"report.json",report)
    return report

if __name__=="__main__":
    a=argparse.ArgumentParser(description=__doc__);a.add_argument("recipe",type=Path);a.add_argument("--out",type=Path,required=True)
    p=a.parse_args();r=run(load(p.recipe),p.out);print(json.dumps({k:v for k,v in r.items() if k not in ("candidates","baseline","selected")},ensure_ascii=False))
