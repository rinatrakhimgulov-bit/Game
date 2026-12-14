"""M5: controlled before/after hand comparison, plus grip candidate verification."""
from pathlib import Path
import os,sys,json,unittest
import numpy as np
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from creatures.build import checked
from creatures.anatomy import Parts, SIDES
from creatures.articulated_hand import add_articulated_hand, finger_layout
from creatures.grip_diagnostics import inspect_job
from creatures.grip_fit import fit_grip
from creatures.motion import bake
from compile_asset import File

def job(profile):
    j=json.loads((HERE/"jobs/scavenger_hands.json").read_text())
    j["handProfile"]=profile
    return j

def totals(data):
    return dict(intersectingPoses=data["intersectingPoses"],
                penetratingPoses=data["penetratingPoses"],
                trianglePairs=sum(y["trianglePairs"] for x in data["poses"] for y in x["intersections"]),
                penetrationSamples=sum(y["penetrationSamples"] for x in data["poses"] for y in x["fingers"]),
                deepestMm=min(y["minGapMm"] for x in data["poses"] for y in x["fingers"]))

class M5(unittest.TestCase):
    def test_controlled_geometry_and_pose_comparison(self):
        result={}
        out=Path(os.environ["M5_OUT"]).resolve() if "M5_OUT" in os.environ else None
        if out: out.mkdir(parents=True,exist_ok=True)
        for profile in ("articulated_v1","articulated_v2"):
            j=job(profile);r=checked(j)
            data=inspect_job(r,j["animation"])
            self.assertEqual(len(data["poses"]),42)
            result[profile]=totals(data)
            if out:
                (out/(profile+"_diagnostic.json")).write_text(json.dumps(data,indent=2)+"\n")
                parts=Parts(r)
                for s,f in SIDES: add_articulated_hand(parts,s,f)
                file=File(r)
                for name in ("Digits","Claws"):
                    p,t,w=parts.mesh(name);file.mesh(name,parts.mats[name],p,t,weights=w)
                file.save(out/(profile+".glb"))
                bake(r,j["animation"],out/(profile+"_motion.glb"))
        print("M5_COMPARE",json.dumps(result,sort_keys=True),flush=True)
        if out: (out/"comparison.json").write_text(json.dumps(result,indent=2)+"\n")
        self.assertLess(result["articulated_v2"]["trianglePairs"],result["articulated_v1"]["trianglePairs"])

    def test_grip_solver_and_gate(self):
        r=checked(job("articulated_v2"))
        data=fit_grip(r)
        self.assertEqual(len(data["hands"]),2)
        for h in data["hands"]:
            self.assertEqual(len(h["candidates"]),2)
            for c in h["candidates"]:
                self.assertEqual(c["gate"],not c["intersections"] and c["penetrationSamples"]==0 and c["touchingFingers"]==5)
                for a in c["angles"]: self.assertTrue(np.isfinite(a["anglesDeg"]).all())
            self.assertEqual(h["selected"] is not None,any(c["gate"] for c in h["candidates"]))
        summary=[dict(hand=h["hand"],selected=h["selected"],bestDiagnostic=h["bestDiagnostic"],
                      candidates=[{k:c[k] for k in ("method","touchingFingers","penetrationSamples","worstGapMm","gate","intersections")}
                                  for c in h["candidates"]]) for h in data["hands"]]
        print("M5_GRIP",json.dumps(summary,sort_keys=True),flush=True)
        if "M5_OUT" in os.environ:
            p=Path(os.environ["M5_OUT"]);p.mkdir(parents=True,exist_ok=True)
            (p/"grip_fit.json").write_text(json.dumps(data,indent=2)+"\n")

if __name__=="__main__": unittest.main()
