"""M8: compare rigid and landmark fitted continuous head/neck on actual assets."""
from pathlib import Path
import os,sys,json,unittest
import numpy as np
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from creatures.build import checked
from creatures.head_neck import create,export
from compile_asset import Reference,Mesh
from creatures.motion import bake

class HeadNeck(unittest.TestCase):
    def test_reference_head_neck(self):
        j=json.loads((HERE/"jobs/scavenger_hands_refined.json").read_text())
        r=checked(j)
        out=Path(os.environ["HEAD_NECK_OUT"]).resolve() if "HEAD_NECK_OUT" in os.environ else None
        if out: out.mkdir(parents=True,exist_ok=True)
        reports=[]
        for sex in ("male","female"):
            ref=Reference(sex); original=ref.p.copy()
            base,control=create(ref,r,method="rigid")
            for method in ("rigid","landmark_blend","axial_linear"):
                try:
                    mesh,report=create(ref,r,method=method)
                    np.testing.assert_array_equal(mesh[1],base[1])
                    np.testing.assert_array_equal(mesh[3],base[3])
                    np.testing.assert_array_equal(ref.p,original)
                    np.testing.assert_allclose(mesh[2].sum(1),1.,atol=1e-10)
                    self.assertGreater(report["sharedEdges"],0)
                    self.assertLess(report["maxSeamGapMm"],1e-5)
                    report["source"]=sex
                    if out:
                        path=out/(sex+"_"+method+".glb")
                        export(ref,r,mesh,path)
                        _,attrs,tri,_=Mesh(path).part("HeadNeck")
                        self.assertEqual(len(tri),len(mesh[1]))
                        self.assertTrue(np.isfinite(attrs["POSITION"]).all())
                    reports.append(report)
                    print("M8_HEAD_NECK",json.dumps(report,sort_keys=True),flush=True)
                except ValueError as exc:
                    if method=="rigid": raise
                    report=dict(source=sex,method=method,status="rejected",reason=str(exc))
                    reports.append(report)
                    print("M8_HEAD_NECK",json.dumps(report,sort_keys=True),flush=True)
        if out:
            (out/"head_neck_report.json").write_text(json.dumps(reports,indent=2)+"\n")
            bake(r,j["animation"],out/"reference_rig_motion.glb")

if __name__=="__main__":unittest.main()
