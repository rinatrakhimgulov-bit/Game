"""Optional Blender adapter. All outputs live in the workshop."""
from pathlib import Path
import os
import subprocess
import tempfile
import numpy as np
from vtkmodules.util.numpy_support import vtk_to_numpy
from compile_asset import load, write, ensure
from surface import poly


def invoke(folder, **request):
    write(folder / 'request.json', request)
    cmd = ["blender", "-b", "--factory-startup", "--disable-autoexec", "-t", "2",
           "--python-exit-code", "1", "--python", str(Path(__file__).with_name("blender_worker.py")),
           "--", str(folder.resolve())]
    env = {k: v for k, v in os.environ.items() if not k.startswith(("PYTHON", "BLENDER"))}
    run = subprocess.run(cmd, env=env, stderr=subprocess.STDOUT, stdout=subprocess.PIPE,
                         text=True, timeout=180)
    ensure(not run.returncode, "Blender: " + run.stdout[-650:])
    return load(folder / "blender.json")


def remesh(mesh, step):
    with tempfile.TemporaryDirectory() as d:
        path = Path(d)
        p = vtk_to_numpy(mesh.GetPoints().GetData())
        t = vtk_to_numpy(mesh.GetPolys().GetConnectivityArray()).reshape(-1, 3)
        np.savez(path / 'input.npz', p=p, t=t)
        invoke(path, task="vdb", step=step)
        with np.load(path / 'mesh.npz', allow_pickle=False) as data:
            q = data["p"]
            drift = np.max(np.abs(np.stack([p.min(0)-q.min(0), p.max(0)-q.max(0)])))
            ensure(drift <= 2 * step, "VDB silhouette changed by more than two voxels")
            return poly(q, data["t"])
