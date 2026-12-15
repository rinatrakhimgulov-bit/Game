"""A6 static anatomical solid union, using the existing Manifold3D dependency.
A5 is regenerated from its saved recipe. No game asset is edited. Eyes are separate.
Fail closed on disconnected solids, invalid geometry or no measurable overlap.
"""
import argparse
import json
import subprocess
from pathlib import Path
import tempfile
import numpy as np
import manifold3d as mf

ROOT=Path(__file__).resolve().parents[1]
SKIN=("body_core","head_skin","L_hand","R_hand","L_foot","R_foot")
EYES=("L_eye","R_eye")

def require(ok, message):
    if not ok:
        raise ValueError(message)

def volume(p,t):
    a,b,c=p[t].transpose(1,0,2)
    return float(np.einsum("ij,ij->i",a,np.cross(b,c)).sum()/6)

def solid(mesh):
    p=np.asarray(mesh["positions"],dtype=np.float64).reshape(-1,3)
    raw=np.asarray(mesh["indices"])
    require(raw.dtype.kind in "iu" and raw.size%3==0,"Invalid triangle indices")
    t=raw.reshape(-1,3)
    require(4<=len(p)<=600000 and 4<=len(t)<=1200000 and np.isfinite(p).all(),"Invalid mesh dimensions")
    require(t.min()>=0 and t.max()<len(p),"Index out of bounds")
    v=volume(p,t)
    require(v>1e-12,"Source orientation/volume invalid: "+mesh["name"])
    obj=mf.Manifold(mf.Mesh(vert_properties=np.ascontiguousarray(p,dtype=np.float32),
                            tri_verts=np.ascontiguousarray(t,dtype=np.uint32)))
    require(obj.status()==mf.Error.NoError and not obj.is_empty(),"Manifold rejected "+mesh["name"]+": "+str(obj.status()))
    require(len(obj.decompose())==1,"Disconnected source "+mesh["name"])
    return obj,p,t,v

def fuse(data):
    require(data["schema"]=="astra.a6.input.v1","Invalid A6 input")
    meshes={m["name"]:m for m in data["segments"]}
    require(len(data["segments"])==8 and set(meshes)==set(SKIN+EYES),"Expected eight named A5 meshes")
    sources=[solid(meshes[k]) for k in SKIN]
    for k in EYES: solid(meshes[k])
    merged=mf.Manifold.batch_boolean([a[0] for a in sources],mf.OpType.Add)
    require(merged.status()==mf.Error.NoError and not merged.is_empty(),"Manifold union failed")
    require(len(merged.decompose())==1,"Skin is disconnected after union: preserve A5")
    m=merged.to_mesh()
    p=np.asarray(m.vert_properties[:,:3],dtype=float)
    t=np.asarray(m.tri_verts,dtype=np.int64)
    require(len(p)<=600000 and len(t)<=1200000,"Union exceeds authoring budget")
    require(np.isfinite(p).all() and len(t)>0 and t.min()>=0 and t.max()<len(p),"Invalid union geometry")
    edge=np.vstack([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]])
    _,inverse,count=np.unique(np.sort(edge,axis=1),axis=0,return_inverse=True,return_counts=True)
    orientation=np.bincount(inverse,weights=np.where(edge[:,0]<edge[:,1],1,-1))
    require(np.all(count==2) and np.all(orientation==0),"Union has open or inconsistently oriented edges")
    a,b,c=p[t].transpose(1,0,2)
    require(np.all(np.linalg.norm(np.cross(b-a,c-a),axis=1)>0),"Union has degenerate triangles")
    v=volume(p,t); total=sum(s[3] for s in sources)
    require(v>=.999*max(s[3] for s in sources) and v<total*(1-1e-6),"Union volume invalid or no overlap removed")
    lo=np.min([s[1].min(0) for s in sources],axis=0); hi=np.max([s[1].max(0) for s in sources],axis=0)
    require(np.allclose(p.min(0),lo,atol=5e-6,rtol=0) and np.allclose(p.max(0),hi,atol=5e-6,rtol=0),"Exterior bounds changed")
    uv=np.column_stack((np.arctan2(p[:,0],p[:,2])/(2*np.pi)+.5,(p[:,1]-lo[1])/(hi[1]-lo[1])))
    skin=dict(name="skin",positions=p.ravel().tolist(),indices=t.ravel().tolist(),uv=uv.ravel().tolist(),uvQuality="provisional")
    report=dict(backend="manifold3d",components=1,boundary=0,nonManifold=0,orientationErrors=0,
                vertices=len(p),triangles=len(t),sourceSolids=6,sourceTriangles=sum(len(s[2]) for s in sources),
                volume=v,sourceVolumeM3=total,removedInternalVolumeM3=total-v,
                rigged=False,uvQuality="provisional",visualApproved=False)
    return dict(schema="astra.a6.result.v1",recipe=data["recipe"],anchors=data["anchors"],
                segments=[skin]+[meshes[k] for k in EYES],report=report)

def run_recipe(recipe, out):
    require(recipe.is_file() and recipe.stat().st_size<=65536,"Recipe missing or exceeds 64 KiB")
    out=out.resolve()
    require(not out.exists() and not any(out.is_relative_to(ROOT/k) for k in ("astra","factory",".git","game")),"Choose new output outside code trees")
    with tempfile.TemporaryDirectory() as tmp:
        source=Path(tmp)/"source.json"
        subprocess.run(["node",str(ROOT/"astra/tools/export-a6-input.mjs"),str(recipe.resolve()),str(source)],check=True)
        result=fuse(json.loads(source.read_text()))
    out.parent.mkdir(parents=True,exist_ok=True)
    with out.open("x",encoding="utf-8") as f: json.dump(result,f,separators=(",",":"),allow_nan=False)
    print(json.dumps(result["report"],sort_keys=True))
    return result

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("recipe",type=Path);p.add_argument("--out",type=Path,required=True)
    a=p.parse_args(argv);run_recipe(a.recipe,a.out)
    return 0
if __name__=="__main__":
    raise SystemExit(main())
