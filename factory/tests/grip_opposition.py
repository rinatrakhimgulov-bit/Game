"""M6: compare static grip candidates on six hand/diameter cases."""
from pathlib import Path
import os,sys,json,unittest
import numpy as np
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from creatures.build import checked
from creatures.grip_opposition import compare,install
from creatures.anatomy import Parts
from creatures.articulated_hand import finger_layout,add_articulated_hand
from creatures.motion import Pose
from creatures.grip_diagnostics import skin_local
from compile_asset import File

class M6(unittest.TestCase):
    def test_compare_and_export(self):
        j=json.loads((HERE/"jobs/scavenger_hands_refined.json").read_text())
        r=checked(j)
        data=compare(r)
        self.assertEqual(len(data["cases"]),6)
        out=Path(os.environ["M6_OUT"]).resolve() if "M6_OUT" in os.environ else None
        if out: out.mkdir(parents=True,exist_ok=True)
        for case in data["cases"]:
            f=case["hand"];s=-1 if f=="_r" else 1
            self.assertEqual(len(case["candidates"]),2)
            for c in case["candidates"]:
                self.assertEqual(c["gate"],c["distalContactDigits"]==5 and not c["overlaps"] and c["penetrationSamples"]==0)
                self.assertTrue(np.isfinite(c["worstGapMm"]))
            best=min(case["candidates"],key=lambda c:(not c["gate"],len(c["overlaps"]),c["penetrationSamples"],-c["distalContactDigits"],max(0,-c["worstGapMm"])))
            case["selected"]=best["method"] if best["gate"] else None
            if out:
                frame=Pose(r);parts=Parts(r);add_articulated_hand(parts,s,f)
                for finger,a in zip(finger_layout(r,s,f),best["parameters"]):
                    install(frame,r,finger,a["anglesDeg"],a["oppositionDeg"],s)
                # Bake candidate positions back into world coordinates in bind rig.
                # Static inspection asset only; no gameplay animation is installed.
                model=File(r);hand=r.j["hand"+f]
                for name in ("Digits","Claws"):
                    pts=[];faces=[];ws=[];offset=0
                    for p,t,w in parts.groups[name]:
                        q=skin_local(r,frame,p,w,"hand"+f)+hand
                        pts.append(q);faces.append(t+offset);ws.append(w);offset+=len(p)
                    model.mesh(name,parts.mats[name],np.vstack(pts),np.vstack(faces),weights=np.vstack(ws))
                model.save(out/("candidate_"+str(int(case["radiusMm"]))+f+".glb"))
            print("M6_CASE",json.dumps(dict(radiusMm=case["radiusMm"],hand=f,selected=case["selected"],
                candidates=[{k:c[k] for k in ("method","distalContactDigits","penetrationSamples","worstGapMm","gate")}|
                {"overlapPairs":sum(x["pairs"] for x in c["overlaps"]),"thumbOppositionDeg":c["parameters"][-1]["oppositionDeg"]}
                for c in case["candidates"]]),sort_keys=True),flush=True)
        if out:(out/"opposition_report.json").write_text(json.dumps(data,indent=2)+"\n")

if __name__=="__main__":unittest.main()
