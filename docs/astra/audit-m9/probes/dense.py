"""Run from the M9 repo root, after bench.py, with a path to the benchmark output."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path.cwd() / "factory"))
from compile_asset import Mesh, digest, load, write
from run import execute, stage
from approvals import promote
from surface import poly, contacts


def measure(path):
    report = load(path / "report.json")
    package = load(path / "draft.json")["package"]
    actor = report["id"]
    spec = package["patch"]["enemies"][actor]
    mods = load(path / "modules.json")["groups"]
    with tempfile.TemporaryDirectory() as work:
        root = stage(Path(work))
        request = path / "_audit.json"
        write(request, package)
        try:
            execute(root, [sys.executable, "tools/import_asset.py", str(request), "--apply"],
                    path.parent / "audit.log")
        finally:
            request.unlink(missing_ok=True)
        model = Mesh(root / spec["model"])
        frames = json.loads(subprocess.check_output(
            ["node", "tools/sample-rigs.mjs", actor, "--dense-down"], cwd=root))["Down"]
    parts = {key: model.part(key)[1:3] for key in spec["base"]}
    cloth = [key for key in parts if mods[key]["material"].endswith("_cloth")]
    p = {key: np.column_stack((a["POSITION"], np.ones(len(a["POSITION"]))))
         for key, (a, _) in parts.items()}
    minima = []
    by_cloth = {key: [] for key in cloth}
    for frame in frames:
        mat = np.array(frame["matrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)[:, :3]
        pos = {k: np.einsum("ni,nikj,nj->nk", a["WEIGHTS_0"], mat[a["JOINTS_0"]], p[k])
               for k, (a, _) in parts.items()}
        y, group = min((v[:, 1].min(), k) for k, v in pos.items())
        minima.append((round(float(y) * 1000, 5), group, frame["phase"]))
        body = poly(pos["Organic"], parts["Organic"][1])
        for k in cloth:
            pairs = contacts(poly(pos[k], parts[k][1]), body)
            by_cloth[k].append([frame["phase"], len(np.unique(pairs[:, 0]))])
    manifest = {f.relative_to(path).as_posix(): digest(f)
                for f in path.rglob("*") if f.is_file() and f.name != "manifest.json"}
    write(path / "manifest.json", manifest)
    fixture = dict(id=actor, source="3610dfacd093661bab08a4030b2045ad663bbd44",
                   manifest=digest(path / "manifest.json"), reviewer="audit-fixture",
                   decision="prepare_review", notes="Read-only negative test",
                   contacts={k: "fixture" for k in report["review"]})
    reason = "accepted"
    try:
        promote.verify(fixture, path.parent)
    except ValueError as exc:
        reason = str(exc)
    return dict(frames=len(frames), distinctPhases=len(set(t for _, _, t in minima)),
                worstMmPartPhase=min(minima), highestMinMm=max(minima)[0],
                belowLimit=sum(y < -22 for y, _, _ in minima),
                distinctBelow=len(set(t for y, _, t in minima if y < -22)),
                clothContacts=by_cloth, verifyOnUnmodifiedJobs=reason)


base = Path(sys.argv[1]).resolve()
for name in ["M5", "M9"]:
    row = measure(base / name / "scavenger")
    write(base / name / "dense.json", row)
    print(name, {k: v for k, v in row.items() if k != "clothContacts"})
