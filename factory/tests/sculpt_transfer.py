"""Actual A8.1 factory production and numerical normal-map validation."""
from pathlib import Path
import tempfile,sys,json,shutil
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from compile_asset import load,Mesh
from creatures.build import compose
from creatures.sculpt_transfer import Surface, NormalTransfer
from projection import cameras, texture, part
from projection_fixture import generate, color
from projection_portable import read_portable
from creatures.unique_atlas import position_map
from compile_asset import digest
import copy

# Closest point must interpolate inside a triangle, not select nearest vertex.
p=np.array([[0.,0,0],[1.,0,0],[0.,1,0]])
t=np.array([[0,1,2]])
s=Surface(p,t)
v,d=s.sample(np.array([[.25,.25,.01]]),p)
np.testing.assert_allclose(v,[[.25,.25,0]],atol=1e-8)
np.testing.assert_allclose(d,[.01],atol=1e-8)
job=load(ROOT/"recipes/neo-ravager-a61.json")
job.update(sculptPipeline="high_low_v1",portablePBR=True,surfaceQuality="detail_v1")
job["materials"].update(atlasProfile="skin_unique_v1",paintProfile="pigment_v2",normalProfile="sculpt_transfer_v1")
with tempfile.TemporaryDirectory() as temp:
    root=Path(temp);compose(job,root,root)
    sculpt=load(root/"sculpt_transfer_report.json")
    atlas=load(root/"atlas_report.json")
    model=Mesh(root/("enemies_"+job["id"]+".glb"))
    _,a,t,_=model.part("Organic")
    assert len(t)==sculpt["lowFaces"] and sculpt["highFaces"]>4*len(t)
    assert np.allclose(a["WEIGHTS_0"].sum(1),1,atol=1e-5)
    assert atlas["conflicts"]==0 and atlas["transferCoverage"]>=.98
    assert atlas["meanNormalErrorAfterDeg"]<atlas["meanNormalErrorBeforeDeg"]
    assert atlas["meanNormalErrorAfterDeg"]<1.
    assert atlas["normalWeighting"]=="area_angle"
    assert (root/("preview_"+job["id"]+"_pbr.glb")).exists()
    print("NEO_A81_TRANSFER_PASS",json.dumps({"sculpt":sculpt,"atlas":atlas},sort_keys=True))
    source=root/("enemies_"+job["id"]+".glb")
    portable=root/("preview_"+job["id"]+"_pbr.glb")
    before_hash=digest(portable)
    views=root/"projection_views";cameras(source,"Organic",views,512)
    generate(source,"Organic",views,512)
    result=root/"projection_a82"
    report=texture(source,views/"views.json",result,1024,min_coverage=.98,portable=portable)
    before,old=read_portable(portable);after,new=read_portable(result/"portable_projected.glb")
    assert digest(portable)==before_hash and new.startswith(old)
    assert before["nodes"]==after["nodes"] and before["skins"]==after["skins"]
    assert before["meshes"]==after["meshes"] and before["accessors"]==after["accessors"]
    _,node,p,t,uv,n,_=part(source,"Organic")
    mid=before["meshes"][node["mesh"]]["primitives"][0]["material"]
    expected=copy.deepcopy(before["materials"])
    expected[mid]["pbrMetallicRoughness"]["baseColorTexture"]=after["materials"][mid]["pbrMetallicRoughness"]["baseColorTexture"]
    assert expected==after["materials"]
    pos,valid,conflict=position_map(p,t,uv,1024)
    mask=valid&(np.asarray(Image.open(result/"coverage.png"))>0)
    mapped=np.asarray(Image.open(result/"textures_projection.png"))
    error=float(np.abs(mapped[mask].astype(float)-color(pos[mask]).astype(float)).mean())
    assert error<4.0 and report["portablePBR"]["otherMapsPreserved"]
    print("NEO_A82_PROJECTION_PBR_PASS",json.dumps({"coverage":report["coverage"],"meanAbsRGBError":error,"geometryAndOtherMapsPreserved":True}))
    if len(sys.argv)>1:
        out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
        shutil.copytree(result,out/"projection_a82")
        for name in ("high_sculpt.npz","sculpt_transfer_report.json","atlas_report.json","portable_pbr_report.json",
                     "enemies_"+job["id"]+".glb","preview_"+job["id"]+"_pbr.glb",
                     "textures_"+job["id"]+"_atlas_normalmap.webp","textures_"+job["id"]+"_atlas_map.webp","textures_"+job["id"]+"_atlas_roughnessmap.webp"):
            shutil.copyfile(root/name,out/name)
