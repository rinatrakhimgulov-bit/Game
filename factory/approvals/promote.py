"""Prepare an explicit, byte-pinned review candidate. Never push or merge from Python."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def load(file):
    return json.loads(file.read_text())


def check_request(req):
    require(
        set(req) == {"source", "id", "manifest", "reviewer", "decision", "notes", "contacts"},
        "Review fields",
    )
    require(
        re.fullmatch("[0-9a-f]{40}", req["source"]) and re.fullmatch("[0-9a-f]{64}", req["manifest"]),
        "Invalid SHA",
    )
    require(re.fullmatch("[a-z][a-z0-9_]{1,39}", req["id"]), "Invalid ID")
    require(
        req["decision"] == "prepare_review" and req["reviewer"].strip() and req["notes"].strip(),
        "Explicit review required",
    )
    require(isinstance(req["contacts"], dict), "Expected contact notes")
    return req["source"]


def verify(req, folder):
    check_request(req)
    actor = req["id"]
    folder = folder / actor
    m = folder / "manifest.json"
    require(sha(m) == req["manifest"], "Manifest changed")
    hashes = load(m)
    for name, value in hashes.items():
        p = (folder / name).resolve()
        require(
            p.is_relative_to(folder.resolve()) and p.is_file() and sha(p) == value,
            "Unexpected candidate file " + name,
        )
    require(
        {
            "draft.json",
            "job.json",
            "report.json",
            "front.jpg",
            "back.jpg",
            "guard.jpg",
            "contact.jpg",
            "modules.json",
            "credits.json",
            "battle.jpg",
            "hand.jpg",
            "low.jpg",
            "down.jpg",
        }
        <= hashes.keys(),
        "Incomplete review material",
    )
    job = load(folder / "job.json")
    report = load(folder / "report.json")
    if job["version"] == 2:
        require(
            {"rig.json", "side.jpg", "face.jpg", "high.jpg"} <= hashes.keys(), "Missing creature checks"
        )
    require(
        job == load(ROOT / "factory/jobs" / (actor + ".json")) and job["id"] == report["id"] == actor,
        "Job changed",
    )
    require(
        report["catalog"] == sha(ROOT / "astra/assets/catalog.json"), "Rebuild against current catalog"
    )
    require(
        report["status"] in ["ready_for_review", "manual_review"] and report["stagedBuild"],
        "Blocked candidate",
    )
    flags = set(report["review"])
    require(set(req["contacts"]) == flags, "Review every measured contact or fix the job")
    for flag in flags:
        require(
            re.fullmatch(r"[a-zA-Z]+ (skin|layer) contact [A-Za-z0-9_/]+", flag),
            "Repair and rerun: " + flag,
        )
        note = req["contacts"][flag]
        require(isinstance(note, str) and note.strip(), "Describe the visual check for " + flag)
    package = load(folder / "draft.json")["package"]
    patch = package["patch"]
    require(
        set(patch) == {"enemies", "surfaces"} and set(patch["enemies"]) == {actor},
        "Unexpected catalog changes",
    )
    require(
        all(k.startswith(actor + "_") for k in patch["surfaces"]),
        "Materials must be local to the candidate",
    )
    for dest, rec in package["files"].items():
        require(rec["file"] in hashes and hashes[rec["file"]] == rec["sha256"], "Package digest mismatch")
        if not (ROOT / "astra" / dest).exists():
            require(
                dest == "assets/enemies/" + actor + ".glb"
                or dest.startswith("assets/textures/" + actor + "_")
                or (job["version"] == 2 and dest == "assets/animations/" + actor + "_motion.glb"),
                "Unexpected output path",
            )
    return package


def install(req, folder, apply):
    package = verify(req, folder)
    with tempfile.TemporaryDirectory() as work:
        d = Path(work)
        for rec in package["files"].values():
            name = rec["file"]
            require(Path(name).name == name, "Flat package required")
            (d / name).write_bytes((folder / req["id"] / name).read_bytes())
        manifest = d / "package.json"
        manifest.write_text(json.dumps(package, ensure_ascii=False, indent=2))
        command = [sys.executable, "tools/import_asset.py", manifest]
        if apply:
            command.append("--apply")
        subprocess.run(command, cwd=ROOT / "astra", check=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--request", type=Path, default=Path(__file__).with_name("request.json"))
    cli.add_argument("--source", action="store_true")
    cli.add_argument("--folder", type=Path)
    cli.add_argument("--prepare-review", action="store_true")
    args = cli.parse_args()
    req = load(args.request)
    if args.source:
        print(check_request(req))
    elif args.folder:
        install(req, args.folder, args.prepare_review)
    else:
        cli.error("Set --folder to the extracted result root")
