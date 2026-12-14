"""Content-addressed, immutable stage outputs. A failed stage never becomes a hit."""
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from importlib.metadata import version

from compile_asset import HERE, ASTRA, digest, ensure, load, write


def key(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, allow_nan=False,
                                     separators=(",", ":")).encode()).hexdigest()


def sources():
    """Hash shipped data as well as code, including local edits. No mtime shortcuts."""
    roots = [HERE, ASTRA]
    files = {}
    for root in roots:
        for path in sorted(root.rglob("*")):
            rel = path.relative_to(root)
            if set(rel.parts) & {"node_modules", "__pycache__", "dist", "checks", ".venv"}:
                continue
            if root == HERE and (rel.parts[0] in {"jobs", "tests", "examples", "approvals"}
                                 or rel.parts[:2] in {("studio", "orders"), ("studio", "parts")}
                                 or rel.parts[0].startswith("out") or rel.name == "queue.json"):
                continue
            if path.is_file():
                files[str(path.relative_to(HERE.parent))] = digest(path)
    return key(files)


def environment(blender=False):
    data = {n: version(n) for n in ("numpy", "scipy", "vtk", "pillow", "xatlas",
                                    "manifold3d", "jsonschema", "playwright")}
    data.update(python=sys.version.split()[0], machine=platform.machine(),
                node=subprocess.check_output(["node", "-v"], text=True).strip())
    if blender:
        ensure(shutil.which("blender"), "Blender 4.x required for the selected operation")
        data["blender"] = subprocess.check_output(["blender", "--version"], text=True).splitlines()[0]
    return data


def inventory(folder):
    result = {}
    for file in sorted(folder.rglob("*")):
        ensure(not file.is_symlink(), "Symlink in product")
        if file.is_file() and file != folder / "seal.json":
            result[str(file.relative_to(folder))] = digest(file)
    return result


def verified(folder, signature):
    try:
        if not folder.is_dir() or folder.is_symlink():
            return False
        expected = load(folder / "seal.json")
        return (expected["key"] == signature and bool(expected["files"])
                and expected["files"] == inventory(folder))
    except (OSError, ValueError, KeyError, TypeError):
        return False


def record(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
    write(tmp, data)
    os.replace(tmp, path)


class Cache:
    def __init__(self, base, context, progress=lambda: None):
        self.base, self.context = Path(base), context
        self.progress = progress
        self.events = []

    def step(self, stage, inputs, compute, *, target=None, refresh=False):
        signature = key([self.context, stage, inputs])
        dest = target or self.base / stage / signature
        dest.parent.mkdir(parents=True, exist_ok=True)
        started = time.perf_counter()
        event = {"stage": stage, "key": signature, "state": "running"}
        self.events.append(event)
        self.progress()
        try:
            if not refresh and verified(dest, signature):
                event["state"] = "hit"
                return dest
            with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
                work = Path(temp) / "product"
                work.mkdir()
                compute(work)
                files = inventory(work)
                ensure(files, "Empty stage " + stage)
                write(work / "seal.json", dict(key=signature, files=files))
                if dest.exists() or dest.is_symlink():
                    ensure(not dest.is_symlink(), "Output symlink")
                    os.replace(dest, Path(temp) / "old")
                os.replace(work, dest)
            event["state"] = "built"
            return dest
        except Exception:
            event["state"] = "failed"
            raise
        finally:
            event["seconds"] = round(time.perf_counter() - started, 4)
            self.progress()
