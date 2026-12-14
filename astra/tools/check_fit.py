"""Audit installed base clothes without applying any visual occlusion."""

from pathlib import Path
import argparse
import hashlib
import itertools
import json
import subprocess
import tempfile
import numpy as np
from fit_asset import adapt, add_mesh, report
from glb import File, ROOT
from patterns import Reference, Mesh
from surface import Surface, stats, poly, contacts

BASELINE = "b860da91717d10c3d6ad2e029a0132177f1a50e0"
PIECES = ("Pants", "Shirt", "Belt", "Boots")
EQUIPMENT = ROOT / "equipment"
REPORT = EQUIPMENT / "fit_report.json"


def baseline(b, dest):
    """Retain only comparison meshes, never a second body or a second animation set."""
    with tempfile.TemporaryDirectory() as work:
        old = Path(work) / "old.glb"
        old.write_bytes(
            subprocess.check_output(
                ["git", "show", f"{BASELINE}:astra/assets/characters/{b.id}.glb"], cwd=ROOT
            )
        )
        archived = Mesh(old)
        out = File(b)
        for part in PIECES:
            _, a, t, mat = archived.part(part)
            w = np.zeros((len(a["POSITION"]), len(b.names)))
            np.add.at(w, (np.arange(len(w))[:, None], a["JOINTS_0"]), a["WEIGHTS_0"])
            add_mesh(out, "Original" + part, a, t, mat, a["POSITION"], w)
        out.save(dest)


def audit(b, mesh, names, prefix=""):
    skin = Surface(b.p, b.faces, b.normal)
    parts = {}
    nodes = {}
    for part in names:
        _, a, t, _ = mesh.part(prefix + part)
        pos = a["POSITION"]
        data = stats(skin, pos, t, 0.09 if part == "Belt" else 0.05)
        data["faces"] = len(t)
        parts[part] = data
        nodes[part] = poly(pos, t)
    pairs = {}
    for a, c in itertools.combinations(names, 2):
        # These are replacement layers, so they cannot coexist in a loadout.
        if (a, c) in [("Pants", "BaseShorts"), ("Belt", "BaseShorts"), ("Shirt", "BaseTop")]:
            continue
        hit = contacts(nodes[a], nodes[c])
        if len(hit):
            pairs[a + "/" + c] = [np.unique(hit[:, i]).tolist() for i in [0, 1]]
    return {"body": parts, "pairs": pairs}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--baseline", action="store_true", help="Re-extract original viewer fixtures from git"
    )
    parser.add_argument("--write", action="store_true", help="Save the new report after checks")
    args = parser.parse_args()
    data = {"baseline": BASELINE, "figures": {}}
    for sex in ["male", "female"]:
        ref = Reference(sex)
        oldpath = EQUIPMENT / f"before_{sex}.glb"
        if args.baseline:
            baseline(ref, oldpath)
        before = audit(ref, Mesh(oldpath), PIECES, "Original")
        after = audit(ref, ref, PIECES + ("BaseTop", "BaseShorts"))
        for part in PIECES:
            old = len(before["body"][part]["crossingFaces"])
            new = after["body"][part]
            print(sex, part, "skin contacts", old, "->", len(new["crossingFaces"]), new["gapMm"], "mm")
        for part, test in after["body"].items():
            if test["crossingFaces"] or test["belowSurface"]:
                raise ValueError(f"{sex}/{part} intersects the full reference")
        print("Review layer contacts", list(after["pairs"]))
        data["figures"][sex] = dict(
            reference=ref.signature,
            fixture=hashlib.sha256(oldpath.read_bytes()).hexdigest(),
            before=before,
            after=after,
        )
        other = Reference("male" if sex == "female" else "female")
        _, a, faces, _ = other.part("Pants")
        pos, w, pattern = adapt(other, ref, "pants", a["POSITION"], faces)
        check = report(ref, pattern, pos, faces, [])
        if check["warnings"] or not np.allclose(w.sum(axis=1), 1):
            raise ValueError(f"Transfer failed {sex}: {check}")
        # A forced overlap must never be reported as a compatible fit.
        distorted = pos.copy()
        distorted[0] = ref.j["pelvis"]
        assert report(ref, pattern, distorted, faces, [])["warnings"]
        data["figures"][sex]["transferTest"] = check
    if args.write:
        REPORT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    elif data != json.loads(REPORT.read_text()):
        raise ValueError("Stale fit report. Review the geometry before --write.")


if __name__ == "__main__":
    main()
