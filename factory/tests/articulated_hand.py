"""M3 tests: actual modular hands, 2–5 digits, bind and animated poses."""
from pathlib import Path
import sys,unittest,json,os
import numpy as np
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from creatures.build import checked
from creatures.anatomy import Parts,appendages,SIDES
from creatures.articulated_hand import finger_layout,add_articulated_hand
from creatures.motion import pose,ROLES,bake
from creatures.geometry import topology
from compile_asset import File

def job_for(n=4):
    j=json.loads((HERE/"jobs/scavenger.json").read_text())
    j["shape"]["digits"]=n
    j["handProfile"]="articulated_v1"
    return j

class Hands(unittest.TestCase):
    def test_modular_rig_and_weights(self):
        for count in range(2,6):
            r=checked(job_for(count));parts=Parts(r)
            for s,f in SIDES: add_articulated_hand(parts,s,f)
            self.assertEqual(len(parts.groups["Digits"]),2*(count+1))
            self.assertEqual(len(parts.groups["Claws"]),2*count)
            for p,t,w in parts.groups["Digits"]:
                np.testing.assert_allclose(w.sum(1),1.,atol=1e-10)
                self.assertGreaterEqual(w.min(),0)
                self.assertLessEqual(np.count_nonzero(w>1e-8,axis=1).max(),4)
                self.assertEqual(topology(p,t),dict(boundary=0,nonManifold=0,components=1))
            for s,f in SIDES:
                for finger in finger_layout(r,s,f):
                    for a,b in zip(finger["names"],finger["names"][1:]):
                        self.assertEqual(r.parents[r.names.index(b)],r.names.index(a))
            print("digits_per_hand",count,"bones",len(r.names),flush=True)

    def test_motion_bends_independent_phalanges(self):
        r=checked(job_for())
        for role in ROLES:
            for phase in (0.,.46,1.):
                frame=pose(r,role,phase,{})
                for s,f in SIDES:
                    for finger in finger_layout(r,s,f):
                        for a,b in zip(finger["names"],finger["names"][1:]):
                            d=np.linalg.norm(frame.world(b)[0]-frame.world(a)[0])
                            np.testing.assert_allclose(d,np.linalg.norm(r.j[b]-r.j[a]),atol=1e-9)
                            self.assertTrue(np.isfinite(frame.world(b)[1]).all())
        guard=pose(r,"Guard",.25,{})
        stand=pose(r,"Stand",.25,{})
        for s,f in SIDES:
            mid="talon0_mid"+f
            self.assertFalse(np.allclose(guard.local[mid],stand.local[mid]))
            self.assertFalse(np.allclose(guard.local[mid],np.eye(3)))

    def test_export_real_hand_models(self):
        j=job_for()
        r=checked(j);parts=Parts(r);appendages(parts)
        names=["Digits","Claws"]
        if "HAND_OUT" in os.environ:
            out=Path(os.environ["HAND_OUT"]).resolve();out.mkdir(parents=True,exist_ok=True)
            file=File(r)
            for name in names:
                p,t,w=parts.mesh(name)
                file.mesh(name,parts.mats[name],p,t,weights=w)
            file.save(out/"articulated_digits_and_claws.glb")
            bake(r,j["animation"],out/"articulated_motion.glb")
        print("articulated group triangles",[(name,len(parts.mesh(name)[1])) for name in names],flush=True)

    def test_baseline_and_quadruped_gate(self):
        j=job_for();j.pop("handProfile")
        r=checked(j)
        self.assertNotIn("talon0_mid_l",r.names)
        j=job_for();j["family"]="grave_quadruped"
        with self.assertRaisesRegex(ValueError,"require biped"): checked(j)

if __name__=="__main__":
    unittest.main()
