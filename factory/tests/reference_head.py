"""M7: real source assets, preserved topology/UVs and modular GLB export."""
from pathlib import Path
import os,sys,json,unittest
import numpy as np
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from creatures.build import checked
from creatures.reference_head import candidate,export_candidate
from compile_asset import Reference,Mesh

class ReferenceHead(unittest.TestCase):
    def test_both_anatomies_and_morphs(self):
        j=json.loads((HERE/"jobs/scavenger_hands_refined.json").read_text())
        r=checked(j)
        out=Path(os.environ["HEAD_OUT"]).resolve() if "HEAD_OUT" in os.environ else None
        if out: out.mkdir(parents=True,exist_ok=True)
        reports=[]
        for sex in ("male","female"):
            ref=Reference(sex)
            original=ref.p.copy()
            base,_=candidate(ref,r)
            for name,strength,asym in (("base",0.,0.),("gaunt",1.,0.),("asymmetric",1.,.25)):
                (p,t,w,uv),q=candidate(ref,r,strength,asym)
                np.testing.assert_array_equal(t,base[1])
                np.testing.assert_array_equal(uv,base[3])
                np.testing.assert_array_equal(w,base[2])
                np.testing.assert_array_equal(ref.p,original)
                if strength:self.assertGreater(q["maxMoveMm"],1.)
                q["source"]=sex;q["variant"]=name
                if out:
                    path=out/(sex+"_"+name+".glb")
                    export_candidate(ref,r,path,strength,asym)
                    _,attrs,tri,_=Mesh(path).part("ReferenceHead")
                    self.assertEqual(len(tri),len(t))
                    self.assertTrue(np.isfinite(attrs["POSITION"]).all())
                reports.append(q)
                print("M7_HEAD",json.dumps(q,sort_keys=True),flush=True)
        if out: (out/"head_report.json").write_text(json.dumps(reports,indent=2)+"\n")

if __name__=="__main__":unittest.main()
