"""M4 diagnostic contracts; actual authored hand meshes, no synthetic success claims."""
from pathlib import Path
import os,sys,json,unittest
import numpy as np
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from creatures.build import checked
from creatures.articulated_hand import add_articulated_hand
from creatures.anatomy import Parts
from creatures.motion import Pose
from creatures.grip_diagnostics import cylinder_sdf,skin_local,inspect_job

class GripDiagnostics(unittest.TestCase):
    def rig(self):
        j=json.loads((HERE/"jobs/scavenger_hands.json").read_text())
        return checked(j),j["animation"]

    def test_signed_distances(self):
        p=np.array([[0,0,0],[0,.016,0],[0,.020,0],[.12,0,0],[.12,.020,0]])
        np.testing.assert_allclose(cylinder_sdf(p,[0,0,0],.016,.11),
                                  [-.016,0,.004,.01,np.hypot(.01,.004)],atol=1e-10)

    def test_bind_pose_skinning_is_identity(self):
        r,_=self.rig();parts=Parts(r);add_articulated_hand(parts,-1,"_r")
        for p,t,w in parts.groups["Digits"]:
            np.testing.assert_allclose(skin_local(r,Pose(r),p,w,"hand_r"),
                                       p-r.j["hand_r"],atol=1e-10)

    def test_actual_hand_diagnostics(self):
        r,params=self.rig()
        data=inspect_job(r,params)
        self.assertEqual(len(data["poses"]),42)
        self.assertEqual(data["status"],"diagnostic_only")
        for row in data["poses"]:
            self.assertEqual(len(row["fingers"]),5)
            for f in row["fingers"]:
                self.assertTrue(np.isfinite(f["minGapMm"]))
                self.assertLessEqual(f["penetrationSamples"]+f["nearSamples"],f["samples"])
        summary={k:v for k,v in data.items() if k!="poses"}
        print("GRIP_REPORT",json.dumps(summary,sort_keys=True),flush=True)
        if "GRIP_OUT" in os.environ:
            p=Path(os.environ["GRIP_OUT"]);p.mkdir(parents=True,exist_ok=True)
            (p/"grip_report.json").write_text(json.dumps(data,indent=2)+"\n")

if __name__=="__main__":
    unittest.main()
