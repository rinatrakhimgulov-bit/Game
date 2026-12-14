"""Recipe-driven detail master + normal bake on a native Astra skinned mesh.

S2 uses the existing UV atlas tools, Blender BMesh/BVH and the native GLB
contract. The master is an offline source, not a game mesh.
"""
import argparse,hashlib,json,shutil,subprocess,tempfile,time
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from studio import check,vec,number,rig_from_mesh,source_path,weights,Mesh,File,HERE,digest,load,write
from creatures.unique_atlas import checked_layout
from creatures.normal_atlas import source_normals,unit

def raster(p,t,uv,n,size,source_faces):
    # Rasterize once, then pass batches of exact barycentric points to Blender.
    pos=np.zeros((size,size,3),np.float32);norm=pos.copy();du=pos.copy();dv=pos.copy()
    valid=np.zeros((size,size),bool);face_map=np.zeros((size,size),np.int32)
    for index,tri in enumerate(t):
        q=uv[tri]*size-.5;a,b=q[1]-q[0],q[2]-q[0]
        det=a[0]*b[1]-a[1]*b[0]
        check(abs(det)>1e-10,"Degenerate UV in bake")
        lo=np.maximum(0,np.ceil(q.min(0)).astype(int));hi=np.minimum(size-1,np.floor(q.max(0)).astype(int))
        if np.any(hi<lo):continue
        x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1))
        dx,dy=x-q[0,0],y-q[0,1];s=(dx*b[1]-dy*b[0])/det;v=(a[0]*dy-a[1]*dx)/det
        inside=(s>=-1e-7)&(v>=-1e-7)&(s+v<=1+1e-7)
        yy,xx=y[inside],x[inside];s,v=s[inside,None],v[inside,None]
        e,f=p[tri[1]]-p[tri[0]],p[tri[2]]-p[tri[0]]
        pos[yy,xx]=p[tri[0]]+s*e+v*f
        norm[yy,xx]=unit(n[tri[0]]+s*(n[tri[1]]-n[tri[0]])+v*(n[tri[2]]-n[tri[0]]))
        du[yy,xx]=(b[1]*e-a[1]*f)/det;dv[yy,xx]=(-b[0]*e+a[0]*f)/det
        valid[yy,xx]=True;face_map[yy,xx]=source_faces[index]
    return valid,pos[valid],norm[valid],du[valid],dv[valid],face_map[valid]

