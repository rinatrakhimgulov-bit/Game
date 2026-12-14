"""Exact nearest triangle, smooth oriented gap and triangle contacts for the offline tools."""

import numpy as np
from vtkmodules.vtkCommonCore import vtkPoints, reference
from vtkmodules.vtkCommonDataModel import vtkCellArray, vtkPolyData, vtkStaticCellLocator
from vtkmodules.vtkCommonTransforms import vtkTransform
from vtkmodules.vtkFiltersModeling import vtkCollisionDetectionFilter
from vtkmodules.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray
from avatar import normalize


def dot(a, b):
    return np.einsum("ij,ij->i", a, b)


def normals(points, faces):
    a, b, c = points[faces].transpose(1, 0, 2)
    result = np.zeros_like(points, dtype=float)
    np.add.at(result, faces.ravel(), np.repeat(np.cross(b - a, c - a), 3, axis=0))
    return normalize(result)


def poly(points, faces):
    vertices = vtkPoints()
    vertices.SetData(numpy_to_vtk(np.asarray(points, dtype=float), deep=True))
    cells = vtkCellArray()
    cells.SetData(3, numpy_to_vtkIdTypeArray(np.asarray(faces, dtype=np.int64).ravel(), deep=True))
    data = vtkPolyData()
    data.SetPoints(vertices)
    data.SetPolys(cells)
    return data


def contacts(a, b):
    """IDs of intersecting triangle pairs. No assumptions about closed garments."""
    collision = vtkCollisionDetectionFilter()
    for i, mesh in enumerate((a, b)):
        collision.SetInputData(i, mesh)
        collision.SetTransform(i, vtkTransform())
    collision.SetBoxTolerance(0)
    collision.SetCellTolerance(0)
    collision.SetCollisionModeToAllContacts()
    collision.Update()
    ids = [collision.GetContactCells(i) for i in [0, 1]]
    return np.array(
        [[x.GetValue(k) for x in ids] for k in range(collision.GetNumberOfContacts())], dtype=int
    ).reshape(-1, 2)


class Surface:
    def __init__(self, points, faces, n=None):
        self.p = np.asarray(points, dtype=float)
        self.t = faces
        self.n = normals(self.p, faces) if n is None else n
        self.poly = poly(self.p, self.t)
        self.tree = vtkStaticCellLocator()
        self.tree.SetDataSet(self.poly)
        self.tree.BuildLocator()

    def nearest(self, points):
        contact = np.zeros_like(points, dtype=float)
        ids = np.empty(len(points), int)
        face, sub, d2 = reference(0), reference(0), reference(0.0)
        q = [0.0, 0.0, 0.0]
        for k, v in enumerate(points):
            self.tree.FindClosestPoint(v, q, face, sub, d2)
            contact[k] = q
            ids[k] = int(face)
        indices = self.t[ids]
        a, b, c = self.p[indices].transpose(1, 0, 2)
        u, v, w = b - a, c - a, contact - a
        uv = dot(u, v)
        uu, vv = dot(u, u), dot(v, v)
        den = np.maximum(uu * vv - uv * uv, 1e-22)
        x = (dot(w, u) * vv - dot(w, v) * uv) / den
        y = (dot(w, v) * uu - dot(w, u) * uv) / den
        bary = np.clip(np.column_stack([1 - x - y, x, y]), 0, 1)
        bary /= bary.sum(axis=1, keepdims=True)
        n = normalize(blend(self.n, indices, bary))
        gap = dot(points - contact, n)
        return contact, n, gap, indices, bary


def blend(values, indices, bary):
    return np.einsum("ijk,ij->ik", values[indices], bary)


def stats(surface, points, faces, limit):
    gap = surface.nearest(points)[2]
    collisions = contacts(poly(points, faces), surface.poly)
    return dict(
        vertices=len(points),
        belowSurface=int((gap < -0.0002).sum()),
        aboveLimit=int((gap > limit).sum()),
        gapMm=np.round(np.percentile(gap, [0, 50, 100]) * 1000, 3).tolist(),
        crossingFaces=np.unique(collisions[:, 0]).tolist(),
    )
