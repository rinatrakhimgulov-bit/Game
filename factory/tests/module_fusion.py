"""Verify the new boolean mechanism on real authored jaw modules and rig variants."""
from pathlib import Path
import sys,unittest,json,tempfile,os
import numpy as np
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from creatures.build import checked
from creatures.anatomy import Parts, appendages
from creatures.sculpt_profiles import carved_skull
from creatures.module_fusion import fuse_group
from compile_asset import File

def actual(shape=None):
    job=json.loads((HERE/"jobs/scavenger.json").read_text())
    if shape is not None: job["shape"].update(shape)
    r=checked(job)
    parts=Parts(r)
    appendages(parts)
    carved_skull(parts)
    return r,parts

def export(r,parts,folder,name):
    f=File(r)
    p,t,w=parts.mesh("Mandible")
    f.mesh("Mandible","bone",p,t,weights=w)
    f.save((folder/(name+".glb")).resolve())

class Fusion(unittest.TestCase):
    def test_authored_jaw_reuse_two_rigs(self):
        for label,shape in (("scavenger",None),("wider_variant",{"shoulders":1.15,"spine":1.12,"legs":.88})):
            with self.subTest(label=label):
                r,parts=actual(shape)
                p,t,w=parts.mesh("Teeth")
                folder=Path(os.environ["FUSION_OUT"]).resolve() if "FUSION_OUT" in os.environ else None
                if folder:
                    folder.mkdir(parents=True,exist_ok=True)
                    export(r,parts,folder,label+"_before")
                data=fuse_group(parts,"Mandible")
                self.assertEqual(data["sourceSolids"],2)
                self.assertEqual(data["components"],1)
                self.assertEqual(data["boundary"],0)
                self.assertEqual(data["nonManifold"],0)
                self.assertEqual(data["joint"],"jaw")
                self.assertGreater(data["removedInternalVolumeM3"],0)
                self.assertEqual(len(parts.groups["Mandible"]),1)
                for a,b in zip((p,t,w),parts.mesh("Teeth")): np.testing.assert_array_equal(a,b)
                print(label,json.dumps(data,sort_keys=True),flush=True)
                if folder:
                    export(r,parts,folder,label+"_after")
                    (folder/(label+".json")).write_text(json.dumps(data,indent=2)+"\n")
    def test_adaptive_finish_actual_jaw(self):
        from creatures.seam_finish import finish_group
        for label,shape in (("scavenger",None),("wider_variant",{"shoulders":1.15,"spine":1.12,"legs":.88})):
            with self.subTest(label=label):
                r,exact=actual(shape)
                fuse_group(exact,"Mandible")
                p,t,w=exact.mesh("Mandible")
                _,candidate=actual(shape)
                teeth=candidate.mesh("Teeth")
                data=finish_group(candidate,"Mandible")
                q,tt,ww=candidate.mesh("Mandible")
                np.testing.assert_array_equal(tt,t)
                np.testing.assert_array_equal(ww,w)
                self.assertLessEqual(np.linalg.norm(q-p,axis=1).max(),.00070001)
                self.assertEqual(len(data["candidates"]),2)
                self.assertLessEqual(data["resultAngleDeg"],data["baselineAngleDeg"])
                self.assertIn(data["selected"],("exact_manifold","scipy_taubin","vtk_sinc"))
                for a,b in zip(teeth,candidate.mesh("Teeth")): np.testing.assert_array_equal(a,b)
                print("M2",label,json.dumps(data,sort_keys=True),flush=True)
                if "FUSION_OUT" in os.environ:
                    folder=Path(os.environ["FUSION_OUT"]).resolve()
                    folder.mkdir(parents=True,exist_ok=True)
                    export(r,exact,folder,label+"_m1")
                    export(r,candidate,folder,label+"_m2")
                    (folder/(label+"_m2.json")).write_text(json.dumps(data,indent=2)+"\n")

    def test_backend_failures_keep_exact_geometry(self):
        from creatures.seam_finish import finish_group
        _,expected=actual()
        fuse_group(expected,"Mandible")
        _,parts=actual()
        def failed():
            raise ValueError("simulated backend failure")
        data=finish_group(parts,"Mandible",backends=[("failed",failed),("bad_shape",lambda:np.zeros((1,3)))])
        self.assertEqual(data["selected"],"exact_manifold")
        self.assertEqual(len(data["candidates"]),2)
        for a,b in zip(expected.mesh("Mandible"),parts.mesh("Mandible")):
            np.testing.assert_array_equal(a,b)

    def test_incompatible_weights_leave_original_group(self):
        r,parts=actual()
        original=parts.groups["Mandible"]
        p,t,w=original[1]
        bad=np.zeros_like(w); bad[:,r.names.index("head")]=1
        original[1]=(p,t,bad)
        with self.assertRaisesRegex(ValueError,"Different joints"):
            fuse_group(parts,"Mandible")
        self.assertIs(parts.groups["Mandible"],original)
    def test_disconnected_rejected(self):
        r,parts=actual()
        original=parts.groups["Mandible"]
        p,t,w=original[1];original[1]=(p+[.5,0,0],t,w)
        with self.assertRaisesRegex(ValueError,"closed manifold"):
            fuse_group(parts,"Mandible")
        self.assertIs(parts.groups["Mandible"],original)

if __name__=="__main__":
    unittest.main()
