"""Exercise the data-only review path against one production batch, never the active game."""

from pathlib import Path
import json
import shutil
import sys
import tempfile
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from approvals import promote
from run import stage


def must_reject(req, root, reason):
    try:
        promote.verify(req, root)
    except ValueError as exc:
        if reason not in str(exc):
            raise
        return
    raise AssertionError("Unexpected acceptance: " + reason)


def exercise(path):
    report = promote.load(path / "report.json")
    actor = report["id"]
    request = dict(
        id=actor,
        source="0" * 40,
        manifest=promote.sha(path / "manifest.json"),
        reviewer="fixture",
        decision="prepare_review",
        notes="Isolated integration test",
        contacts={flag: "Test fixture" for flag in report["review"]},
    )
    must_reject(dict(request, manifest="0" * 64), path.parent, "Manifest changed")
    must_reject(dict(request, decision="publish"), path.parent, "Explicit review required")
    if report["review"]:
        must_reject(dict(request, contacts={}), path.parent, "Review every")
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        copy = root / actor
        shutil.copytree(path, copy)
        (copy / "front.jpg").write_bytes(b"corrupt")
        must_reject(request, root, "Unexpected candidate file")
        shutil.copyfile(path / "front.jpg", copy / "front.jpg")
        for status, flag, reason in [
            ("blocked", None, "Blocked candidate"),
            ("manual_review", "Grip requires inspection", "Repair and rerun"),
        ]:
            altered = dict(report, status=status, review=[flag] if flag else [])

            (copy / "report.json").write_text(json.dumps(altered))
            checks = promote.load(copy / "manifest.json")
            checks["report.json"] = promote.sha(copy / "report.json")
            (copy / "manifest.json").write_text(json.dumps(checks))
            must_reject(
                dict(
                    request,
                    manifest=promote.sha(copy / "manifest.json"),
                    contacts={k: "Test" for k in altered["review"]},
                ),
                root,
                reason,
            )
        try:
            promote.verify(request, path.parent)
        except ValueError as exc:
            if "Repair and rerun" in str(exc):
                print(actor, "stopped for repair", exc)
                return
            raise
        client = stage(root)
        shutil.copytree(HERE / "jobs", root / "factory/jobs")
        with patch.object(promote, "ROOT", root):
            promote.install(request, path.parent, True)
        catalog = promote.load(client / "assets/catalog.json")
        if actor not in catalog["enemies"]:
            raise AssertionError("Missing test installation")
        print(actor, "review and isolated import passed")


if __name__ == "__main__":
    batch = Path(sys.argv[1]).resolve()
    candidates = sorted(batch.glob("*/manifest.json"))
    if not candidates:
        sys.exit("No candidates")
    for manifest in candidates:
        exercise(manifest.parent)
