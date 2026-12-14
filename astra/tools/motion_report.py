"""Sample actual Three.js bone transforms. Classify triangle contacts in each authored pose."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import numpy as np
from patterns import ROOT, Mesh, Reference
from surface import poly, contacts

SCRIPT = Path(__file__).with_name("sample-rigs.mjs")
OUT = ROOT / "equipment/motion_report.json"
BASE = ("Pants", "Shirt", "Boots", "Belt", "BaseTop", "BaseShorts")
KIT = ("Hauberk", "Webbing", "Greaves", "Cuffs", "Treads", "Gloves")
PAIRS = [
    ("Shirt", "Pants"),
    ("Belt", "Pants"),
    ("Boots", "Pants"),
    ("BaseTop", "BaseShorts"),
    ("Pants", "BaseTop"),
    ("Shirt", "BaseShorts"),
    ("Shirt", "Hauberk"),
    ("Greaves", "Pants"),
    ("Treads", "Pants"),
    ("Gloves", "Cuffs"),
]


def fingerprint(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def ranges(ids):
    if not len(ids):
        return ""
    a = np.unique(ids)
    i = np.r_[0, np.flatnonzero(np.diff(a) > 1) + 1, len(a)]
    return ",".join(f"{a[left]}:{right-left}" for left, right in zip(i, i[1:]))


class Garment:
    def __init__(self, file, name):
        _, a, self.faces, _ = file.part(name)
        self.pos = np.column_stack([a["POSITION"], np.ones(len(a["POSITION"]))])
        self.weights = a["WEIGHTS_0"].astype(float)
        self.ids = a["JOINTS_0"]

    def pose(self, rig):
        transforms = np.einsum("ij,ijkl->ikl", self.weights, rig[self.ids])
        p = np.einsum("ijk,ik->ij", transforms, self.pos)
        return poly(p, self.faces)


def diagnose(sex, quick=False, reuse=None):
    ref = Reference(sex)
    kitpath = ROOT / "equipment" / (sex + ".glb")
    kit = Mesh(kitpath)
    parts = {
        name: Garment(ref if name in BASE or name == "Body" else kit, name)
        for name in ("Body", *BASE, *KIT)
    }
    frames = json.loads(subprocess.check_output(["node", SCRIPT, sex]))
    data = {
        "rig": ref.signature,
        "kit": fingerprint(kitpath),
        "motion": fingerprint(ROOT / "animations" / (sex + ".glb")),
        "pieces": [*BASE, *KIT],
        "clips": {},
    }
    if reuse:
        old = json.loads((reuse / "assets/equipment/motion_report.json").read_text())[sex]
        original = reuse / "assets/animations" / (sex + ".glb")
        if (
            old["rig"] != data["rig"]
            or old["kit"] != data["kit"]
            or old["motion"] != fingerprint(original)
            or old["pieces"] != data["pieces"]
            or fingerprint(reuse / "assets/characters" / (sex + ".glb")) != data["rig"]
        ):
            raise ValueError("Reuse requires the same body, equipment and matching previous report")
        prior = json.loads(subprocess.check_output(["node", SCRIPT, sex], cwd=reuse))
        # Reuse only results for numerically identical poses (all 55 skin
        # matrices, time and grip measurements, compared key by key).
        cache = {
            json.dumps(frame): sample
            for clip, keys in prior.items()
            for frame, sample in zip(keys, old["clips"][clip], strict=True)
        }
    else:
        cache = {}
    for clip, samples in frames.items():
        if quick and clip not in ("Stand", "MidBlade", "LowBlade", "Down"):
            continue
        output = []
        for frame in samples:
            retained = cache.get(json.dumps(frame))
            if retained:
                output.append(retained)
                continue
            rig = np.array(frame["matrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)[:, :3]
            meshes = {k: piece.pose(rig) for k, piece in parts.items()}
            body = meshes.pop("Body")
            hits = {}
            for name, mesh in meshes.items():
                crossed = contacts(mesh, body)
                if len(crossed):
                    hits[name] = ranges(crossed[:, 0])
            pairs = {}
            for a, b in PAIRS:
                crossed = contacts(meshes[a], meshes[b])
                if len(crossed):
                    pairs[a + "/" + b] = [ranges(crossed[:, 0]), ranges(crossed[:, 1])]
            entry = dict(phase=frame["phase"], body=hits, pairs=pairs)
            if "digits" in frame:
                entry["digits"] = frame["digits"]
            output.append(entry)
        data["clips"][clip] = output
        print(
            sex,
            clip,
            len(output),
            "keys",
            ",".join(sorted(set(k for sample in output for k in sample["body"]))),
            flush=True,
        )
    return data


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out", type=Path, default=OUT)
    cli.add_argument("--quick", action="store_true")
    cli.add_argument(
        "--reuse",
        type=Path,
        help="Previous astra/ tree with unchanged body, equipment and collision rules",
    )
    cli.add_argument("--jobs", type=int, choices=[1, 2], default=1)
    args = cli.parse_args()
    if args.quick and args.out == OUT:
        cli.error("Set --out for a partial report")
    profiles = ("male", "female")
    jobs = [(s, args.quick, args.reuse) for s in profiles]
    if args.jobs == 2:
        from multiprocessing import get_context

        with get_context("spawn").Pool(2) as pool:
            data = dict(zip(profiles, pool.starmap(diagnose, jobs)))
    else:
        data = {j[0]: diagnose(*j) for j in jobs}
    args.out.write_text(json.dumps(data, separators=(",", ":")) + "\n")
