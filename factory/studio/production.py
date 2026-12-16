"""Offline adapters for the two existing compilers. No edits to the live catalog."""
from copy import deepcopy
from pathlib import Path
import shutil
import tempfile
import numpy as np
from jsonschema import Draft202012Validator

import run
import compile_asset as human
from compile_asset import HERE, ASTRA, Reference, ensure, load, write, digest
from creatures import build as creature
from creatures.geometry import Parts
from . import anatomy, dcc
from .storage import key

ROOT = HERE / "studio"


def merge(dest, changes):
    for name, value in changes.items():
        if value is None:
            dest.pop(name, None)
        elif isinstance(value, dict) and isinstance(dest.get(name), dict):
            merge(dest[name], value)
        else:
            dest[name] = deepcopy(value)
    return dest


def resolve(raw):
    """Expand library references first. Both versions then use their own validators."""
    order = deepcopy(raw)
    schema = Draft202012Validator(load(ROOT / "order.schema.json"))
    schema.validate(order)
    for branch in order.get("branches", []):
        if "part" in branch:
            branch["path"] = load(ROOT / "parts" / (branch.pop("part") + ".json"))
    schema.validate(order)
    if order["base"] == "organ":
        ensure(not {"target", "patch", "fit", "fabric"} & order.keys(), "No game target on a standalone part")
        return order, None
    patch = order.get("patch", {})
    ensure(not {"version", "id"} & patch.keys(), "Use target for the R12 ID")
    job = merge(load(HERE / "jobs" / (order["base"] + ".json")), patch)
    if "target" in order:
        job["id"] = order["target"]
    if job["version"] == 2:
        ensure(not {"fit", "fabric"} & order.keys(), "Use garmentProfile and materials on v2")
        creature.checked(job)
        ensure(not ("library" in job["animation"] and (order.get("tracks") or order.get("branches"))),
               "Use generated motion for custom joints and corrections")
    else:
        ensure(not {"mesh", "branches", "muscles", "cuts"} & order.keys(),
               "Keep MPFB topology. Use brush or a compatible Human module")
        if "animation" not in patch:
            job["animation"] = "blade" if job["equipment"].get("weapon") else "unarmed"
        if job["family"] == "human_female" and job["shape"].get("hair") == "short":
            ensure("hair" not in patch.get("shape", {}), "Use native or shaved for this female base")
            job["shape"]["hair"] = "native"
        human.checked_job(job)
    # Normalize the full order before hashing. Never cache non-finite inputs.
    key([job, order])
    return order, job


def copy_products(source, dest):
    for path in source.iterdir():
        if path.name in ("seal.json", "assembly.json"):
            continue
        if path.is_dir():
            shutil.copytree(path, dest / path.name)
        else:
            shutil.copyfile(path, dest / path.name)