def run(job,out,blender="blender"):
    path=source_path(job);m=Mesh(path);rig=rig_from_mesh(m)
    if job["family"]=="creature":
        from studio import Reference
        check(rig.names not in (Reference("male").names,Reference("female").names),"Human rig not a creature source")
    node,a,t,mat=m.part(job["part"])
    p=a["POSITION"].astype(float);w=weights(a,rig)
    points,first,src=np.unique(p,axis=0,return_index=True,return_inverse=True)
    src=src.reshape(-1);tri=src[t];ww=w[first]
    check(np.allclose(ww[src],w,atol=1e-7),"Source seam weights disagree")
    levels=int(number(job.get("levels",1),1,3));size=int(number(job.get("size",512),256,1024))
    check(size in (256,512,1024),"Supported atlas sizes: 256/512/1024")
    check(len(t)*4**levels<=500000,"High-poly budget exceeded")
    brushes=[]
    for b in job["brushes"]:
        check(b["type"] in ("ridge","groove","nodules","raise"),"Unknown detail brush")
        c=vec(b["center"])
        if "anchor" in b:
            check(b["anchor"] in rig.names,"Unknown brush anchor");c=c+rig.heads[rig.names.index(b["anchor"])]
        r=vec(b["radius"]);axis=vec(b.get("axis",[1,0,0]));check(np.linalg.norm(axis)>.0001,"Zero brush axis")
        check(r.min()>=.005 and r.max()<=1,"Brush radius range")
        brushes.append(dict(type=b["type"],center=c.tolist(),radius=r.tolist(),axis=unit(axis).tolist(),
                            depth=number(b["depth"],0,.008),wavelength=number(b.get("wavelength",.04),.008,.2)))
    check(1<=len(brushes)<=32 and sum(b["depth"] for b in brushes)<=.012,"Brush budget")
    check(any(b["depth"]>0 for b in brushes),"Zero detail")
    version=subprocess.check_output([blender,"--version"],text=True).splitlines()[0]
    fingerprint={"job":job,"source":digest(path),"blender":version,"numpy":np.__version__,
                 "code":{x:digest(HERE/x) for x in ("studio_detail.py","studio_detail_blender.py","studio.py","creatures/unique_atlas.py","creatures/normal_atlas.py")}}
    import xatlas,scipy,importlib.metadata
    fingerprint["xatlas"]=importlib.metadata.version("xatlas");fingerprint["scipy"]=scipy.__version__
    key=hashlib.sha256(json.dumps(fingerprint,sort_keys=True,allow_nan=False).encode()).hexdigest()
    out=Path(out).resolve();out.mkdir(parents=True,exist_ok=True);dest=out/key
    if dest.exists():
        r=load(dest/"report.json")
        check(all(digest(dest/k)==v for k,v in r["files"].items()),"Corrupt detail cache")
        return dest,True,r
    temp=Path(tempfile.mkdtemp(prefix=".detail-",dir=out))
    try:
        # Humans keep their original UVs; creatures may request unique xatlas UVs.
        # Overlapping source UVs are deliberately rejected, never silently replaced.
        if job.get("atlas","preserve")=="unique":
            check(job["family"]=="creature","Human UV contract cannot be replaced")
            uv_src,faces,uv,layout,_,expected,conflict=checked_layout(points,tri,size)
        else:
            check(job.get("atlas","preserve")=="preserve","Unknown atlas mode")
            check("TEXCOORD_0" in a,"Existing UV required")
            uv_src=src;faces=t;uv=a["TEXCOORD_0"]*[1,-1]+[0,1]
            from creatures.unique_atlas import position_map
            check(uv.min()>=-1e-6 and uv.max()<=1+1e-6,"UV outside atlas")
            _,expected,conflict=position_map(points[uv_src],faces,a["TEXCOORD_0"],size)
            layout={"mode":"preserved"}
        check(not conflict.any() and expected.mean()>.20,"UV overlap or inadequate coverage")
        normal=source_normals(points,uv_src,faces)
        # Map atlas triangles back to the original welded surface. Cyclic
        # permutations preserve orientation; duplicate source faces are invalid.
        lookup={tuple(sorted(x)):i for i,x in enumerate(tri)}
        check(len(lookup)==len(tri),"Duplicate source triangles")
        source_faces=np.array([lookup[tuple(sorted(x))] for x in uv_src[faces]],np.int32)
        check(len(np.unique(source_faces))==len(tri),"Atlas face correspondence")
        valid,samples,n,du,dv,face_map=raster(points[uv_src],faces,uv*[1,-1]+[0,1],normal,size,source_faces)
        check(np.array_equal(valid,expected),"Rasterizer coverage mismatch")
        np.savez(temp/"input.npz",p=points,t=tri,samples=samples,normals=n,du=du,dv=dv,sourceFace=face_map)
        write(temp/"settings.json",{"levels":levels,"brushes":brushes})
        subprocess.run([blender,"-b","-t","2","--python-use-system-env","--python-exit-code","1","--python",str(HERE/"studio_detail_blender.py"),"--",str(temp/"input.npz"),str(temp/"settings.json"),str(temp)],check=True)
        data=np.load(temp/"detail.npz",allow_pickle=False)
        result=data["normal"];baseline=data["baseline"];dist=data["distance"]
        check(float(data["maxMove"])>.0001,"No resolved sculpt detail")
        check(float(data["maxDetailAngle"])>1,"No resolved normal detail")
        check(int(data["miss"])==0 and float(data["correspondenceError"])<1e-5,"Invalid correspondence")
        check(float(dist.max())<=sum(b["depth"] for b in brushes)*2+.004,"Projection distance too high")
        # A geometric normal map replaces the original normal channel only when
        # reviewed; never overwrites the original texture or catalog.
        encoded=np.uint8(np.clip(result*.5+.5,0,1)*255+.5)
        plain=np.uint8(np.clip(baseline*.5+.5,0,1)*255+.5)
        distance,indices=distance_transform_edt(~valid,return_indices=True)
        rim=(~valid)&(distance<=6)
        for label,pixels in (("normal.webp",encoded),("baseline.webp",plain)):
            image=np.zeros((size,size,3),np.uint8);image[:]=[128,128,255];image[valid]=pixels
            image[rim]=image[indices[0][rim],indices[1][rim]]
            Image.fromarray(image).save(temp/label,"WEBP",lossless=True,method=4)
            with Image.open(temp/label) as loaded:check(np.array_equal(np.asarray(loaded.convert("RGB")),image),"Normal roundtrip")
        # Original game mesh stays low-poly and retains every source face/weight.
        f=File(rig);colors=a.get("COLOR_0");colors=None if colors is None else colors[first]
        f.mesh(job["part"],mat["name"],points,faces,source=uv_src,uv=uv,weights=ww,colors=colors)
        f.doc["materials"][-1]=mat
        if node.get("extras") is not None:
            check(job.get("atlas","preserve")=="preserve","Region metadata requires original face order")
            f.doc["nodes"][-1]["extras"]=node["extras"]
        f.save(temp/"module.glb")
        actual=Mesh(temp/"module.glb");_,attr,tt,_=actual.part(job["part"])
        ar=rig_from_mesh(actual)
        check(ar.names==rig.names and ar.parents==rig.parents and np.allclose(ar.heads,rig.heads,atol=1e-7),"Bind changed")
        np.testing.assert_allclose(attr["POSITION"][tt],points[uv_src[faces]],atol=1e-7)
        np.testing.assert_allclose(weights(attr,ar)[tt],ww[uv_src[faces]],atol=1e-6)
        np.testing.assert_allclose(attr["TEXCOORD_0"][tt],(uv*[1,-1]+[0,1])[faces],atol=1e-7)
        metrics={k:float(data[k]) for k in ("maxMove","minAreaRatio","maxAreaRatio","minNormalDot","meanDetailAngle","maxDetailAngle")}
        report=dict(status="staged_not_game_ready",family=job["family"],bones=len(rig.names),gameTriangles=len(tt),
                    highTriangles=int(data["highTriangles"]),highVertices=int(data["highVertices"]),atlasSize=size,
                    coverage=float(valid.mean()),conflicts=int(conflict.sum()),projectionMisses=int(data["miss"]),
                    projectionMaxMm=float(dist.max()*1000),correspondenceErrorMm=float(data["correspondenceError"]*1000),layout=layout,blender=version,**metrics)
        # Keep the editable master, map and compact recipe; remove transient arrays.
        (temp/"input.npz").unlink();(temp/"detail.npz").unlink()
        write(temp/"recipe.json",job)
        report["files"]={f:digest(temp/f) for f in ("module.glb","master.blend","normal.webp","baseline.webp","recipe.json","settings.json")}
        write(temp/"report.json",report);temp.rename(dest)
        return dest,False,report
    except BaseException:
        shutil.rmtree(temp,ignore_errors=True);raise

if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("recipe",type=Path);ap.add_argument("--out",type=Path,required=True);ap.add_argument("--blender",default="blender")
    a=ap.parse_args();d,hit,r=run(load(a.recipe),a.out,a.blender)
    print(json.dumps({"directory":str(d),"cacheHit":hit,"report":r},ensure_ascii=False,allow_nan=False))
