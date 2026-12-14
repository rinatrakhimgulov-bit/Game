"""One-off measurement at the M9 repo root. Use a fresh output directory."""
import sys
import time
from functools import wraps
from pathlib import Path

sys.path.insert(0, str(Path.cwd() / 'factory'))
import run
import capture
from creatures import build, qa, geometry, grip_diagnostics
from compile_asset import digest, load, write, HERE, ASTRA


def instrument(module, key):
    """Time the original implementation in this process only. Durations overlap."""
    original = getattr(module, key)

    @wraps(original)
    def clock(*args, **kwargs):
        start = time.perf_counter()
        try:
            return original(*args, **kwargs)
        finally:
            times[key] = round(times.get(key, 0) + time.perf_counter() - start, 3)
            print(key, times[key], flush=True)

    setattr(module, key, clock)


if __name__ == '__main__':
    for module, keys in [
        (build, ['compose', 'fit_pose_rags', 'bake_skin', 'bake', 'tissue']),
        (geometry.Volume, ['sculpt']),
        (grip_diagnostics, ['inspect_job']),
        (qa, ['inspect']),
        (run, ['stage', 'execute']),
        (capture, ['capture']),
    ]:
        for key in keys:
            instrument(module, key)
    base = Path(sys.argv[1]).resolve()
    for name, source in [('M9', 'scavenger_grounded'), ('M5', 'scavenger_hands_refined')]:
        times = {}
        root = base / name
        out = root / 'scavenger'
        out.mkdir(parents=True)
        job = load(HERE / 'jobs' / (source + '.json'))
        # The same R12 identity as grounded-down.yml, without writing to jobs/.
        job['id'] = 'scavenger'
        report = dict(id='scavenger', status='blocked', review=[],
                      catalog=digest(ASTRA / 'assets/catalog.json'))
        start = time.perf_counter()
        try:
            run.build(job, out, report)
        except Exception as exc:
            report['review'].append(str(exc)[:800])
            raise
        finally:
            times['total'] = round(time.perf_counter() - start, 3)
            write(out / 'report.json', report)
            write(root / 'timings.json', times)
        print(name, report['status'], report['review'], times, flush=True)
        run.preview(root, ['scavenger'])
