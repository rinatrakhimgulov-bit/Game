"""Optional Blender adapter. All outputs live in the workshop."""
from pathlib import Path
import os
import shutil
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
    if run.returncode:
        reason = next((line for line in reversed(run.stdout.splitlines())
                       if "Error:" in line and "script failed" not in line), "Check the offline Blender log")
        raise ValueError("Blender: " + reason + "\n" + run.stdout[-1200:])
    return load(folder / "blender.json")


def remesh(mesh, step, task, target, dest):
    with tempfile.TemporaryDirectory() as d:
        path = Path(d)
        p = vtk_to_numpy(mesh.GetPoints().GetData())
        t = vtk_to_numpy(mesh.GetPolys().GetConnectivityArray()).reshape(-1, 3)
        np.savez(path / 'input.npz', p=p, t=t)
        stats = invoke(path, task=task, step=step, target=target)
        write(dest/"retopology.json", stats)
        if task == "quad":
            shutil.copyfile(path/"retopo.blend", dest/"retopo.blend")
        with np.load(path / 'mesh.npz', allow_pickle=False) as data:
            q = data["p"]
            drift = np.max(np.abs(np.stack([p.min(0)-q.min(0), p.max(0)-q.max(0)])))
            ensure(drift <= 2 * step, "Remeshed silhouette changed by more than two voxels")
            return poly(q, data["t"])