class Studio:
    def __init__(self, order, job, cache):
        self.order, self.job, self.cache = order, job, cache
        self.signature = [job, order]

    def human_fit(self, parts, ref, fit, replaced):
        from creatures.materials import cloth_maps
        for name, sex in self.order.get("fit", {}).items():
            ensure(name in parts and name not in replaced, "Layer missing or replaced: " + name)
            source = Reference(sex)
            node, a, faces, mat = source.part(name)

            def compute(work):
                p, w, profile = human.adapt(source, ref, name.lower(), a["POSITION"].astype(float), faces)
                np.savez(work/"panel.npz", p=p, w=w)
                write(work/"fit.json", human.fit_report(ref, profile, p, faces, []))

            folder = self.cache.step("transfer", [sex, ref.id, name], compute)
            with np.load(folder/"panel.npz", allow_pickle=False) as data:
                parts[name] = (data["p"], a, faces, data["w"], deepcopy(mat), node.get("extras"))
            fit[name] = load(folder/"fit.json")
        fabric = self.order.get("fabric")
        if not fabric:
            return {}
        ensure(set(fabric["parts"]) <= parts.keys(), "Fabric needs visible garments")
        def weave(work):
            maps = cloth_maps(dict(id=self.job["id"], seed=fabric["seed"]), work)
            write(work/"maps.json", maps)
        folder = self.cache.step("weave", [self.job["id"], fabric["seed"]], weave)
        return {name: (folder, load(folder/"maps.json")) for name in fabric["parts"]}

    def human_shape(self, xyz, pieces, rig):
        if not self.order.get("brush"):
            return xyz
        after = anatomy.brush(xyz, rig, self.order["brush"])
        offset = 0
        for positions, _, tri, *_ in pieces.values():
            anatomy.check_shape(xyz, after, tri.astype(int) + offset)
            offset += len(positions)
        return after

    def extend(self, rig):
        anatomy.attach(rig, self.order)

    def sculpt(self, volume, rig, detail):
        opts = self.order.get("mesh", {})
        step = opts.get("voxelMm", 1000 * detail.get("step", .011)) / 1000
        target = opts.get("triangles", detail.get("target", 22000))
        backend = opts.get("backend", "vtk")
        anatomy.sculpt_fields(volume, rig, self.order, step)
        # Exact muscle fields, cuts and rig determine the bind surface, independent of palette.
        spec = [rig.names, rig.heads.tolist(), step, target, backend,
                [[n, c.tolist(), f.tolist(), s, e.tolist(), k] for n,c,f,s,e,k in volume.forms],
                [[c.tolist(), r.tolist(), k] for c,r,k in volume.cuts], self.order.get("brush")]

        def compute(work):
            def remesh(mesh, voxel):
                return dcc.remesh(mesh, voxel, "quad" if backend == "quad" else "vdb", target, work)
            p, t, w = volume.sculpt(rig, target, step, remesh if backend != "vtk" else None)
            if self.order.get("brush"):
                moved = anatomy.brush(p, rig, self.order["brush"])
                anatomy.check_shape(p, moved, t)
                p = moved
            ensure(np.isfinite(w).all() and (w.sum(1) > 0).all(), "Invalid weights")
            for name, *_ in rig.growth:
                index = rig.names.index(name)
                ensure(w[:, index].max() > .05 and np.any(np.argsort(-w, axis=1)[:, :4] == index),
                       "No effective influence for " + name)
            np.savez(work/"body.npz", p=p, t=t, w=w)
            write(work/"volume.json", volume.stats)

        folder = self.cache.step("body", spec, compute)
        self.body_key = folder.name
        self.sculpt_source = folder
        volume.stats = load(folder/"volume.json")
        with np.load(folder/"body.npz", allow_pickle=False) as data:
            return data["p"], data["t"], data["w"]

    def garments(self, parts, fit):
        # The pose fitter uses the skinned Organic, rig and animation, not textures.
        def compute(work):
            isolated = Parts(parts.rig)
            isolated.add("Organic", "skin", *parts.mesh("Organic"))
            fit(isolated, self.job["animation"])
            names = [name for name in isolated.groups if name != "Organic"]
            for name in names:
                np.savez(work/(name+".npz"), *isolated.mesh(name))
            write(work/"panels.json", names)
        deps = [self.body_key, self.job["animation"], self.job["shape"], self.job["family"],
                self.job.get("handProfile"), self.job.get("garmentProfile"), self.order.get("tracks")]
        folder = self.cache.step("fit", deps, compute)
        for name in load(folder/"panels.json"):
            ensure(name.isidentifier() and name not in parts.groups, "Duplicate garment " + name)
            with np.load(folder/(name+".npz"), allow_pickle=False) as data:
                parts.add(name, "cloth", data["arr_0"], data["arr_1"], data["arr_2"])

    def atlas(self, p, t, rig, dest, bake):
        def compute(work):
            src, faces, uv, maps, stats = bake(p, t, self.job, rig, work)
            np.savez(work/"uv.npz", src=src, faces=faces, uv=uv)
            write(work/"maps.json", dict(maps=maps, stats=stats))
        # Only the skin tint / normal mode, seed and bind coordinates enter bake_skin.
        materials = self.job["materials"]
        deps = [self.body_key, self.job["id"], materials.get("skin"), materials.get("normalProfile"),
                materials.get("paintProfile"), self.job.get("surfaceQuality"), self.job.get("sculptPipeline"),
                self.job["seed"], rig.heads.tolist()]
        folder = self.cache.step("atlas", deps, compute)
        data = load(folder/"maps.json")
        for path in folder.glob("*.webp"):
            shutil.copyfile(path, dest / path.name)
        with np.load(folder/"uv.npz", allow_pickle=False) as uv:
            return uv["src"], uv["faces"], uv["uv"], data["maps"], data["stats"]

    def assemble(self, dest):
        job = self.job
        is_creature = job["version"] == 2
        compiler = creature.compose if is_creature else human.compose

        def compute(work):
            with tempfile.TemporaryDirectory() as scratch:
                package, ref, modules, fit = compiler(job, Path(scratch), work, studio=self)
            if not is_creature and self.order.get("tracks"):
                spec = package["patch"]["enemies"][job["id"]]
                old = spec["motion"]
                new = "assets/animations/" + job["id"] + "_motion.glb"
                path = work / Path(new).relative_to("assets").as_posix().replace("/", "_")
                anatomy.edit_human_motion(ASTRA / old, path, self.order, ref)
                (work / package["files"].pop(old)["file"]).unlink()
                spec["motion"] = new
                package["files"][new] = dict(file=path.name, sha256=digest(path))
            if is_creature:
                self.editor_files(work)
            write(work/"assembly.json", dict(package=package, modules=modules, fit=fit))

        folder = self.cache.step("package", self.signature, compute)
        copy_products(folder, dest)
        meta = load(folder/"assembly.json")
        if is_creature:
            ref = creature.checked(job)
            self.extend(ref)
        else:
            family, _ = human.checked_job(job)
            ref = Reference(family["body"])
        return meta["package"], ref, meta["modules"], meta["fit"]

    def editor_files(self, folder):
        for name in ("retopology.json", "retopo.blend"):
            path = self.sculpt_source / name
            if path.exists():
                shutil.copyfile(path, folder / name)

    def produce(self, dest, proof):
        write(dest/"order.json", self.order)
        if self.job is None:
            report = anatomy.independent(self, dest)
            self.editor_files(dest)
        else:
            report = dict(id=self.job["id"], status="blocked", review=[],
                          catalog=digest(ASTRA/"assets/catalog.json"))
            run.build(self.job, dest, report, assembled=self.assemble(dest), render=proof)
            # M9's sampled cloth contacts and palm probe do not constitute release approval.
            if self.job.get("garmentProfile", "none") != "none":
                report["review"].append("Clothing transitions need inspection")
            if (dest/"grip_diagnostics.json").exists():
                diagnostics = load(dest/"grip_diagnostics.json")
                if diagnostics["penetratingPoses"] or diagnostics["intersectingPoses"]:
                    report["review"].append("Virtual contact probe needs inspection")
            if report["review"]:
                report["status"] = "manual_review"
        write(dest/"report.json", report)
