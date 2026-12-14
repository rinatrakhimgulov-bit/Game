"""QA of emitted GLBs. Sample the packaged Three mixer, not a second IK implementation."""

from itertools import combinations
import hashlib, json, subprocess
import numpy as np
from compile_asset import Mesh, ensure, ASTRA
from motion_report import Garment, ranges
from surface import poly, contacts, stats, Surface

LIMITS = {
    "triangles": 70000,
    "assetBytes": 12 * 1024**2,
    "textureEdge": 2048,
    "visibleFraction": 0.02,
    "pairFraction": 0.10,
}
# These are geometry review thresholds, not a claim about what the player can see.
POSES = {
    "Stand": 0,
    "Guard": 0,
    "High": 0.46,
    "Mid": 0.46,
    "Low": 0.46,
    "Walk": 0.25,
    "Block": 0,
    "Down": 1,
}


def shape_id(mesh, names):
    keys = []
    for name in names:
        _, a, t, _ = mesh.part(name)
        keys.append(
            hashlib.sha256(a["POSITION"].astype("<f4").tobytes() + t.astype("<u4").tobytes()).hexdigest()
        )
    return hashlib.sha256("".join(sorted(keys)).encode()).hexdigest()


def topology(mesh, spec, ref):
    counts = {}
    for name in spec["base"]:
        node, a, faces, mat = mesh.part(name)
        p = a["POSITION"]
        ensure(
            node.get("skin") == 0 and len(p) > 2 and np.max(np.abs(p)) < 4,
            "Invalid mesh or units " + name,
        )
        v = p[faces]
        areas = np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), axis=1)
        ensure(areas.max() > 1e-8, "Zero area part " + name)
        counts[name] = {
            "triangles": len(faces),
            "vertices": len(p),
            "degenerate": int((areas <= 1e-14).sum()),
        }
        if name == "Body":
            # Anatomical UV splits must retain identical weights and positions.
            ensure(np.array_equal(ref.faces, faces), "Body topology changed")
            _, ids, back = np.unique(ref.p.astype("f"), axis=0, return_index=True, return_inverse=True)
            for key in ["POSITION", "JOINTS_0", "WEIGHTS_0"]:
                ensure(np.array_equal(a[key][ids[back.ravel()]], a[key]), "Open seam " + key)
    return counts


