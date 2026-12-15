"""Shared, CPU-only implicit anatomy and closed variable-section sweeps."""

from collections import defaultdict
import numpy as np
from scipy.interpolate import PchipInterpolator
from vtkmodules.vtkCommonDataModel import vtkImageData
from vtkmodules.vtkFiltersCore import (
    vtkFlyingEdges3D,
    vtkWindowedSincPolyDataFilter,
    vtkDecimatePro,
    vtkPolyDataNormals,
)
from vtkmodules.util.numpy_support import numpy_to_vtk, vtk_to_numpy
from compile_asset import ensure


def unit(v):
    return v / max(np.linalg.norm(v), 1e-10)


def topology(p, t):
    edge = np.sort(np.vstack((t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]])), axis=1)
    _, counts = np.unique(edge, axis=0, return_counts=True)
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components

    graph = coo_matrix((np.ones(len(edge)), edge.T), shape=(len(p), len(p)))
    return dict(
        boundary=int(sum(counts == 1)),
        nonManifold=int(sum(counts > 2)),
        components=int(connected_components(graph, directed=False, return_labels=False)),
    )


class Volume:
    """Smooth union of elliptical muscle bellies with a bone owner per field."""

    def __init__(self):
        self.forms = []
        self.cuts = []

    def muscle(self, bone, a, b, radius, k=0.022, axis=(1, 0, 0)):
        a, b = np.asarray(a), np.asarray(b)
        mid = (a + b) * 0.5
        d = unit(b - a)
        if np.linalg.norm(d) < 0.99:
            d = np.array([0.0, 1.0, 0.0])
        if abs(d @ axis) > 0.93:
            axis = (0, 0, 1) if abs(d[2]) < 0.9 else (0, 1, 0)
        across = unit(np.cross(d, axis))
        r = np.broadcast_to(radius, (2,))
        radii = np.array([r[0], r[1], np.linalg.norm(a - b) * 0.5 + 0.69 * min(r)])
        frame = np.stack([np.cross(across, d), across, d], axis=1) / radii
        extent = np.linalg.norm(frame * radii**2, axis=1) + k + 0.03
        self.forms.append((bone, mid, frame, min(radii), extent, k))

    def carve(self, center, radii, softness=0.004):
        """Subtract an ellipsoid from the continuous solid before triangulation."""
        c, r = np.asarray(center, float), np.asarray(radii, float)
        ensure(c.shape == r.shape == (3,) and np.isfinite(c).all() and
               np.isfinite(r).all() and min(r) > 0 and softness > 0, "Invalid sculpt cut")
        self.cuts.append((c, r, softness))

    def sculpt(self, rig, target=22000, step=0.011, remesh=None):
        low = np.min([c - e for _, c, _, _, e, _ in self.forms], 0)
        high = np.max([c + e for _, c, _, _, e, _ in self.forms], 0)
        shape = np.ceil((high - low) / step).astype(int) + 1
        ensure(np.prod(shape) < 32e6, "Sculpt volume too large")
        grid = np.ones(shape, dtype=np.float32)
        for _, c, frame, s, e, k in self.forms:
            lo = np.maximum(0, np.floor((c - e - low) / step).astype(int))
            hi = np.minimum(shape, np.ceil((c + e - low) / step).astype(int) + 1)
            region = tuple(map(slice, lo, hi))
            p = np.moveaxis(np.indices(hi - lo, dtype=np.float32), 0, -1)
            q = ((p + lo) * step + low - c) @ frame
            dist = (np.linalg.norm(q, axis=-1) - 1) * s
            old = grid[region]
            old[:] = np.minimum(old, dist) - np.maximum(k - abs(old - dist), 0) ** 2 / (4 * k)
        for c, r, k in self.cuts:
            extent = r + k + 0.025
            lo = np.maximum(0, np.floor((c - extent - low) / step).astype(int))
            hi = np.minimum(shape, np.ceil((c + extent - low) / step).astype(int) + 1)
            if np.any(hi <= lo):
                continue
            region = tuple(map(slice, lo, hi))
            p = np.moveaxis(np.indices(hi - lo, dtype=np.float32), 0, -1)
            q = ((p + lo) * step + low - c) / r
            inverse = (1 - np.linalg.norm(q, axis=-1)) * min(r)
            old = grid[region]
            old[:] = np.maximum(old, inverse) + np.maximum(k - abs(old - inverse), 0) ** 2 / (4 * k)
        data = vtkImageData()
        data.SetDimensions(*map(int, shape))
        data.SetSpacing(step, step, step)
        data.SetOrigin(*low)
        data.GetPointData().SetScalars(numpy_to_vtk(grid.ravel(order="F"), deep=True))
        contour = vtkFlyingEdges3D()
        contour.SetInputData(data)
        contour.SetValue(0, 0)
        contour.ComputeNormalsOff()
        contour.Update()
        initial = contour.GetOutput().GetNumberOfCells()
        ensure(initial > 0, "Empty sculpt")
        reduce = vtkDecimatePro()
        if remesh:
            reduce.SetInputData(remesh(contour.GetOutput(), step))
            initial = reduce.GetInput().GetNumberOfCells()
            ensure(initial > 0, "Empty remesh")
        else:
            reduce.SetInputConnection(contour.GetOutputPort())
        reduce.SetTargetReduction(max(0, 1 - target / initial))
        reduce.PreserveTopologyOn()
        reduce.SplittingOff()
        smooth = vtkWindowedSincPolyDataFilter()
        smooth.SetInputConnection(reduce.GetOutputPort())
        smooth.SetNumberOfIterations(15)
        smooth.SetPassBand(0.18)
        smooth.NormalizeCoordinatesOn()
        clean = vtkPolyDataNormals()
        clean.SetInputConnection(smooth.GetOutputPort())
        clean.SplittingOff()
        clean.ConsistencyOn()
        clean.AutoOrientNormalsOn()
        clean.Update()
        out = clean.GetOutput()
        p = vtk_to_numpy(out.GetPoints().GetData()).astype(float)
        t = vtk_to_numpy(out.GetPolys().GetConnectivityArray()).reshape(-1, 3).astype(int)
        # Re-evaluate the contributing anatomical fields on the final topology.
        # Diffuse weights only across actual surface edges, never between nearby limbs.
        field = np.full((len(p), len(rig.names)), 10.0)
        for bone, c, frame, s, e, k in self.forms:
            a = field[:, rig.names.index(bone)]
            dist = (np.linalg.norm((p - c) @ frame, axis=1) - 1) * s
            np.minimum(a, dist, out=a)
        w = np.exp((field.min(1, keepdims=True) - field) / 0.014)
        w /= w.sum(1, keepdims=True)
        for _ in range(4):
            ave = np.zeros_like(w)
            for i in range(3):
                np.add.at(ave, t[:, i], w[t[:, (i + 1) % 3]])
            w = w * 0.38 + 0.62 * ave / ave.sum(1, keepdims=True)
        self.stats = dict(sourceFaces=initial, finalFaces=len(t), voxelMm=step * 1000, **topology(p, t))
        if self.cuts:
            self.stats["subtractiveCuts"] = len(self.cuts)
        ensure(
            self.stats["components"] == 1 and not (self.stats["boundary"] or self.stats["nonManifold"]),
            "Disconnected or open organic surface. Adjust joint spacing or radii.",
        )
        return p, t, w


