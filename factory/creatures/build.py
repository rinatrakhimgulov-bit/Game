"""Compile standard Astra enemy packages using an independent creature skeleton."""

from jsonschema import Draft202012Validator
import numpy as np
from compile_asset import load, HERE, CATALOG, ensure, digest, write, File, external
from .anatomy import Rig, body, Parts, appendages, accessories
from .geometry import unwrap
from .materials import tissue, color, paint, PALETTE, cloth_maps
from .garments import fit_scavenger
from .surface_garments import fit_surface_rags
from .drape_garments import fit_drape
from .pose_garments import fit_pose_rags
from .surface_paint import surface_paint
from .unique_atlas import bake_skin
from .motion import bake
from .sculpt_profiles import withered_skull, carved_skull, shade_recesses


def checked(job):
    Draft202012Validator(load(HERE / "creatures/schema.json")).validate(job)
    id = job["id"]
    ensure(id not in CATALOG["enemies"] and id not in CATALOG["heroes"], "ID already installed")
    ensure(job["label"].strip() and job["brief"].strip(), "Empty brief")
    ensure(
        "library" not in job["animation"] or len(job["animation"]) == 1,
        "External clips cannot be rebaked",
    )
    if job.get("sculptPipeline") == "high_low_v1":
        ensure(job["materials"].get("atlasProfile") == "skin_unique_v1" and job["materials"].get("normalProfile") == "sculpt_transfer_v1", "High-low pipeline requires unique UV and sculpt normal bake")
    else:
        ensure(job["materials"].get("normalProfile") != "sculpt_transfer_v1", "Sculpt bake requires high-low pipeline")
    return Rig(job)


