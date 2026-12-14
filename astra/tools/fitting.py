"""Local contact solver. Units are metres. Run offline, never in the render loop."""

import numpy as np
from surface import Surface, blend, contacts, poly
from avatar import normalize


def midpoint(p, faces, weights):
    """Refine only the sparse cargo pattern, retaining joint interpolation."""
    edges, inverse = np.unique(
        np.sort(faces[:, [[0, 1], [1, 2], [2, 0]]], axis=2).reshape(-1, 2), axis=0, return_inverse=True
    )
    x, y, z = inverse.reshape(-1, 3).T + len(p)
    a, b, c = faces.T
    t = np.array([[a, x, z], [x, b, y], [z, y, c], [x, y, z]]).transpose(0, 2, 1).reshape(-1, 3)
    return (np.vstack([p, p[edges].mean(axis=1)]), t, np.vstack([weights, weights[edges].mean(axis=1)]))


def project_contact(surface, points, faces, min_gap, max_gap, passes=6):
    # Weld UV splits for solving only. The original UV/indices remain intact.
    p, ids = np.unique(points, axis=0, return_inverse=True)
    ids = ids.ravel()
    t = ids[faces]
    edges = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    edges = np.vstack([edges, edges[:, ::-1]])
    degree = np.maximum(np.bincount(edges[:, 0], minlength=len(p)), 1)[:, None]
    x = p.copy()
    for step in range(passes):
        _, normal, gap, _, _ = surface.nearest(x)
        delta = (np.clip(gap, min_gap, max_gap) - gap)[:, None] * normal
        # A long edge can intersect even if neither endpoint is inside.
        hits = contacts(poly(x, t), surface.poly)
        if len(hits):
            vertices = np.unique(t[hits[:, 0]])
            delta[vertices] += normal[vertices] * 0.0018
        if not len(hits) and np.abs(delta).max() < 0.0001:
            break
        diff = x - p + delta
        adjacent = np.zeros_like(p)
        np.add.at(adjacent, edges[:, 0], diff[edges[:, 1]])
        smoothing = 0.38 if step < passes - 2 else 0.06
        x = p + (1 - smoothing) * diff + smoothing * adjacent / degree
    return x[ids]


def transfer(source, target, pts, subset):
    # Project to a triangle of the source pattern, transport its barycentric
    # location, normal offset and residual tangent across the shared topology.
    old = Surface(source.p, source.faces[subset], source.normal)
    base, n, height, idx, bary = old.nearest(pts)
    match = blend(target.p, idx, bary)
    new_n = normalize(blend(target.normal, idx, bary))
    tangent = pts - base - n * height[:, None]
    # Remove displacement normal to the destination tangent plane.
    tangent -= new_n * (tangent * new_n).sum(axis=1, keepdims=True)
    return match + new_n * height[:, None] + tangent


def skin_weights(surface, points, weights):
    _, _, _, ids, bary = surface.nearest(points)
    w = blend(weights, ids, bary)
    # The glTF writer selects the strongest four and normalizes them.
    return w


def foundation(b):
    pos, t, s, uv, w = b.mesh()
    return Surface(pos, s[t]), w


def field_fit(reference, name, p, t, s, uv, w, body):
    surface, body_weights = reference
    if name == "Pants":
        # Start with the garment already mapped by native MPFB triangle refs.
        # Avoid shrinking a female body inside the male outline.
        # Raise and taper the hem above the highest point of the ankle boots,
        # retaining the original knee position and the native trouser folds.
        y = p[:, 1].copy()
        p[:, 1] += 0.076 * np.clip((0.29 - y) / (0.29 - y.min()), 0, 1) ** 1.35
        p, t, w = midpoint(p, s[t], w)
        s = np.arange(len(p))
        gap, limit = (0.010, 0.023) if body.id == "female" else (0.011, 0.032)
    elif name == "Shirt":
        # Extend only the hem, preserving the sleeve/underarm bind pose.
        hip = body.j["pelvis"][1]
        x, y, z = p.T
        low = np.clip((hip + 0.19 - y) / 0.10, 0, 1) * (abs(x) < 0.20)
        p[:, 1] -= 0.059 * low
        gap, limit = 0.006, 0.035
    elif name == "Boots":
        gap, limit = 0.003, 0.036
    else:
        raise ValueError(name)
    used, idx = np.unique(s[t].ravel(), return_inverse=True)
    fitted = project_contact(surface, p[used], idx.reshape(-1, 3), gap, limit)
    if name in ("Shirt", "Pants"):
        # Maintain the layer order where the hem is tucked inside the waistband.
        _, normal, depth, _, _ = surface.nearest(fitted)
        band = np.clip((0.20 - (fitted[:, 1] - body.j["pelvis"][1])) / 0.082, 0, 1)
        if name == "Shirt":
            fitted += normal * (band * (0.014 - depth))[:, None]
        else:
            waist = np.clip((fitted[:, 1] - body.j["pelvis"][1] + 0.015) / 0.03, 0, 1)
            fitted += normal * (waist * np.maximum(0.020 - depth, 0))[:, None]
    p[used] = fitted
    if name != "Boots":
        # Follow the corresponding anatomy at bends. Retain the source rig at
        # ambiguous inner-leg and axillary points with multiple nearby limbs.
        native = w[used]
        projected = skin_weights(surface, fitted, body_weights)
        confidence = (np.abs(native - projected).sum(axis=1) < 0.9)[:, None]
        w[used] = np.where(confidence, 0.12 * native + 0.88 * projected, native)
    return p, t, s, uv, w
