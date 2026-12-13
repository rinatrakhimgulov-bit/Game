"""Reproduce the exact set of external CC0 inputs. No code download or execution."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import Request, urlopen

path = Path(__file__).with_name("sources.json")
lock = json.loads(path.read_text())


def fetch(name):
    entry = lock["files"][name]
    dest = target / name
    if dest.exists() and sha256(dest.read_bytes()).hexdigest() == entry["sha256"]:
        return
    url = entry.get("url", lock["source"] + name)
    with urlopen(
        Request(url, headers={"User-Agent": "ISKAZHENIE-R12-asset-import"}), timeout=50
    ) as result:
        blob = result.read()
    if sha256(blob).hexdigest() != entry["sha256"]:
        raise ValueError(f"Unexpected SHA-256 for {name}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(blob)
    print(name)


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("directory", type=Path)
    target = args.parse_args().directory
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(fetch, lock["files"]))
    print(len(lock["files"]), "CC0 imports verified")