def compose(job, work, out, *, studio=None):
    r = checked(job)
    id = job["id"]
    credits = {}
    for k in job.get("references", []):
        external(k, credits)
    if studio:
        studio.extend(r)
    optional = list(accessories(r, job, credits))
    parts = Parts(r)
    volume = body(r)
    detail = dict(target=28000, step=0.0085) if r.sculpt_profile == "withered_skull_v2" else {}
    if r.surface_quality == "detail_v1":
        detail = dict(target=36000, step=.0085)
    high_low = job.get("sculptPipeline") == "high_low_v1"
    if high_low:
        detail = dict(target=90000, step=.0065)
    if studio:
        points, tri, weights = studio.sculpt(volume, r, detail)
    else:
        points, tri, weights = volume.sculpt(r, **detail)
    if job.get("studioSculpt"):
        from studio import apply_native_sculpt
        points, report = apply_native_sculpt(points, tri, r, job["studioSculpt"])
        write(out / "studio_sculpt_report.json", report)
    high_source = None
    if high_low:
        from .sculpt_transfer import reduce_sculpt
        import hashlib
        high_source = (points.copy(), tri.copy())
        np.savez_compressed(out / "high_sculpt.npz", p=points, t=tri, w=weights)
        points, tri, weights, report = reduce_sculpt(points, tri, weights)
        write(out / "sculpt_transfer_report.json", report)
        volume.stats.update(finalFaces=len(tri), highLow=report)
        if studio:
            studio.body_key = hashlib.sha256(points.astype("<f4").tobytes()+tri.astype("<u4").tobytes()+weights.astype("<f4").tobytes()).hexdigest()
    parts.add("Organic", "skin", points, tri, weights)
    appendages(parts)
    if r.hand_profile in ("articulated_v1","articulated_v2"):
        from .grip_diagnostics import inspect_job
        write(out / "grip_diagnostics.json", inspect_job(r, job["animation"]))
    if r.sculpt_profile == "withered_skull_v1":
        withered_skull(parts)
    elif r.sculpt_profile == "withered_skull_v2":
        carved_skull(parts)
    if job.get('fusionProfile') in ('rigid_jaw_v1', 'rigid_jaw_finish_v2'):
        ensure(r.sculpt_profile == 'withered_skull_v2', 'Jaw fusion requires carved skull profile')
        if job['fusionProfile'] == 'rigid_jaw_finish_v2':
            from .seam_finish import finish_group
            write(out / 'fusion_report.json', finish_group(parts, 'Mandible'))
        else:
            from .module_fusion import fuse_group
            write(out / 'fusion_report.json', fuse_group(parts, 'Mandible'))
    for name, mat, bind, points, data, ridge in optional:
        if ridge is None:
            parts.add(name, mat, points, data, bind)
        else:
            parts.curve(name, mat, bind, points, data, ridge=ridge)
    if r.garment_profile == "scavenger_rags_v1":
        fit_scavenger(parts)
    elif r.garment_profile == "scavenger_surface_v2":
        fit_surface_rags(parts)
    elif r.garment_profile == "scavenger_drape_v3":
        fit_drape(parts)
    elif r.garment_profile == "scavenger_posefit_v4":
        if studio:
            studio.garments(parts, fit_pose_rags)
        else:
            fit_pose_rags(parts, job["animation"])
    ensure(len(parts.groups) <= 42, "More than 42 mesh groups")
    maps = tissue(job, out, credits)
    fabric = cloth_maps(job, out) if r.garment_profile != "none" else {}
    actor = File(r)
    groups = {}
    surfaces = {}
    atlas_maps = {}
    (out / "modules").mkdir()
    for name in parts.groups:
        mat = parts.mats[name]
        ensure(mat in PALETTE, "Unknown material " + mat)
        alias = id + "_" + mat
        p, t, w = parts.mesh(name)
        src, faces, uv = unwrap(p, t)
        colors = paint(p, t, job, mat)
        if job["materials"].get("paintProfile") in ("anatomical_v1", "pigment_v2"):
            painted = surface_paint(p, job, r, mat)
            if painted is not None:
                colors = painted
        if name == "Organic" and r.sculpt_profile == "withered_skull_v2" and job["materials"].get("paintProfile") not in ("anatomical_v1", "pigment_v2"):
            colors = shade_recesses(colors, p, r)
        shade = color(job["materials"], mat)
        surfaces[alias] = {**(fabric if mat == "cloth" else maps), "tile": True} if mat not in ("glow", "cavity") else {}
        if name == "Organic" and job["materials"].get("atlasProfile") == "skin_unique_v1":
            def atlas_baker(p,t,job,r,out):
                return bake_skin(p,t,job,r,out,size=1024 if high_low else 2048,high_source=high_source)
            if studio:
                src, faces, uv, atlas_maps, atlas_report = studio.atlas(p, t, r, out, atlas_baker)
            else:
                src, faces, uv, atlas_maps, atlas_report = atlas_baker(p,t,job,r,out)
            alias = id + "_skin_atlas"
            surfaces[alias] = {**atlas_maps, "tile": False}
            # Atlas already contains absolute sRGB color, avoid double tinting.
            colors = None
            shade = np.ones(3)
            write(out / "atlas_report.json", atlas_report)
        single = File(r)
        for dest in [actor, single]:
            dest.mesh(
                name,
                alias,
                p,
                faces,
                source=src,
                uv=uv,
                weights=w,
                colors=colors,
                normal_mode="area_angle" if r.surface_quality == "detail_v1" else "area",
                rough=1.0 if alias == id + "_skin_atlas" else {"muscle": 0.54, "chitin": 0.48, "bone": 0.78, "cloth": 0.96}.get(mat, 0.84),
            )
            material = dest.doc["materials"][-1]
            material["pbrMetallicRoughness"]["baseColorFactor"] = [*shade, 1.0]
            if mat == "glow":
                material["emissiveFactor"] = shade.tolist()
            if name == "WingMembrane" or mat == "cloth":
                material["doubleSided"] = True
        keep = np.argsort(-w, axis=1)[:, :4]
        influences = np.unique(keep[np.take_along_axis(w, keep, axis=1) > 0])
        groups[name] = dict(material=alias, triangles=len(t), influences=[r.names[i] for i in influences])
        single.save(out / "modules" / (name + ".glb"))
    model = "assets/enemies/" + id + ".glb"
    motion = "assets/animations/" + id + "_motion.glb"
    actor.save(out / ("enemies_" + id + ".glb"))
    if job.get("portablePBR", False):
        from .pbr_export import embed_pbr
        report = embed_pbr(actor, surfaces, out)
        actor.save(out / ("preview_" + id + "_pbr.glb"))
        write(out / "portable_pbr_report.json", report)
    path = out / ("animations_" + id + "_motion.glb")
    library = job["animation"].get("library")
    if library:
        path.write_bytes(external(library, credits).read_bytes())
    else:
        bake(r, job["animation"], path)
    files = {}
    for dest in [model, motion, *maps.values(), *fabric.values(), *atlas_maps.values()]:
        name = dest[7:].replace("/", "_")
        files[dest] = {"file": name, "sha256": digest(out / name)}
    support = ["foot_r", "foot_l"] + (["hand_r", "hand_l"] if r.quad else [])
    spec = dict(
        model=model,
        motion=motion,
        rig="creature_v2",
        base=list(groups),
        label=job["label"],
        travel=0.42 if r.quad else 0.37,
        anatomy=dict(
            family=job["family"],
            support=support,
            strike="head" if r.quad else "hand_r",
            pace=job["animation"].get("pace", 1),
            arenaWidth=4.34 if r.quad else 3.55,
            center=0.66 if r.quad else 1.02,
            span=2.18 if r.quad else 2.56,
            width=2.78 if r.quad else 2.38,
        ),
    )
    write(out / "credits.json", credits)
    write(
        out / "modules.json",
        dict(groups=groups, modules=job["modules"], materials=surfaces, volume=volume.stats),
    )
    write(
        out / "rig.json",
        dict(
            **spec["anatomy"],
            units="m",
            chains=r.chains,
            joints=[
                dict(name=name, parent=r.parents[i], point=r.j[name].tolist())
                for i, name in enumerate(r.names)
            ]
        ),
    )
    package = dict(
        source="ISKAZHENIE Creature Factory v2 / " + id,
        license="Original parameterized project content. External inputs listed in credits.json",
        files=files,
        patch=dict(enemies={id: spec}, surfaces=surfaces),
    )
    return package, r, groups, volume.stats
