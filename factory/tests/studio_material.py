"""S5.1 actual material texture generation, native model assignment and controls."""
import sys,json,hashlib
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from studio_material import run,synthesize,srgb_to_linear,linear_to_srgb,normal_from_height
from compile_asset import ASTRA,HERE,Reference,load,write,Mesh
from creatures.build import compose

def check_basic():
    x=np.arange(256)/255
    assert np.max(abs(linear_to_srgb(srgb_to_linear(x))-x))<1e-12
    size=128
    y,x=np.indices((size,size))/size
    n=normal_from_height(.1*np.sin(2*np.pi*x),100)
    assert n[0,0,0]<0 and abs(n[:,:,1]).max()<1e-14
    assert np.allclose(n[0,0],n[-1,0])
    assert np.allclose(np.linalg.norm(n,axis=-1),1)
    r={"id":"control","size":128,"seed":5,"base":{"profile":"steel"}}
    a,_=synthesize(r)
    assert np.all(a["metalnessMap"]==255)
    r["layers"]=[{"profile":"rust","mask":{"kind":"uniform","opacity":1}}]
    b,_=synthesize(r)
    assert np.all(b["metalnessMap"]==0)
    r["layers"][0]["mask"]["opacity"]=0
    c,_=synthesize(r)
    for k in a:np.testing.assert_array_equal(a[k],c[k])
    r["layers"][0]["mask"]["opacity"]=.5
    d,_=synthesize(r)
    assert np.all(d["metalnessMap"]==128)
    r["size"]=333
    try:synthesize(r)
    except ValueError:pass
    else:raise AssertionError("Invalid size accepted")

def main():
    out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
    check_basic()
    source=out/"gravehound_source";source.mkdir(exist_ok=True)
    compose(load(HERE/"jobs/gravehound.json"),source,source)
    human=Reference("male").path
    prop=ASTRA/"assets/weapons/field_cleaver.glb"
    cases=[
        dict(id="survivor_skin",size=512,tileMm=70,seed=701,base={"profile":"skin","color":"#b58a74","reliefMm":.09},
             layers=[{"profile":"scar","mask":{"kind":"stripe","cycles":4,"opacity":.55}},{"profile":"dirt","mask":{"kind":"noise","cycles":7,"threshold":.7,"opacity":.38}}],
             target={"source":str(human),"part":"Body"}),
        dict(id="worn_fabric",size=512,tileMm=80,seed=702,base={"profile":"fabric","threads":48},
             layers=[{"profile":"dirt","mask":{"kind":"noise","cycles":6,"threshold":.57,"opacity":.8}}],
             target={"source":str(human),"part":"Shirt"}),
        dict(id="weathered_steel",size=512,tileMm=100,seed=703,base={"profile":"steel"},
             layers=[{"profile":"rust","mask":{"kind":"noise","cycles":12,"threshold":.61,"opacity":1},"heightOffsetMm":.04},
                     {"profile":"oil","mask":{"kind":"noise","cycles":7,"threshold":.77,"opacity":.55}}],
             target={"source":str(prop),"part":"Blade","neutralizeVertexColor":True}),
        dict(id="organic_chitin",size=512,tileMm=120,seed=704,base={"profile":"chitin"},
             layers=[{"profile":"skin","mask":{"kind":"noise","cycles":9,"threshold":.7,"opacity":.5}}],
             target={"source":str(source/"enemies_gravehound.glb"),"part":"Organic","neutralizeVertexColor":True}),
    ]
    rows=[]
    for job in cases:
        r=run(job,out/job["id"])
        a,stats=synthesize(job);b,_=synthesize(job)
        for k in a:np.testing.assert_array_equal(a[k],b[k])
        assert r["stats"]["normalLengthError"]<1e-12 and r["stats"]["normalMaxAngleDeg"]>0
        assert r["stats"]["normalMaxAngleDeg"]<85
        assert r["textureBytes"]<4*1024**2
        for slot in ("roughnessMap","metalnessMap"):
            assert np.array_equal(a[slot][:,:,0],a[slot][:,:,1]) and np.array_equal(a[slot][:,:,0],a[slot][:,:,2])
        rows.append({"id":r["id"],"stats":r["stats"],"model":r["model"],"textureBytes":r["textureBytes"]})
        print("S5_MATERIAL",json.dumps(rows[-1]),flush=True)
    assert rows[2]["stats"]["metalnessRange"][0]==0 and rows[2]["stats"]["metalnessRange"][1]==1
    write(out/"summary.json",rows)
    print("S5_ALL_PASS",len(rows),"material sets, 16 lossless maps, 4 source model assignments, color/normal/mask controls",flush=True)
if __name__=="__main__":main()
