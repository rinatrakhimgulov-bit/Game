"""Measure the exported skin under the real Three.js mixer. All distances in metres."""

import json, subprocess
import numpy as np
from PIL import Image
from compile_asset import Mesh, ensure
from quality import LIMITS, shape_id, topology
from surface import poly, contacts
from .motion import ROLES


def inspect(job, root, r, package, volume, modules, report):
    id = job["id"]
    spec = package["patch"]["enemies"][id]
    model = Mesh(root / spec["model"])
    flags = report["review"]
    groups = topology(model, spec, r)
    tris = sum(data["triangles"] for data in groups.values())
    size = sum((root / k).stat().st_size for k in package["files"])
    ensure(tris <= LIMITS["triangles"] and size <= LIMITS["assetBytes"], "Exceeds mobile asset budget")
    textures = {}
    for path in package["files"]:
        if path.startswith("assets/textures/"):
            with Image.open(root / path) as img:
                textures[path] = list(img.size)
                ensure(max(img.size) <= LIMITS["textureEdge"], "Oversize map")
                img.verify()
    ensure(not any(v["degenerate"] for v in groups.values()), "Degenerate triangles")
    skin = model.doc["skins"][0]
    ensure([model.doc["nodes"][i]["name"] for i in skin["joints"]] == r.names, "Joint order")
    ibm = model.get(skin["inverseBindMatrices"]).reshape(-1, 4, 4)
    ensure(np.allclose(-ibm[:, 3, :3], r.heads), "Bind mismatch")
    command = ["node", "tools/sample-rigs.mjs", id]
    if job["animation"].get("downLift", 0):
        command.append("--dense-down")
    frames = json.loads(subprocess.check_output(command, cwd=root))
    ensure(set(ROLES) == frames.keys(), "Expected all 13 role names")
    vertices = []
    weights = []
    indices = []
    spans = {}
    faces = {}
    start = 0
    for name in spec["base"]:
        _, a, t, _ = model.part(name)
        p = a["POSITION"]
        # UV split copies must travel together. Test the final serialized weights.
        if name == "Organic":
            _, first, back = np.unique(p, axis=0, return_index=True, return_inverse=True)
            for key in ["WEIGHTS_0", "JOINTS_0", "NORMAL"]:
                ensure(np.array_equal(a[key][first[back.ravel()]], a[key]), "Open seam " + key)
        spans[name] = slice(start, start + len(p))
        faces[name] = t
        start += len(p)
        vertices.append(p)
        weights.append(a["WEIGHTS_0"])
        indices.append(a["JOINTS_0"])
    w = np.vstack(weights)
    ids = np.vstack(indices)
    p = np.column_stack([np.vstack(vertices), np.ones(len(w))])
    test_keys = {
        "Stand": 0,
        "Guard": 0.25,
        "High": 0.46,
        "Mid": 0.46,
        "Low": 0.46,
        "Walk": 0.25,
        "Down": 1,
        "Recoil": 0.5,
    }
    stats = {}
    sids = [r.names.index(k) for k in spec["anatomy"]["support"]]
    report.update(
        rig=spec["rig"],
        family=job["family"],
        bones=len(r.names),
        parts=groups,
        triangles=tris,
        assetBytes=size,
        textures=textures,
        geometry=shape_id(model, spec["base"]),
        clipCount=len(frames),
        keys=sum(map(len, frames.values())),
        volume=volume,
        poses=stats,
        limits=LIMITS,
    )
    for role, sequence in frames.items():
        check = min(sequence, key=lambda f: abs(f["phase"] - test_keys.get(role, 0)))
        gaps = []
        sink = []
        floor = []
        rec = stats[role] = {}
        for frame in sequence:
            rig = np.array(frame["matrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)[:, :3]
            y = np.einsum("ni,nij,nj->n", w, rig[ids, 1, :], p)
            ensure(np.isfinite(y).all(), "Non-finite pose")
            floor.append(float(np.min(y)))
            support = (rig[sids] @ np.column_stack([r.heads[sids], np.ones(len(sids))])[:, :, None])[
                :, :, 0
            ]
            diffs = support - r.heads[sids]
            if role in ["Walk", "Advance"]:
                gaps.append(abs(diffs[:, 1]).min())
            elif role == "Down":
                gaps.append(abs(diffs[:, 1]).max())
            else:
                gaps.append(np.linalg.norm(diffs, axis=1).max())
            sink.append(min(diffs[:, 1]))
            if frame is check and role in test_keys:
                pose = np.einsum("ni,nikj,nj->nk", w, rig[ids], p)
                rec.update(
                    phase=frame["phase"], bounds=np.array([pose.min(0), pose.max(0)]).round(4).tolist()
                )
                organic = poly(pose[spans["Organic"]], faces["Organic"])
                rec["contactTriangles"] = {}
                cloth = [name for name in spans if modules[name]["material"].endswith("_cloth")]
                for name in ["Claws", "Teeth", "Ribs", "Tail", "WingSpars", *cloth]:
                    if name in spans:
                        hits = contacts(poly(pose[spans[name]], faces[name]), organic)
                        rec["contactTriangles"][name] = len(np.unique(hits[:, 0]))
                        if name in cloth and rec["contactTriangles"][name] > max(3, len(faces[name])*.02):
                            flags.append(f"{role} clothing contact {name}")
        rec.update(
            maxPlantDriftMm=round(1000 * max(gaps), 2),
            minPadOffsetMm=round(1000 * min(sink), 2),
            floorRangeMm=[round(min(floor) * 1000, 2), round(max(floor) * 1000, 2)],
        )
        if max(gaps) > 0.018 or min(sink) < -0.018:
            flags.append(role + " planted joints")
        if min(floor) < -0.022 or max(floor) > 0.027:
            flags.append(role + " ground clearance")