def sweep(points, radii, sides=9, flat=1, ridge=0, samples=2):
    """Capped curve with parallel transported sections. Each tip is a single vertex."""
    paths = np.asarray(points, float)
    ensure(
        len(paths) == len(radii)
        and len(paths) >= 2
        and np.min(np.linalg.norm(np.diff(paths, axis=0), axis=1)) > 0.0001,
        "Sweep controls",
    )
    ensure(isinstance(samples, int) and 2 <= samples <= 4, "Curve sampling budget")
    steps = samples * (len(paths) - 1) + 1
    u = np.linspace(0, len(paths) - 1, steps)
    c, width = np.split(
        PchipInterpolator(np.arange(len(paths)), np.column_stack([paths, radii]))(u), [3], axis=1
    )
    tangent = np.gradient(c, axis=0)
    a = np.arange(sides) * 2 * np.pi / sides
    grooves = 1 + ridge * np.cos(4 * a)
    guide = np.eye(3)[np.argmin(abs(tangent[0]))]
    p = [c[0] - unit(tangent[0]) * width[0] * 0.37]
    t = []
    for i, (center, delta, r) in enumerate(zip(c, tangent, width)):
        n = unit(delta)
        b = unit(np.cross(n, guide))
        guide = unit(np.cross(b, n))
        ring = np.outer(np.cos(a), guide) + np.outer(np.sin(a) * flat, b)
        p.extend(center + ring * r * grooves[:, None])
        for j in range(sides):
            x = 1 + i * sides + j
            y = 1 + i * sides + (j + 1) % sides
            if i == 0:
                t.append([0, y, x])
            else:
                t.extend([[x - sides, y - sides, x], [y - sides, y, x]])
            if i == steps - 1:
                t.append([x, y, sides * steps + 1])
    p.append(c[-1] + unit(tangent[-1]) * width[-1] * 0.6)
    return np.array(p), np.array(t)


class Parts:
    def __init__(self, rig):
        self.rig = rig
        self.groups = defaultdict(list)
        self.mats = {}

    def add(self, name, mat, p, t, bind):
        ensure(self.mats.setdefault(name, mat) == mat, "Mixed materials in " + name)
        if isinstance(bind, str):
            w = np.zeros((len(p), len(self.rig.names)))
            w[:, self.rig.names.index(bind)] = 1
        elif isinstance(bind, list):
            ids = [self.rig.names.index(b) for b in bind]
            d = np.linalg.norm(p[:, None] - self.rig.heads[ids], axis=-1)
            w = np.zeros((len(p), len(self.rig.names)))
            w[:, ids] = np.exp((d.min(1, keepdims=True) - d) / 0.043)
        else:
            w = bind
        self.groups[name].append((p, t, w))

    def curve(self, name, mat, bone, points, radii, **kw):
        if getattr(self.rig, "surface_quality", "legacy") == "detail_v1":
            kw = dict(kw, sides=min(64, 2 * kw.get("sides", 9)), samples=4)
        self.add(name, mat, *sweep(points, radii, **kw), bone)

    def mesh(self, name):
        points = []
        tri = []
        weights = []
        count = 0
        for p, t, w in self.groups[name]:
            points.append(p)
            tri.append(t + count)
            weights.append(w)
            count += len(p)
        return np.vstack(points), np.vstack(tri), np.vstack(weights)


def unwrap(p, t):
    # Split UVs by dominant face plane. Shared source indices keep normals and weights welded.
    a, b, c = p[t].transpose(1, 0, 2)
    axes = np.argmax(abs(np.cross(b - a, c - a)), axis=1)
    ids, reverse = np.unique(t + axes[:, None] * len(p), return_inverse=True)
    plane, src = np.divmod(ids, len(p))
    uv = np.take_along_axis(p[src], np.array([[2, 1], [0, 2], [0, 1]])[plane], axis=1)
    return src, reverse.reshape(t.shape), uv * 3.2
