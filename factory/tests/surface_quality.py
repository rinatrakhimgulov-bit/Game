"""A6.1 actual creature production comparison; no runtime installation."""
from pathlib import Path
import tempfile,sys,json
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from creatures.build import compose
from compile_asset import load, Mesh
job=load(ROOT/"recipes/neo-ravager-a61.json")
with tempfile.TemporaryDirectory() as temp:
    root=Path(temp)
    results=[]
    for mode in ("legacy","detail_v1"):
        out=root/mode;out.mkdir()
        config=dict(job,surfaceQuality=mode)
        package,r,groups,stats=compose(config,out,out)
        model=Mesh(out/("enemies_"+config["id"]+".glb"))
        for name in groups:
            _,a,t,_=model.part(name)
            n=a["NORMAL"]
            assert np.isfinite(n).all() and np.allclose(np.linalg.norm(n,axis=1),1,atol=1e-5)
            if name=="Organic":
                _,first,back=np.unique(a["POSITION"],axis=0,return_index=True,return_inverse=True)
                for key in ("NORMAL","WEIGHTS_0","JOINTS_0"):
                    assert np.array_equal(a[key][first[back.ravel()]],a[key])
        assert stats["components"]==1 and stats["boundary"]==stats["nonManifold"]==0
        results.append((stats,groups,r.names))
    a,b=results
    assert a[2]==b[2] and set(a[1])==set(b[1])
    assert b[0]["finalFaces"]>a[0]["finalFaces"]
    assert b[1]["crown_hooks_0"]["triangles"]>a[1]["crown_hooks_0"]["triangles"]
    print("A61_SURFACE_QUALITY_PASS",json.dumps([{"body":x[0],"totalTriangles":sum(g["triangles"] for g in x[1].values())} for x in results]))