def inspect(job, root, ref, package, fit, modules, report):
    id = job["id"]
    spec = package["patch"]["enemies"][id]
    model = Mesh(root / spec["model"])
    counts = topology(model, spec, ref)
    reasons = report["review"]
    for part, values in counts.items():
        if values["degenerate"]:
            reasons.append("Degenerate triangles " + part)
    report["geometry"] = shape_id(model, spec["base"])

    def instances():
        for key in ("heroes", "enemies"):
            from patterns import CATALOG

            for actor in CATALOG[key].values():
                data = Mesh(ASTRA / actor["model"])
                yield shape_id(data, actor["base"])

    if report["geometry"] in instances():
        reasons.append("Duplicate installed geometry")
    if "held" in spec:
        from patterns import CATALOG

        item = CATALOG["wardrobes"][CATALOG["heroes"][ref.id]["wardrobe"]]["weapon"][spec["held"]["item"]]
        prop = Mesh(root / item["prop"])
        for n in prop.doc["nodes"]:
            if "mesh" in n:
                _, a, t, _ = prop.part(n["name"])
                counts["prop/" + n["name"]] = dict(triangles=len(t), vertices=len(a["POSITION"]))
    triangles = sum(v["triangles"] for v in counts.values())
    size = sum((root / k).stat().st_size for k in package["files"])
    from PIL import Image

    textures = {}
    for k in package["files"]:
        if k.startswith("assets/textures/"):
            with Image.open(root / k) as img:
                textures[k] = list(img.size)
                if max(img.size) > LIMITS["textureEdge"]:
                    reasons.append("Texture too large " + k)
                img.verify()
    if triangles > LIMITS["triangles"] or size > LIMITS["assetBytes"]:
        reasons.append("Exceeds mobile asset budget")
    for name, metrics in fit.items():
        if metrics["warnings"]:
            reasons.append("Pattern needs adjustment " + name)
    report.update(
        parts=counts, triangles=triangles, assetBytes=size, textures=textures, limits=LIMITS, rig="mpfb55"
    )
    frames = json.loads(subprocess.check_output(["node", "tools/sample-rigs.mjs", id], cwd=root))
    blade = "held" in spec
    enabled = {k: v for k, v in frames.items() if k.endswith("Blade") == blade}
    ensure(len(enabled) >= 13, "Incomplete animation profile")
    report.update(clipCount=len(enabled), keys=sum(map(len, enabled.values())))
    if blade:
        digits = np.array([s["digits"] for clip in enabled.values() for s in clip])
        report["gripMm"] = {"min": digits.min(0).tolist(), "max": digits.max(0).tolist()}
        if digits.max() > 55:
            reasons.append("Grip requires inspection")
    else:
        report["gripMm"] = None
    # Intentionally attached biological growths are reported separately from clothes.
    attached = {m["node"] for m in modules.values() if m["binding"] == "retarget"}
    exclude = {"Eyes", "Brows", "Pony", "Lashes", "Undercut", "Crop", "Body"}
    garments = {n: Garment(model, n) for n in spec["base"] if n not in exclude}
    body = Garment(model, "Body")
    mask = np.zeros(len(body.faces), bool)
    for _, covers, start, size in ref.ranges:
        if set(covers) & set(spec["base"]):
            mask[start // 3 : (start + size) // 3] = True
    surface = Surface(body.pos[:, :3], body.faces)
    report["bind"] = {}
    for n, g in garments.items():
        if n in attached:
            continue
        probe = stats(surface, g.pos[:, :3], g.faces, 0.10)
        probe["crossingFaces"] = len(probe["crossingFaces"])
        report["bind"][n] = probe
        if (
            probe["belowSurface"] > max(2, len(g.pos) * 0.02)
            or probe["crossingFaces"] > len(g.faces) * 0.02
        ):
            reasons.append("Bind overlap " + n)
        if probe["gapMm"][1] > 130:
            reasons.append("Detached layer " + n)
    report["anatomicalAttachments"] = sorted(attached)
    report["poses"] = {}
    for role, phase in POSES.items():
        key = role + ("Blade" if blade else "")
        frame = min(enabled[key], key=lambda s: abs(s["phase"] - phase))
        rig = np.array(frame["matrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)[:, :3]
        skin = body.pose(rig)
        posed = {n: g.pose(rig) for n, g in garments.items()}
        rec = {"phase": frame["phase"], "skin": {}, "pairs": {}}
        for n, mesh in posed.items():
            hits = contacts(mesh, skin)
            visible = np.unique(hits[~mask[hits[:, 1]], 0])
            rec["skin"][n] = dict(
                total=len(np.unique(hits[:, 0])), unmasked=len(visible), faces=ranges(visible)
            )
            if n not in attached and len(visible) > max(
                3, len(garments[n].faces) * LIMITS["visibleFraction"]
            ):
                reasons.append(f"{key} skin contact {n}")
            if n in attached and not len(hits):
                reasons.append(f"{key} verify attachment {n}")
        for a, b in combinations(posed, 2):
            hits = contacts(posed[a], posed[b])
            if not len(hits):
                continue
            crossed = [len(np.unique(hits[:, i])) for i in [0, 1]]
            rec["pairs"][a + "/" + b] = crossed
            if (
                a not in attached
                and b not in attached
                and max(crossed[i] / len(garments[n].faces) for i, n in enumerate([a, b]))
                > LIMITS["pairFraction"]
            ):
                reasons.append(f"{key} layer contact {a}/{b}")
        report["poses"][key] = rec
