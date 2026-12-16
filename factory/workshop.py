"""Short data-only entry point to Astra's existing factories."""
import argparse
import contextlib
import fcntl
import json
import os
import tempfile
from pathlib import Path
import re
import shutil
import sys
import time
import traceback

HOME = Path(__file__).resolve().parent
STUDIO = HOME / "studio"


def valid(name):
    if not isinstance(name, str) or not re.fullmatch("[a-z][a-z0-9_]{1,39}", name):
        raise ValueError("Invalid workshop name")
    return name


def read(path):
    if path.stat().st_size > 128*1024:
        raise ValueError("Oversize request")
    return json.loads(path.read_text(encoding="utf-8"))


def order_for(name):
    path = STUDIO / "orders" / (valid(name) + ".json")
    return read(path) if path.exists() else dict(base=name)


def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def execute(name, action, workspace, code):
    from studio.storage import Cache, environment, key, record
    from studio.production import resolve, Studio
    from studio import dcc
    from compile_asset import digest, load, write

    state = workspace / "state" / (valid(name) + ".json")
    if action == "resume":
        action = read(state)["action"] if state.exists() else "make"
        if action not in ("make", "proof", "rigify"):
            raise ValueError("Unknown resume operation")
    started = time.perf_counter()
    task = dict(name=name, action=action, status="working")
    stages = []
    summary = {}
    def progress():
        record(state, dict(task, stages=stages, summary=summary))

    progress()
    log = state.with_suffix(".log")
    with log.open("w") as stream, contextlib.redirect_stdout(stream), contextlib.redirect_stderr(stream):
        try:
            if action == "rigify":
                order, job = {}, None
            else:
                order, job = resolve(order_for(name))
            env = environment(action == "rigify" or order.get("mesh", {}).get("backend") in ("blender","quad"))
            context = key([code, env])
            recipe = key([context, order, job])
            task.update(recipe=recipe, environment=env, sources=code)
            cache = Cache(workspace / "cache", context, progress)
            stages = cache.events
            studio = Studio(order, job, cache)
            mode = "proof" if action == "proof" and job else "make"
            if action == "rigify":
                mode = "rigify"
            result = workspace / "products" / name / (recipe + "-" + mode)
            def produce(dest):
                if action == "rigify":
                    stats = dcc.invoke(dest, task="rigify")
                    write(dest/"report.json", dict(status="source_only", review=[], **stats))
                else:
                    studio.produce(dest, mode == "proof")
                write(dest/"provenance.json", dict(recipe=recipe, sources=code, environment=env,
                                                     request=order_for(name) if order else {}))

            cache.step(mode, studio.signature, produce, target=result, refresh=mode == "proof")
            report = load(result / "report.json")
            task["status"] = report["status"]
            summary.update(name=name, status=report["status"], path=str(result.relative_to(workspace)),
                           cached=[e["stage"] for e in stages if e["state"] == "hit"],
                           issues=len(report["review"]), first=report["review"][:2])
            for k in ("triangles", "bones", "assetBytes", "clipCount", "controls"):
                if k in report:
                    summary[k] = report[k]
            if job:
                entry = load(result/"draft.json")["package"]["patch"]["enemies"][job["id"]]
                summary["model"] = "enemies_" + job["id"] + ".glb"
                task["runtimeModel"] = entry["model"]
            elif action != "rigify":
                summary["model"] = "organ.glb"
            task["seal"] = digest(result / "seal.json")
        except Exception as error:
            traceback.print_exc()
            task["status"] = "blocked"
            msg = str(error).splitlines()[0][:230] if str(error) else type(error).__name__
            summary.update(name=name, status="blocked", reason=msg, log=str(log.relative_to(workspace)))
        finally:
            summary["seconds"] = round(time.perf_counter() - started, 3)
            progress()
    return summary


def main():
    if len(sys.argv)>1 and sys.argv[1]=='project-texture':
        from projection import main as projection_main
        return projection_main(sys.argv[2:])
    if len(sys.argv)>1 and sys.argv[1]=='anatomy-fuse':
        from anatomy_solid import main as anatomy_main
        return anatomy_main(sys.argv[2:])
    if len(sys.argv)>1 and sys.argv[1]=='research':
        from research import main as research_main
        return research_main(sys.argv[2:])
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["make", "proof", "resume", "status", "batch",
                                          "list", "doctor", "rigify", "plan"])
    parser.add_argument("name", nargs="?")
    parser.add_argument("--home", type=Path, default=HOME.parent / ".astra-workshop")
    args = parser.parse_args()
    action, base = args.action, args.home.resolve()
    if action == "list":
        for directory in ("jobs", "studio/orders", "studio/parts"):
            print(directory, *sorted(p.stem for p in (HOME / directory).glob("*.json")))
        return 0
    if action == "doctor":
        from studio.storage import environment
        print(compact(dict(environment=environment(bool(shutil.which("blender"))),
                           chromium=shutil.which("chromium") or shutil.which("google-chrome"),
                           rigify="optional, human source only",
                           node_modules=(HOME.parent/"astra/node_modules/three").exists())))
        return 0
    if action == "batch":
        batch = read(STUDIO / "queue.json")
        names = batch["orders"]
        if (set(batch) != {"orders","proof"} or not isinstance(batch["proof"], bool)
                or not isinstance(names, list) or not 1 <= len(names) <= 4 or len(set(names)) != len(names)):
            raise ValueError("Batch needs 1–4 different order names and a proof boolean")
        action = "proof" if batch["proof"] else "make"
    else:
        names = ["human_source" if action == "rigify" else valid(args.name)]
    for name in names:
        valid(name)
    if action == "status":
        record = read(base / "state" / (names[0]+".json"))
        summary = record["summary"] or {"name":names[0], "status":record["status"],
                                         "running":[x["stage"] for x in record["stages"] if x["state"]=="running"]}
        print(compact(summary))
        return 0
    if action == "plan":
        from studio.production import resolve
        from jsonschema.exceptions import ValidationError
        try:
            order, job = resolve(order_for(names[0]))
        except ValidationError as error:
            raise ValueError(f"{error.json_path}: {error.message}") from error
        print(compact({"order":order, "job":job}))
        return 0
    from studio.storage import sources, record
    if any(base.is_relative_to(HOME.parent / k) for k in ("factory","astra",".git")):
        raise ValueError("Choose a workspace outside code and client trees")
    base.mkdir(exist_ok=True, parents=True)
    with (base / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        code = sources()
        failed = False
        for name in names:
            summary = execute(name, action, base, code)
            print(compact(summary), flush=True)
            failed |= summary["status"] == "blocked"
            if args.action == "batch":
                # Publish only the selected artifacts. No code, unrelated cache entries or old runs.
                share = base / "share"
                share.mkdir(exist_ok=True)
                dest = share / name
                with tempfile.TemporaryDirectory(dir=share) as staging:
                    export = Path(staging) / "current"
                    record(export / "summary.json", summary)
                    shutil.copyfile(base/"state"/(name+".json"), export/"state.json")
                    if "path" in summary:
                        shutil.copytree(base / summary["path"], export / "product")
                    else:
                        shutil.copyfile(base/"state"/(name+".log"), export/"error.log")
                    if dest.exists():
                        if dest.is_symlink() or not (dest/"summary.json").is_file():
                            raise ValueError("Unexpected export path")
                        os.replace(dest, Path(staging) / "previous")
                    os.replace(export, dest)
        return int(failed)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, KeyError, OSError, TypeError) as error:
        print(compact({"status":"blocked","reason":str(error).splitlines()[0][:240]}))
        sys.exit(1)
