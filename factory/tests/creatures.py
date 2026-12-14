"""Exercise both non-human contracts, data-only extensions and incompatible inputs."""

from pathlib import Path
import sys, unittest, tempfile
from unittest.mock import patch
import numpy as np
from jsonschema.exceptions import ValidationError

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import compile_asset as f
from creatures.build import checked
from creatures.anatomy import accessories, appendages, Parts
from creatures.motion import pose, ATTACK
from creatures.sculpt_profiles import withered_skull, carved_skull
from creatures.anatomy import body


def fixture(quad=False):
    return dict(
        id="fixture_creature",
        label="Fixture",
        brief="Contract test",
        version=2,
        family="grave_quadruped" if quad else "rift_biped",
        shape={},
        modules=[],
        materials={},
        animation={},
        seed=5,
    )


class Contracts(unittest.TestCase):
    def test_input(self):
        for config in [
            dict(shape={"tail": 30}),
            dict(shape={"wings": 1}),
            dict(family="alien"),
            dict(script="cmd"),
            dict(animation={"pace": 3}),
            dict(materials={"glow": "javascript"}),
        ]:
            with self.assertRaises(ValidationError):
                checked({**fixture(), **config})
        job = dict(fixture(True), modules=["split_tail"])
        with self.assertRaisesRegex(ValueError, "anchor"):
            list(accessories(checked(job), job, {}))

    def test_variable_rig_and_gait(self):
        for quad in (True, False):
            job = fixture(quad)
            a = checked(job)
            b = checked(dict(job, shape=dict(wings=True, digits=4, tail=5, asymmetry=0.18)))
            self.assertNotEqual(len(a.j), len(b.j))
            self.assertIn("tail_tip", b.names)
            pieces = Parts(b)
            appendages(pieces)
            self.assertIn("WingMembrane", pieces.groups)
            support = ["foot_r", "foot_l"] + (["hand_r", "hand_l"] if quad else [])
            for k in ATTACK:
                frame = pose(b, k, 0.46, {})
                for name in support:
                    np.testing.assert_allclose(frame.world(name)[0], b.j[name], atol=0.012)
            self.assertGreater(pose(b, "Walk", 0.25, {}).world("foot_l")[0][1], 0.13)

    def test_withered_profile_is_opt_in(self):
        normal = Parts(checked(fixture()))
        appendages(normal)
        custom = Parts(checked(dict(fixture(), sculptProfile="withered_skull_v1")))
        appendages(custom)
        withered_skull(custom)
        self.assertIn("Carapace", normal.groups)
        self.assertNotIn("Carapace", custom.groups)
        self.assertIn("SkullArch", custom.groups)
        self.assertIn("Mandible", custom.groups)
        self.assertIn("Claws", custom.groups)
        with self.assertRaisesRegex(ValueError, "requires biped"):
            checked(dict(fixture(True), sculptProfile="withered_skull_v1"))

    def test_carved_skull_profile(self):
        r = checked(dict(fixture(), sculptProfile="withered_skull_v2"))
        volume = body(r)
        self.assertEqual(len(volume.cuts), 5)
        self.assertEqual(len(body(checked(fixture())).cuts), 0)
        parts = Parts(r)
        appendages(parts)
        carved_skull(parts)
        for name in ("Orbit", "Eyes", "NasalCavity", "SkullArch", "SkullCheek"):
            self.assertNotIn(name, parts.groups)
        self.assertIn("Mandible", parts.groups)
        self.assertIn("Teeth", parts.groups)

    def test_scavenger_cloth_meshes(self):
        from creatures.garments import fit_scavenger
        r = checked(dict(fixture(), garmentProfile="scavenger_rags_v1"))
        parts = Parts(r)
        fit_scavenger(parts)
        self.assertEqual(set(parts.groups), {"ScavengerHood", "ScavengerMantle", "ScavengerLappets", "ScavengerBelt"})
        for name in parts.groups:
            p,t,w = parts.mesh(name)
            self.assertTrue(np.isfinite(p).all())
            self.assertTrue((np.linalg.norm(np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]),axis=1)>1e-10).all())
            np.testing.assert_allclose(w.sum(axis=1),1)
        with self.assertRaisesRegex(ValueError, "requires biped"):
            checked(dict(fixture(True), garmentProfile="scavenger_rags_v1"))

    def test_surface_patch_and_shell(self):
        from creatures.surface_garments import clip_patch, shell
        p=np.array([[0.,0.,0.],[1.,0.,0.],[1.,1.,0.],[0.,1.,0.]])
        t=np.array([[0,1,2],[0,2,3]])
        w=np.column_stack((1-p[:,0],p[:,0]))
        pp,tt,ww,nn=clip_patch(p,t,w,p[:,0]-.4)
        self.assertAlmostEqual(pp[:,0].min(),.4)
        np.testing.assert_allclose(ww[:,1],pp[:,0])
        q,f,weights=shell(pp,tt,ww,nn,.03)
        self.assertGreaterEqual(q[:,2].min(),.0299)
        np.testing.assert_allclose(weights.sum(axis=1),1)
        edges=np.sort(f[:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1)
        self.assertTrue((np.unique(edges,axis=0,return_counts=True)[1]==2).all())

    def test_anatomical_vertex_paint(self):
        from creatures.surface_paint import surface_paint, noise3
        job=fixture()
        r=checked(job)
        points=np.array([r.j["head"],r.j["foot_l"],r.j["head"],r.j["chest"]])
        first=surface_paint(points,job,r,"skin")
        np.testing.assert_array_equal(first,surface_paint(points,job,r,"skin"))
        np.testing.assert_array_equal(first[0],first[2])
        self.assertTrue(np.isfinite(first).all())
        self.assertTrue(((first>=0)&(first<=1)).all())
        self.assertFalse(np.array_equal(first[0],first[1]))
        self.assertFalse(np.array_equal(noise3(points,14,5),noise3(points,14,6)))

    def test_radial_envelope(self):
        from creatures.drape_garments import radial_sampler
        sampler=radial_sampler(np.array([[0.,0.,.2],[0.,0.,.25],[.3,.5,0.]]),np.zeros(3))
        self.assertAlmostEqual(sampler(0,0,.1),.25)
        self.assertAlmostEqual(sampler(3,0,.12),.12)

    def test_pose_fit_math(self):
        from creatures.pose_garments import top_four, blended, skin, limited, transforms
        r=checked(fixture())
        w=np.ones((2,len(r.names)))
        w=top_four(w)
        np.testing.assert_allclose(w.sum(axis=1),1)
        self.assertTrue((np.count_nonzero(w,axis=1)==4).all())
        rot,off=transforms(r,None)
        mat,shift=blended(w,rot,off)
        p=np.array([[.1,.2,.3],[.4,.5,.6]])
        np.testing.assert_allclose(skin(p,mat,shift),p)
        self.assertAlmostEqual(np.linalg.norm(limited(np.array([[3.,4.,0.]]),.05)),.05)

    def test_unique_atlas_contract(self):
        from creatures.unique_atlas import unwrap_unique, position_map, linear_to_srgb
        p=np.array([[0.,0.,0.],[1.,0.,0.],[1.,1.,0.],[0.,1.,0.]])
        t=np.array([[0,1,2],[0,2,3]])
        src,faces,uv,stats=unwrap_unique(p,t,256)
        self.assertEqual(len(faces),len(t))
        self.assertGreater(stats["charts"],0)
        _,valid,conflict=position_map(p[src],faces,uv*[1,-1]+[0,1],256)
        self.assertTrue(valid.any())
        self.assertFalse(conflict.any())
        np.testing.assert_allclose(linear_to_srgb(np.array([0.,1.])),[0.,1.])

    def test_atlas_retries_without_weakening_overlap_gate(self):
        from creatures.unique_atlas import checked_layout
        p=np.array([[0.,0.,0.],[1.,0.,0.],[0.,1.,0.],
                    [0.,0.,1.],[1.,0.,1.],[0.,1.,1.]])
        t=np.array([[0,1,2],[3,4,5]])
        bad=np.array([[.05,.05],[.45,.05],[.05,.85]]*2)
        good=bad.copy()
        good[3:,0]+=.5
        fake=lambda uv:(np.arange(6),t,uv,{"charts":2})
        with patch("creatures.unique_atlas.unwrap_unique",side_effect=[fake(bad),fake(good)]):
            _,_,_,stats,_,valid,conflict=checked_layout(p,t,128)
            self.assertEqual(len(stats["attempts"]),2)
            self.assertGreater(stats["attempts"][0]["conflicts"],0)
            self.assertEqual(stats["attempts"][1]["conflicts"],0)
            self.assertFalse(conflict.any())
            self.assertGreater(valid.mean(),.2)
        with patch("creatures.unique_atlas.unwrap_unique",return_value=fake(bad)):
            with self.assertRaisesRegex(ValueError,"No UV layout meets original gates"):
                checked_layout(p,t,128)


    def test_sparse_uv_repair_preserves_source_geometry(self):
        from creatures.unique_atlas import repair_sparse_conflicts, position_map
        uv=np.array([[[(x+.06)/20,(y+.06)/20],
                     [(x+.94)/20,(y+.06)/20],
                     [(x+.06)/20,(y+.94)/20]]
                    for y in range(20) for x in range(20)]).reshape(-1,2)
        p=np.column_stack([uv,np.repeat(np.arange(400)*.01,3)])
        faces=np.arange(len(p)).reshape(-1,3)
        src=np.arange(len(p))
        bad=uv.copy()
        bad[-3:]=bad[:3]
        found=set()
        _,_,conflict=position_map(p,faces,bad,512,found)
        self.assertTrue(conflict.any())
        self.assertEqual(found,{0,399})
        repaired=repair_sparse_conflicts(p,src,faces,bad,512)
        self.assertIsNotNone(repaired)
        rs,rf,ru,_,valid,conflict,ids=repaired
        np.testing.assert_array_equal(rs[rf],faces)
        self.assertFalse(conflict.any())
        self.assertGreater(valid.mean(),.2)
        self.assertEqual(ids,[0,399])
        self.assertTrue(((ru>=0)&(ru<=1)).all())
        crowded=bad.copy()
        crowded[-15:]=np.tile(bad[:3],(5,1))
        self.assertIsNone(repair_sparse_conflicts(p,src,faces,crowded,512))


    def test_bind_microrelief_normal_atlas(self):
        from creatures.normal_atlas import tangent_normal, bake_normal, source_normals
        from creatures.unique_atlas import position_map
        p=np.array([[0.,0.,0.],[1.,0.,0.],[1.,1.,0.],[0.,1.,0.]])
        faces=np.array([[0,1,2],[0,2,3]])
        uv=p[:,:2]*.8+.1
        n=source_normals(p,np.arange(len(p)),faces)
        np.testing.assert_allclose(n,np.tile([0.,0.,1.],(4,1)))
        gradient=np.array([[.2,.3,0.]])
        N=np.array([[0.,0.,1.]])
        U=np.array([[1.,0.,0.]])
        V=np.array([[0.,1.,0.]])
        a=tangent_normal(gradient,N,U,V)
        b=tangent_normal(gradient,N,U,-V)
        expected=np.array([[-.2,-.3,1.]])
        np.testing.assert_allclose(a,expected/np.linalg.norm(expected))
        np.testing.assert_allclose(b,a*[1,-1,1])
        np.testing.assert_allclose(tangent_normal(np.zeros_like(gradient),N,U,V),N)
        _,valid,conflict=position_map(p,faces,uv,32)
        self.assertFalse(conflict.any())
        pixels,stats=bake_normal(p,faces,uv,n,32,valid,913)
        self.assertEqual(stats["normalCovered"],int(valid.sum()))
        self.assertEqual(stats["normalDegenerateUV"],0)
        self.assertTrue(np.all(pixels[~valid]==[128,128,255]))
        self.assertGreater(stats["normalMaxAngleDeg"],0)
        self.assertLess(stats["normalMaxAngleDeg"],15)
        self.assertTrue(np.array_equal(pixels,bake_normal(p,faces,uv,n,32,valid,913)[0]))

    def test_new_part_from_external_glb(self):
        # Exercise the adapter without depending on an outside model provider.
        with tempfile.TemporaryDirectory() as d:
            base = Path(d)
            lib = base / "library"
            lib.mkdir()
            path = lib / "crest.glb"
            glb = f.File()
            from creatures.geometry import sweep

            p, t = sweep([[0, 0, 0], [0, 0.12, 0]], [0.05, 0.003])
            glb.mesh("Crest", "Bone", p, t)
            glb.save(path)
            f.write(
                lib / "inputs.json",
                {
                    "test_crest": {
                        "file": path.name,
                        "license": "Fixture",
                        "source": "test",
                        "sha256": f.digest(path),
                    }
                },
            )
            job = dict(fixture(), modules=["external_crest"])
            r = checked(job)
            (base / "creatures").mkdir()
            f.write(
                base / "creatures/modules.json",
                {
                    "external_crest": {
                        "families": [job["family"]],
                        "external": {
                            "anchor": "head",
                            "source": "test_crest",
                            "mesh": "Crest",
                            "material": "bone",
                            "bend": 0.05,
                        },
                    }
                },
            )
            credits = {}
            with patch.object(f, "HERE", base), patch("creatures.anatomy.HERE", base):
                (part,) = accessories(r, job, credits)
            self.assertIn("test_crest", credits)
            self.assertEqual(part[2], "head")
            self.assertGreater((part[3] - r.j["head"])[:, 2].max(), 0.049)
            self.assertEqual(len(part[4]), len(t))


if __name__ == "__main__":
    unittest.main()
