"""Actual creature export regression: PBR maps embedded without changing runtime GLB."""
from pathlib import Path
import sys,tempfile,json,struct,io
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from creatures.build import compose
from compile_asset import load, Mesh, digest

def glb(path):
    b=path.read_bytes()
    magic,version,total,n,kind=struct.unpack_from("<4sIII4s",b)
    assert magic==b"glTF" and version==2 and total==len(b) and kind==b"JSON"
    doc=json.loads(b[20:20+n])
    k,tag=struct.unpack_from("<I4s",b,20+n)
    assert tag==bytes((66,73,78,0)) and k==len(b)-28-n
    return doc,b[28+n:]

job=load(ROOT/"recipes/neo-ravager-a61.json")
with tempfile.TemporaryDirectory() as temp:
    root=Path(temp);a=root/"legacy";b=root/"portable";a.mkdir();b.mkdir()
    compose(job,a,a)
    compose(dict(job,portablePBR=True),b,b)
    name="enemies_"+job["id"]+".glb"
    assert digest(a/name)==digest(b/name)
    source,orig=glb(b/name)
    portable,raw=glb(b/("preview_"+job["id"]+"_pbr.glb"))
    for key in ("accessors","meshes","nodes","skins","scenes"):
        assert source[key]==portable[key]
    assert raw.startswith(orig)
    assert len(portable["images"])==3
    assert len(portable["textures"])==3
    rough_count=0;normal_count=0
    for m in portable["materials"]:
        p=m["pbrMetallicRoughness"]
        if "metallicRoughnessTexture" in p:
            rough_count+=1
            assert p["roughnessFactor"]==1 and p["metallicFactor"]==0
            i=portable["textures"][p["metallicRoughnessTexture"]["index"]]["source"]
            v=portable["bufferViews"][portable["images"][i]["bufferView"]]
            im=np.asarray(Image.open(io.BytesIO(raw[v["byteOffset"]:v["byteOffset"]+v["byteLength"]])))
            assert (im[:,:,2]==0).all() and (im[:,:,0]==255).all()
        if "normalTexture" in m:
            normal_count+=1
    assert rough_count>0 and normal_count==rough_count
    print("NEO_PORTABLE_PBR_PASS",json.dumps(dict(textures=3,roughnessMaterials=rough_count,normalMaterials=normal_count,geometryUnchanged=True,previewBytes=len(raw))))
