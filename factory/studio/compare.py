"""Exercise real partial invalidation on a heavy existing recipe. No browser or installation."""
from pathlib import Path
import contextlib
import json
import sys
import time
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from studio.production import Studio, ROOT, resolve
from studio.storage import Cache, environment, key, sources
from compile_asset import digest, load

def compare(root):
    context = key([sources(), environment()])
    order = load(ROOT / "orders/ground.json")
    rows = []
    previous = None
    for name, patch, hits in [
        ("initial", {}, []),
        ("cloth", {"materials":{"cloth":"#454237"}}, ["body","fit","atlas"]),
        ("animation", {"animation":{"ferocity":1.09}}, ["body","atlas"]),
    ]:
        order.setdefault("patch",{}).update(patch)
        dest = root/name
        dest.mkdir()
        cache = Cache(root/"cache", context)
        begin = time.perf_counter()
        with (dest/"trace.log").open("w") as log, contextlib.redirect_stdout(log):
            Studio(*resolve(order),cache).produce(dest,False)
        elapsed = round(time.perf_counter()-begin,3)
        stages = {e["stage"]:e["state"] for e in cache.events}
        assert sorted(k for k,v in stages.items() if v=="hit") == sorted(hits), stages
        actor = digest(dest/"enemies_scavenger.glb")
        animation = digest(dest/"animations_scavenger_motion.glb")
        if name == "cloth":
            assert actor != previous[0] and animation == previous[1]
        if name == "animation":
            assert animation != previous[1]
        previous = actor, animation
        rows.append(dict(name=name, seconds=elapsed, stages=stages, model=actor, motion=animation))
    return rows

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        print(json.dumps(compare(Path(work)),indent=2))
