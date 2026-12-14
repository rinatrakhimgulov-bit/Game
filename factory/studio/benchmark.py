"""Run five paired end-to-end trials against the same workshop build, without WebGL."""
import json
from pathlib import Path
import statistics
import subprocess
import sys
import tempfile
import time

HERE = Path(__file__).resolve().parents[1]
NAME = sys.argv[1] if len(sys.argv) > 1 else "pack"


def run(home):
    start = time.perf_counter()
    result = subprocess.check_output(
        [sys.executable, HERE / "workshop.py", "make", NAME, "--home", home], text=True)
    wall = time.perf_counter()-start
    response = json.loads(result)
    product = home/response["path"]
    seal = json.loads((product/"seal.json").read_text())["files"]
    return round(wall, 4), {k:v for k,v in seal.items() if k.endswith((".glb",".webp","report.json"))}, response


with tempfile.TemporaryDirectory() as output:
    root = Path(output)
    _, original, initial = run(root/"warm")
    assert original
    cold, warm = [], []
    for i in range(5):
        for cached in (bool(i%2), not bool(i%2)):
            seconds, files, summary = run(root/"warm" if cached else root/str(i))
            assert files == original and bool(summary["cached"]) == cached
            (warm if cached else cold).append(seconds)
    print(json.dumps(dict(name=NAME, coldWall=cold, cachedWall=warm, matchingFiles=len(original),
                          coldMedian=statistics.median(cold), cachedMedian=statistics.median(warm),
                          responseCharacters=len(json.dumps(initial,ensure_ascii=False,separators=(",",":")))),
                     indent=2))
