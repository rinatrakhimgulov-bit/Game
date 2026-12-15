"""W1 offline contract tests. Jobs and all candidate artifacts stay in temporary storage."""
from pathlib import Path
import tempfile
import sys
import unittest

import numpy as np
from jsonschema.exceptions import ValidationError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import workshop
from compile_asset import digest, load, Mesh, write
from creatures.motion import pose
from studio import anatomy
from studio.production import resolve, Studio, ROOT, human, creature
from studio.storage import Cache, verified


class Workshop(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.cache = Cache(self.root/"cache", "test")

    def build(self, request):
        return Studio(*resolve(request), self.cache)

    def test_strict_data(self):
        for name in ("../path", "A", "field;id", "field/1", "field\n"):
            with self.assertRaises(ValueError):
                workshop.valid(name)
        for raw in (dict(base="organ", branches=[{"at":"Root","part":"../test"}]),
                    dict(base="raider", mesh={"backend":"vtk"}),
                    dict(base="pack", script="ignored"),
                    dict(base="organ", mesh=dict(voxelMm=.001)),
                    dict(base="gravehound", fit={"Pants":"female"}),
                    dict(base="raider", patch={"id":"fake"}),
                    dict(base="gravehound", target="sentinel"),
                    dict(base="gravehound", patch={"shape":{"bad":1}})):
            with self.assertRaises((ValueError, ValidationError)):
                resolve(raw)

    def test_resolved_profiles(self):
        _, j = resolve(workshop.order_for("transfer"))
        self.assertEqual((j["family"],j["animation"],j["shape"]["hair"]),
                         ("human_female","unarmed","native"))
        self.assertEqual(j["equipment"], {})
        self.assertEqual(workshop.order_for("field")["base"], "raider")
        self.assertEqual(resolve({"base":"gravehound"})[1]["version"],2)

    def test_graph_and_motion(self):
        s = self.build(workshop.order_for("pack"))
        rig = creature.checked(s.job)
        before = len(rig.names)
        s.extend(rig)
        self.assertEqual(len(rig.names),before+8)
        self.assertEqual(rig.names[rig.parents[rig.names.index("feel_l_0")]], "neck")
        self.assertLess(rig.j["feel_r_2"][0],rig.j["feel_l_2"][0])
        base = pose(rig,"Guard",.5,s.job["animation"]).local["feel_l_1"]
        rig.edits.clear()
        normal = pose(rig,"Guard",.5,s.job["animation"]).local["feel_l_1"]
        self.assertGreater(np.linalg.norm(base-normal),.1)

    def test_reject_stale_bone_and_bad_phase(self):
        for change in ({"clip":"missing"},{"bone":"missing"},{"keys":[[0,0,0,0],[0,2,2,2]]}):
            order = workshop.order_for("pack")
            order["tracks"][0].update(change)
            s = self.build(order)
            with self.assertRaises(ValueError):
                s.extend(creature.checked(s.job))
        raw = workshop.order_for("pack")
        raw["branches"][0]["at"] = "feel_l_0"
        s = self.build(raw)
        with self.assertRaises(ValueError):
            s.extend(creature.checked(s.job))

    def test_cache_integrity_and_recovery(self):
        def generate(dest):
            write(dest/"mesh.json", {"ok":True})
        folder = self.cache.step("part", [1], generate)
        self.assertTrue(verified(folder, folder.name))
        self.cache.step("part", [1], self.fail)
        self.assertEqual(self.cache.events[-1]["state"],"hit")
        (folder/"mesh.json").write_text("truncated")
        self.assertFalse(verified(folder,folder.name))
        self.cache.step("part",[1],generate)
        self.assertEqual(self.cache.events[-1]["state"],"built")
        with self.assertRaises(RuntimeError):
            self.cache.step("next",[],lambda dest: (_ for _ in ()).throw(RuntimeError()))
        self.assertEqual(self.cache.events[-1]["state"],"failed")
        self.assertEqual(self.cache.step("part",[1],self.fail),folder)
        self.assertNotEqual(self.cache.step("part",[2],generate),folder)
        self.assertNotEqual(Cache(self.cache.base,"changed").step("part",[1],generate),folder)

    def test_volume_separation(self):
        raw = workshop.order_for("organ")
        raw["mesh"]["backend"] = "vtk"
        result = anatomy.independent(self.build(raw), self.root)
        self.assertEqual(result["volume"]["components"], 1)
        self.assertEqual(result["clips"],["Pulse"])
        raw["branches"].append(dict(name="bad",at="Root",start=[700,0,0],part="tendril"))
        with self.assertRaisesRegex(ValueError,"Disconnected"):
            anatomy.independent(self.build(raw), self.root)

    def test_mesh_reuse(self):
        raw = workshop.order_for("organ")
        raw["mesh"]["backend"] = "vtk"
        anatomy.independent(self.build(raw),self.root)
        a = digest(self.root/"organ.glb")
        raw["tracks"][0]["keys"][1][1] = -4
        anatomy.independent(self.build(raw),self.root)
        self.assertEqual(self.cache.events[-1]["state"],"hit")
        self.assertNotEqual(a,digest(self.root/"organ.glb"))
        raw["cuts"] = [dict(at="tendon_0",center=[68,46,-7],radii=[24,16,30])]
        r = anatomy.independent(self.build(raw),self.root)
        self.assertEqual(self.cache.events[-1]["state"],"built")
        self.assertEqual(r["volume"]["subtractiveCuts"],1)

    def test_original_compilers_identical(self):
        for name, compile in (("raider", human.compose), ("gravehound", creature.compose)):
            s = self.build(dict(base=name))
            control, actual, repeat = [self.root/(name+i) for i in ("control","actual","repeat")]
            for p in (control, actual, repeat):
                p.mkdir()
            pkg, *_ = compile(s.job,self.root,control)
            self.assertEqual(pkg["files"],s.assemble(actual)[0]["files"])
            s.assemble(repeat)
            self.assertEqual(self.cache.events[-1]["state"],"hit")
            for dest, rec in pkg["files"].items():
                self.assertEqual(rec["sha256"],digest(repeat/rec["file"]),dest)

    def test_clothes_and_texture(self):
        s = self.build(workshop.order_for("transfer"))
        pkg, rig, _, fit = s.assemble(self.root)
        self.assertEqual(rig.id, "female")
        self.assertEqual(list(sorted(fit)), ["Boots","Pants"])
        self.assertTrue(all(not row["warnings"] for row in fit.values()))
        self.assertEqual(len([v for v in pkg["files"] if "_cloth_" in v]),3)

    def test_edit_human_track(self):
        s = self.build(workshop.order_for("field"))
        pkg, ref, *_ = s.assemble(self.root)
        motion = pkg["patch"]["enemies"]["raider"]["motion"]
        self.assertEqual(motion, "assets/animations/raider_motion.glb")
        mesh = Mesh(self.root/pkg["files"][motion]["file"])
        self.assertEqual(len(mesh.doc["animations"]),26)
        with self.assertRaisesRegex(ValueError,"Brush"):
            anatomy.brush(np.array([[0,0,0]]),ref,
                          [dict(at="pelvis",radius=10,offset=[0,0,0],push=[50,0,0])])


if __name__ == "__main__":
    unittest.main()
