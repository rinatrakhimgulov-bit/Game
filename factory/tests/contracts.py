"""Production tests with real local inputs and no changes to the game or live job queue."""

from pathlib import Path
from unittest.mock import patch
import tempfile, sys, shutil, unittest
from jsonschema.exceptions import ValidationError

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import compile_asset as f
from quality import shape_id


class ContractTests(unittest.TestCase):
    def setUp(self):
        # Editable jobs can change or graduate to the live catalog independently.
        self.human = dict(
            version=1,
            id="test_fixture_cargo",
            label="Fixture",
            brief="Contract test",
            family="human_male",
            animation="unarmed",
            shape={},
            layers={"pants": True},
            equipment={},
            modules=[],
            materials={},
        )
        self.mutant = dict(self.human, family="humanoid_mutant", modules=["chitin"])

    def test_bad_jobs(self):
        for config in [
            dict(self.human, script="bad"),
            dict(self.human, family="quadruped"),
            dict(self.mutant, modules=[]),
            dict(self.human, modules=["crown"]),
            dict(self.human, shape={"build": 99}),
            dict(self.mutant, equipment={"armor": "aegisArmor"}),
        ]:
            with self.assertRaises((ValueError, ValidationError)):
                f.checked_job(config)

    def test_external_piece(self):
        # Exercise the external input contract with existing project GLB/texture fixtures.
        with tempfile.TemporaryDirectory() as d:
            base = Path(d)
            lib = base / "library"
            lib.mkdir()
            for filename in ["bridge.mjs", "schema.json"]:
                (base / filename).symlink_to(HERE / filename)
            for name in ["families.json"]:
                shutil.copyfile(HERE / "library" / name, lib / name)
            modules = {
                "cargo": {
                    "node": "Pants",
                    "mesh": "Pants",
                    "type": "clothing",
                    "families": ["human_female"],
                    "source": "cloth",
                    "sourceBody": "male",
                    "binding": "fit",
                    "pattern": "pants",
                    "replace": True,
                    "anchor": "pelvis",
                    "conflicts": [],
                }
            }
            f.write(lib / "modules.json", modules)
            inputs = {}
            for key, source in [("cloth", "characters/male.glb"), ("swatch", "textures/malepants.webp")]:
                target = lib / Path(source).name
                shutil.copyfile(f.ASTRA / "assets" / source, target)
                inputs[key] = dict(
                    file=target.name, source=source, license="Internal fixture", sha256=f.digest(target)
                )
            f.write(lib / "inputs.json", inputs)
            job = dict(
                self.human,
                family="human_female",
                shape={},
                modules=["cargo"],
                materials={"Pants": {"texture": "swatch", "projection": "Weave"}},
            )
            with patch.object(f, "HERE", base):
                out = base / "out"
                out.mkdir()
                pkg, rig, _, fit = f.compose(job, base, out)
                self.assertEqual(rig.id, "female")
                self.assertEqual(fit["Pants"]["status"], "bind-pose-pass")
                self.assertIn("assets/textures/test_fixture_cargo_swatch.webp", pkg["files"])
                mesh = f.Mesh(out / "enemies_test_fixture_cargo.glb")
                part = f.Mesh(out / "modules/Pants.glb")
                self.assertEqual(shape_id(mesh, ["Pants"]), shape_id(part, ["Pants"]))
                self.assertEqual(len(part.part("Pants")[2]), 1568)
                (lib / "male.glb").write_bytes(b"modified")
                with self.assertRaises(ValueError):
                    f.external("cloth", {})
                inputs["cloth"]["file"] = "../schema.json"
                f.write(lib / "inputs.json", inputs)
                with self.assertRaises(ValueError):
                    f.external("cloth", {})


if __name__ == "__main__":
    unittest.main()
