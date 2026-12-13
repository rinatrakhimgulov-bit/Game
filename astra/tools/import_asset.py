"""Install additive, data-only content packages after a full staged validation."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"


def merge(target, extra, path=""):
    for key, value in extra.items():
        if key in ["__proto__", "prototype", "constructor"] or not re.fullmatch(r"[A-Za-z0-9_]+", key):
            raise ValueError(f"Unsupported key {key}")
        if key not in target:
            target[key] = value
        elif isinstance(target[key], dict) and isinstance(value, dict):
            merge(target[key], value, path + key + ".")
        elif target[key] != value:
            raise ValueError(f"Would overwrite {path}{key}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("--apply", action="store_true", help="install validated files and catalog")
    parser.add_argument("--verify", action="store_true", help="require an exact installed copy")
    args = parser.parse_args()
    package = json.loads(args.package.read_text())
    if not package.get("source") or not package.get("license"):
        raise ValueError("Record the creator, provenance and redistribution terms first")
    catalog = json.loads((ASSETS / "catalog.json").read_text())
    if not package["patch"].keys() <= {"heroes", "enemies", "wardrobes", "surfaces", "arenas", "effects"}:
        raise ValueError("Unknown catalog section")
    before = json.dumps(catalog)
    merge(catalog, package["patch"])
    if args.verify and json.dumps(catalog) != before:
        raise ValueError("Missing catalog entries")
    with tempfile.TemporaryDirectory() as work:
        staging = Path(work)
        shutil.copyfile(ROOT / "validate.py", staging / "validate.py")
        shutil.copytree(ASSETS, staging / "assets", ignore=shutil.ignore_patterns("legacy", "ui"))
        additions = []
        for dest, record in package["files"].items():
            if not re.fullmatch(
                r"assets/(?:characters|enemies|weapons|equipment|animations|textures|environment)/[a-z0-9_]+\.(?:png|webp|jpg|jpeg|glb)",
                dest,
            ):
                raise ValueError("Invalid asset path " + dest)
            source = (args.package.parent / record["file"]).resolve()
            if source.parent != args.package.resolve().parent:
                raise ValueError("File must be local to package")
            blob = source.read_bytes()
            if hashlib.sha256(blob).hexdigest() != record["sha256"]:
                raise ValueError("Checksum mismatch " + dest)
            out = ROOT / dest
            if out.parent.resolve().parent != ASSETS:
                raise ValueError("Invalid destination")
            if out.exists():
                if out.read_bytes() != blob:
                    raise ValueError("Would overwrite " + dest)
            elif args.verify:
                raise ValueError("Not installed " + dest)
            else:
                additions.append((out, blob))
            (staging / dest).write_bytes(blob)
        updated = json.dumps(catalog, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
        (staging / "assets/catalog.json").write_text(updated)
        subprocess.run([sys.executable, str(staging / "validate.py")], check=True)
        if args.apply and (additions or before != json.dumps(catalog)):
            for out, blob in additions:
                with out.open("xb") as f:
                    f.write(blob)
            with tempfile.NamedTemporaryFile(mode="w", dir=ASSETS, delete=False) as f:
                f.write(updated)
            Path(f.name).replace(ASSETS / "catalog.json")
            print("Installed", len(additions), "files and catalog changes")
        else:
            print("Verified" if args.verify else "Valid package. No files written.")


if __name__ == "__main__":
    main()
