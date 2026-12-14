"""Motion QA for a new fitted part before catalog installation. Run from astra/."""

import argparse
import json
from pathlib import Path
import subprocess
import numpy as np
from motion_report import SCRIPT, Garment, Reference, Mesh, contacts, ranges, fingerprint


def load(ref, path, part):
    mesh = Mesh(path)
    node, a, _, _ = mesh.part(part)
    skin = mesh.doc["skins"][node["skin"]]
    bones = [mesh.doc["nodes"][i]["name"] for i in skin["joints"]]
    if bones != ref.names or not np.array_equal(
        mesh.get(skin["inverseBindMatrices"]), ref.get(ref.doc["skins"][0]["inverseBindMatrices"])
    ):
        raise ValueError(f"{part} requires the {ref.id} bind pose")
    weights = a["WEIGHTS_0"]
    joints = a["JOINTS_0"]
    if (
        joints.dtype.kind != "u"
        or joints.max() >= len(bones)
        or weights.min() < 0
        or not np.allclose(weights.sum(axis=1), 1, atol=0.0001)
    ):
        raise ValueError(f"{part} invalid weights or joints")
    return Garment(mesh, part)


def evaluate(ref, piece, others, coverage, clips):
    body = Garment(ref, "Body")
    mask = np.zeros(len(body.faces), bool)
    known = set()
    for _, covers, start, size in ref.ranges:
        known.update(covers)
        mask[start // 3 : (start + size) // 3] = bool(set(covers) & coverage)
    if coverage - known:
        raise ValueError(f"Unknown coverage groups {coverage-known}")
    frames = json.loads(subprocess.check_output(["node", SCRIPT, ref.id]))
    if set(clips) - frames.keys():
        raise ValueError("Unknown animation")
    result = {}
    for name in clips or frames.keys():
        samples = []
        for frame in frames[name]:
            rig = np.array(frame["matrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)[:, :3]
            garment = piece.pose(rig)
            hits = contacts(garment, body.pose(rig))
            record = {
                "phase": frame["phase"],
                "skin": ranges(hits[:, 0]),
                "unmasked": ranges(hits[~mask[hits[:, 1]], 0]),
                "layers": {},
            }
            for label, other in others.items():
                crossed = contacts(garment, other.pose(rig))
                if len(crossed):
                    record["layers"][label] = ranges(crossed[:, 0])
            samples.append(record)
        result[name] = samples
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("input", type=Path)
    cli.add_argument("--target", choices=["male", "female"], required=True)
    cli.add_argument("--part", required=True)
    cli.add_argument("--against", nargs=2, action="append", default=[], metavar=("GLB", "PART"))
    cli.add_argument("--covers", action="append", default=[], help="Existing cover mask to simulate")
    cli.add_argument("--clip", action="append", default=[])
    cli.add_argument("--out", type=Path, required=True)
    args = cli.parse_args()
    if args.out.suffix != ".json" or args.out.exists():
        cli.error("Choose a new JSON path")
    ref = Reference(args.target)
    piece = load(ref, args.input, args.part)
    others = {name: load(ref, path, name) for path, name in args.against}
    if len(others) != len(args.against):
        cli.error("Use unique mesh names")
    poses = evaluate(ref, piece, others, set(args.covers), args.clip)
    samples = [s for clip in poses.values() for s in clip]
    risks = sum(bool(s["skin"] or s["layers"]) for s in samples)
    unmasked = sum(bool(s["unmasked"]) for s in samples)
    data = dict(
        input=fingerprint(args.input),
        part=args.part,
        target=args.target,
        rig=ref.signature,
        coverage=args.covers,
        clips=poses,
        status="review" if risks else "samples-clear",
    )
    with args.out.open("x") as f:
        json.dump(data, f, indent=2)
    print(args.part, len(samples), "keys,", risks, "need review,", unmasked, "touch unmasked skin")
    if risks:
        raise SystemExit(2)
