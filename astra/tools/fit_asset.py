"""Fit one authored GLB part to a reference figure, and report unmasked contacts."""

import argparse
import json
from pathlib import Path
import re
import sys
import numpy as np
from fitting import project_contact, transfer, skin_weights
from glb import File
from patterns import TABLE, RECIPES, Reference, Mesh
from surface import Surface, stats, poly, contacts


def add_mesh(out, name, a, t, material, pos, weights):
    uv = a.get("TEXCOORD_0")
    if uv is not None:
        uv = uv * [1, -1] + [0, 1]
    if not re.fullmatch(r"[a-zA-Z0-9_]+", name):
        raise ValueError(f"Invalid part name {name}")
    out.mesh(name, material["name"], pos, t, uv=uv, weights=weights, colors=a.get("COLOR_0"))
    out.doc["materials"][-1] = material


def adapt(src, dst, kind, points, faces):
    profile = json.loads(TABLE.read_text())
    for b in (src, dst):
        if b.signature != profile["sources"][b.id]:
            raise ValueError("Reference profile is stale")
    fit = profile["patterns"][kind]
    mode = fit["binding"]
    if mode == "socket":
        raise ValueError("Rigid hand props use the existing socket and import_asset.py")
    anchors = fit["bones"]
    bounds = fit["profiles"][src.id]["bounds"]
    if np.any((points < np.array(bounds[0]) - 0.05) | (points > np.array(bounds[1]) + 0.05)):
        raise ValueError("Source outside fit envelope. Check pattern, units and bind transforms.")
    if mode in ["rigid", "pair"]:
        bone_ids = np.argmin(
            np.linalg.norm(points[:, None] - np.array([src.j[n] for n in anchors]), axis=2), axis=1
        )
        if np.ptp(bone_ids[faces], axis=1).any():
            raise ValueError("Split paired rigid objects at the center line")
        pos = points + np.array([dst.j[n] - src.j[n] for n in anchors])[bone_ids]
        w = np.eye(len(dst.names))[[dst.names.index(anchors[i]) for i in bone_ids]]
    else:
        if mode == "drape":
            raise ValueError("A draped panel needs authored hem weights. Use the shoulder guide.")
        if not np.array_equal(src.part("Body")[1]["TEXCOORD_0"], dst.part("Body")[1]["TEXCOORD_0"]):
            raise ValueError("Reference topology mismatch")
        pos = transfer(src, dst, points, src.select(kind))
        full = Surface(dst.p, dst.faces, dst.normal)
        pos = project_contact(full, pos, faces, fit["minGap"] + 0.0004, fit["maxGap"] - 0.0004)
        w = skin_weights(Surface(dst.p, dst.faces[dst.select(kind)], dst.normal), pos, dst.w)
    return pos, w, fit


def report(dst, fit, points, faces, others):
    """Report contacts using the complete skin, independently of runtime masking."""
    measures = stats(Surface(dst.p, dst.faces, dst.normal), points, faces, fit["maxGap"] + 0.0005)
    warnings = []
    if measures["crossingFaces"] or measures["belowSurface"]:
        warnings.append("skin contact")
    if measures["aboveLimit"]:
        warnings.append("excess clearance")
    if measures["gapMm"][0] < fit["minGap"] * 1000 - 0.5:
        warnings.append("insufficient clearance")
    lo, hi = fit["profiles"][dst.id]["bounds"]
    if np.any((points < lo) | (points > hi)):
        warnings.append("outside profile")
    measures["otherContacts"] = {}
    for path, part in others:
        _, a, t, _ = Mesh(path).part(part)
        hits = contacts(poly(points, faces), poly(a["POSITION"], t))
        if len(hits):
            warnings.append("contact with " + part)
            measures["otherContacts"][part] = np.unique(hits[:, 0]).tolist()
    measures["warnings"] = warnings
    measures["status"] = "review" if warnings else "bind-pose-pass"
    return measures


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--part", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--source", choices=["male", "female"], required=True)
    parser.add_argument("--target", choices=["male", "female"], required=True)
    parser.add_argument("--pattern", choices=RECIPES, required=True)
    parser.add_argument("--against", nargs=2, action="append", default=[], metavar=("GLB", "PART"))
    parser.add_argument("--corrections", type=Path, help="JSON list of vertex displacements in mm")
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    sidecar = args.out.with_suffix(".json")
    if args.out.suffix != ".glb" or args.out.exists() or sidecar.exists():
        parser.error("Choose a new .glb and sidecar location")
    src, dst = Reference(args.source), Reference(args.target)
    _, a, faces, mat = Mesh(args.input).part(args.part)
    pos, weights, fit = adapt(src, dst, args.pattern, a["POSITION"].astype(float), faces)
    if args.corrections:
        for correction in json.loads(args.corrections.read_text()):
            ids = np.array(correction["vertices"])
            delta = np.array(correction["offsetMm"], dtype=float)
            if (
                ids.ndim != 1
                or ids.dtype.kind not in "iu"
                or (ids < 0).any()
                or (ids >= len(pos)).any()
                or delta.shape != (3,)
                or not np.isfinite(delta).all()
            ):
                raise ValueError("Invalid manual correction")
            pos[ids] += delta / 1000
    data = report(dst, fit, pos, faces, args.against)
    data.update(pattern=args.pattern, source=src.id, target=dst.id, node=args.name, body=dst.signature)
    out = File(dst)
    add_mesh(out, args.name, a, faces, mat, pos, weights)
    out.save(args.out.resolve())
    sidecar.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
    print(
        args.name,
        data["status"],
        data["gapMm"],
        "mm, crossing triangles",
        len(data["crossingFaces"]),
        data["warnings"],
    )
    if data["warnings"]:
        sys.exit(2)


if __name__ == "__main__":
    main()
