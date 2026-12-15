"""One command from JSON to quarantined, tested art packages. No writes in astra/."""

from pathlib import Path
import argparse, shutil, tempfile, subprocess, sys, re, traceback
from compile_asset import HERE, ASTRA, compose, ensure, load, write, digest
from quality import inspect


def stage(work):
    target = work / "astra"
    shutil.copytree(
        ASTRA, target, ignore=shutil.ignore_patterns("checks", "dist", "node_modules", "__pycache__")
    )
    (target / "node_modules").symlink_to(ASTRA / "node_modules", target_is_directory=True)
    return target


def execute(root, args, log):
    with log.open("a") as out:
        p = subprocess.run(args, cwd=root, stdout=out, stderr=subprocess.STDOUT)
    if p.returncode:
        raise ValueError("Failed " + " ".join(map(str, args[:2])) + "\n" + log.read_text()[-1400:])


def build(job, out, report, *, assembled=None, render=True):
    id = job["id"]
    write(out / "job.json", job)
    shutil.copyfile(ASTRA / "tools/credits/README.md", out / "LICENSES.md")
    with tempfile.TemporaryDirectory() as d:
        work = Path(d)
        if job.get("version") == 2:
            from creatures.build import compose as compiler
            from creatures.qa import inspect as diagnose
        else:
            compiler, diagnose = compose, inspect
        package, ref, modules, fit = assembled if assembled is not None else compiler(job, work, out)
        write(out / "draft.json", {"version": 1, "package": package})
        root = stage(work)
        path = out / "_preview.json"
        write(path, package)
        log = out / "build.log"
        try:
            execute(root, [sys.executable, "tools/import_asset.py", str(path), "--apply"], log)
        finally:
            path.unlink(missing_ok=True)
        execute(root, ["node", "tools/check-motion.mjs"], log)
        execute(root, ["npm", "run", "build"], log)
        report["stagedBuild"] = True
        diagnose(job, root, ref, package, fit, modules, report)
        if not render:
            report["status"] = "manual_review" if report["review"] else "needs_visual_check"
            return
        from capture import capture

        report["screenshots"] = capture(root / "dist", job, out)
        report["status"] = "manual_review" if report["review"] else "ready_for_review"


def preview(output, ids):
    """Build the existing labs for this batch only. Never copy a playable R12 profile."""
    with tempfile.TemporaryDirectory() as d:
        work = Path(d)
        root = stage(work)
        log = output / "lab-build.log"
        for actor in ids:
            package = load(output / actor / "draft.json")["package"]
            path = output / actor / "_preview.json"
            try:
                write(path, package)
                execute(root, [sys.executable, "tools/import_asset.py", str(path), "--apply"], log)
            finally:
                path.unlink(missing_ok=True)
        execute(root, ["node", "tools/check-motion.mjs"], log)
        execute(root, ["npm", "run", "build"], log)
        shutil.copytree(
            root / "dist",
            output / "lab",
            ignore=shutil.ignore_patterns("legacy", "index.html", "game.js", "graphics.js", "r12.css"),
        )
        for page in ("character.html", "battle.html"):
            html = output / "lab" / page
            page_text = html.read_text().replace('href="./"', 'href="character.html"')
            html.write_text(page_text)
            # Dedicated paths survive external host consent redirects which can drop a query.
            for actor in ids:
                entry = page_text.replace("<body ", f'<body data-creature="{actor}" ')
                (html.parent / (actor + "-" + page)).write_text(entry)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="new directory for this batch")
    parser.add_argument(
        "--job", action="append", help="ID in factory/jobs, repeat or omit for queue.json"
    )
    args = parser.parse_args()
    output = args.out.resolve()
    ids = args.job or load(HERE / "queue.json")
    ensure(
        isinstance(ids, list)
        and 1 <= len(ids) <= 4
        and all(isinstance(v, str) and re.fullmatch(r"[a-z][a-z0-9_]{1,39}", v) for v in ids)
        and len(set(ids)) == len(ids),
        "Queue requires 1–4 different valid IDs",
    )
    output.mkdir(parents=True, exist_ok=False)
    reports = {}
    groups = {}
    for id in ids:
        out = output / id
        out.mkdir()
        report = reports[id] = {
            "id": id,
            "status": "blocked",
            "review": [],
            "catalog": digest(ASTRA / "assets/catalog.json"),
        }
        print("Building", id, flush=True)
        try:
            job = load(HERE / "jobs" / (id + ".json"))
            ensure(id == job["id"], "Job ID must match filename")
            build(job, out, report)
            groups.setdefault(report["geometry"], []).append(id)
        except Exception as error:
            report["review"].append(str(error)[:1800])
            traceback.print_exc()
        write(out / "report.json", report)
    for group in groups.values():
        if len(group) > 1:
            for id in group:
                reports[id]["status"] = "manual_review"
                reports[id]["review"].append("Same geometry in batch " + ", ".join(group))
    creatures = [actor for actor in ids if reports[actor].get("rig") == "creature_v2"]
    if creatures and not any(data["status"] == "blocked" for data in reports.values()):
        preview(output, creatures)
    summary = [
        "# ISKAZHENIE · Content Factory",
        "",
        "| ID | Status | Triangles | Asset bytes | Report |",
        "|---|---|---:|---:|---|",
    ]
    for id, report in reports.items():
        out = output / id
        write(out / "report.json", report)
        manifest = {
            p.relative_to(out).as_posix(): digest(p) for p in sorted(out.rglob("*")) if p.is_file()
        }
        write(out / "manifest.json", manifest)
        print(id, report["status"], report["review"], flush=True)
        summary.append(
            f"| {id} | {report['status']} | {report.get('triangles','—')} | {report.get('assetBytes','—')} | [JSON]({id}/report.json) |"
        )
    import os

    sha = os.getenv("GITHUB_SHA")
    if sha and creatures and (output / "lab").exists():
        site = "https://raw.githack.com/" + os.environ["GITHUB_REPOSITORY"] + "/factory-" + sha + "/lab/"
        for actor in creatures:
            summary += [
                "",
                f"**{actor}** · [3D]({site}{actor}-character.html) · [Бой]({site}{actor}-battle.html)",
            ]
    for id, r in reports.items():
        summary += [
            "",
            "## " + id,
            "",
            "Manifest SHA-256 `" + digest(output / id / "manifest.json") + "`",
            "",
        ]
        for shot in r.get("screenshots", []):
            summary.append(f"![{id} {shot}]({id}/{shot})")
    (output / "README.md").write_text("\n".join(summary) + "\n")
    if any(v["status"] == "blocked" for v in reports.values()):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
