"""Production test: real factory creature + calibrated synthetic color views.
Synthetic colors test projection accuracy, not artistic realism.
"""
from pathlib import Path
import sys,tempfile,json,struct
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from compile_asset import load,digest,Mesh
from creatures.build import compose
from projection import cameras,texture,frame,project,raster_depth,bake

# Two depth layers at identical image coordinates. Frontmost wins.
p=np.array([[-1,-1,0],[1,-1,0],[0,1,0],[-1,-1,.3],[1,-1,.3],[0,1,.3]])
t=np.array([[0,1,2],[3,4,5]])
q=project(p,frame(p,"front",256),256)
depth=raster_depth(q,t,256)
assert abs(depth[128,128]-.3)<1e-12
with tempfile.TemporaryDirectory() as temp:
    root=Path(temp);source=root/"source";source.mkdir()
    job=load(ROOT/"recipes/neo-ravager-a61.json")
    job["materials"].update(atlasProfile="skin_unique_v1",paintProfile="pigment_v2")
    compose(job,source,source)
    model=source/("enemies_"+job["id"]+".glb")
    original=digest(model)
    views=root/"views";manifest=cameras(model,"Organic",views,512)
    for i,v in enumerate(manifest["views"]):
        im=np.asarray(Image.open(views/v["depth"])).copy()
        im[:,:,:3]=[60+i*15,140,110]
        Image.fromarray(im).save(views/v["image"])
    result=root/"projected"
    report=texture(model,views/"views.json",result,512,min_coverage=.65)
    assert report["projectedTexels"]>0 and report["coverage"]>=.65
    assert report["conflicts"]==0 and digest(model)==original
    def raw(path):
        b=path.read_bytes();end=20+struct.unpack_from("<I",b,12)[0]
        return json.loads(b[20:end]),b[end+8:]
    a,old=raw(model);b,new=raw(result/"projected.glb")
    assert a["accessors"]==b["accessors"] and a["skins"]==b["skins"] and a["nodes"]==b["nodes"]
    assert new.startswith(old) and len(b["images"])==1
    assert a["materials"]==b["materials"][:-1]
    assert b["materials"][-1]["pbrMetallicRoughness"]["baseColorFactor"]==[1,1,1,1]
    assert np.asarray(Image.open(result/"coverage.png")).max()==255
    try:
        texture(model,views/"views.json",root/"rejected",512,min_coverage=1.1)
    except ValueError:pass
    else:raise AssertionError("Invalid coverage gate accepted")
    print("NEO_PROJECTION_PASS",json.dumps(report,sort_keys=True))
    if len(sys.argv)>1:
        import shutil
        out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
        for file in result.iterdir():shutil.copyfile(file,out/file.name)
