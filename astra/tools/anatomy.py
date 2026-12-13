"""Astra anatomical reference. Keep every MPFB triangle, even below layered clothes."""

import numpy as np
from avatar import normalize

REGIONS = ("head", "neck", "torso", "shoulders", "forearms", "hands", "pelvis", "thighs", "shins", "feet")


def classify(body, points, weights):
    """Classify in the native bind pose, including fingers and toes."""
    j = body.j
    p = points.copy()
    p[:, 0] = abs(p[:, 0])
    x, y, z = p.T
    nearest = np.argmax(weights, axis=1)

    def beyond(parent, end, extra=0):
        axis = normalize(j[end] - j[parent])
        return (p - j[end]) @ axis >= extra

    region = np.full(len(p), "torso", dtype="U10")
    region[y < j["spine_01"][1]] = "pelvis"
    region[y < j["thigh_l"][1] - 0.095] = "thighs"
    region[y < j["calf_l"][1]] = "shins"
    region[y < j["foot_l"][1] + 0.006] = "feet"
    region[y > j["neck_01"][1] - 0.045] = "neck"
    region[y > j["head"][1] - 0.072] = "head"
    arm = (
        np.isin(nearest, [15, 16, 17, 18, 19, 20])
        | ((nearest >= 23) & (nearest < 53))
        | ((x > j["upperarm_l"][0] * 0.87) & (y > j["upperarm_l"][1] - 0.125))
    )
    region[arm] = "shoulders"
    region[arm & beyond("upperarm_l", "lowerarm_l")] = "forearms"
    hand = (x > j["hand_l"][0] * 0.77) & beyond("lowerarm_l", "hand_l", -0.033)
    region[hand] = "hands"
    return region


def lining(f, name, p, faces, skin, distance, amount, shade):
    """Cut along the zero contour in bind space. Share edge splits across faces."""
    a, b, c = p[faces].transpose(1, 0, 2)
    normals = np.zeros_like(p)
    np.add.at(normals, faces.ravel(), np.repeat(np.cross(b - a, c - a), 3, axis=0))
    normal = normalize(normals)
    edges = np.vstack([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    degree = np.bincount(edges[:, 0], minlength=len(p))
    q = p.copy()
    active = np.where(distance > 0)[0]
    for _ in range(5):
        total = np.zeros_like(p)
        np.add.at(total, edges[:, 0], q[edges[:, 1]])
        q[active] = 0.68 * q[active] + 0.32 * total[active] / np.maximum(1, degree[active, None])
    lift = np.maximum(0, ((p - q) * normal).sum(axis=1))
    # Shallow stress folds in the knit, fading near cut lines.
    x, y, z = p.T
    folds = 0.0019 * np.sin(134 * y + 10 * np.cos(x * 7) + 11 * z) * np.clip(distance / 0.06, 0, 1)
    q += normal * (amount + lift + folds)[:, None]
    inside = distance[faces] >= 0
    full = inside.all(axis=1)
    triangles = faces[full].tolist()
    split, points, weights = {}, [], []

    def crossing(i, k):
        pair = tuple(sorted((i, k)))
        if pair not in split:
            t = distance[i] / (distance[i] - distance[k])
            split[pair] = len(p) + len(points)
            points.append((1 - t) * q[i] + t * q[k])
            weights.append((1 - t) * skin[i] + t * skin[k])
        return split[pair]

    for face in faces[inside.any(axis=1) & ~full]:
        poly = []
        for i, k in zip(face, np.roll(face, -1)):
            if distance[i] >= 0:
                poly.append(i)
            if (distance[i] >= 0) != (distance[k] >= 0):
                poly.append(crossing(i, k))
        for i in range(1, len(poly) - 1):
            triangles.append([poly[0], poly[i], poly[i + 1]])
    pos = np.vstack((q, points))
    w = np.vstack((skin, weights))
    # Encode binding tape width (in metres) as the first UV component.
    uv = np.column_stack([np.r_[distance, np.zeros(len(points))], pos[:, 1]])
    colors = np.tile(shade, (len(pos), 1))
    f.mesh(name, "RibKnit", pos, triangles, uv=uv, weights=w, colors=colors, rough=0.91)
    f.doc["materials"][-1]["doubleSided"] = True
    return full


def build(f, gear, body):
    p, t, s, uv, w = body.mesh()
    j = body.j
    centers = p[s[t]].mean(axis=1)
    x, y, z = centers.T
    x = abs(x)
    regions = classify(body, centers, w[s[t]].mean(axis=1))
    assert set(regions) == set(REGIONS)
    hip = j["pelvis"][1]
    shoulder = j["upperarm_l"][1]
    female = body.id == "female"
    arms = np.isin(regions, ["hands", "forearms", "shoulders"])
    # Openings follow the subject's own waist, collar and shoulder landmarks.
    vx, vy, vz = p.T
    vx = abs(vx)
    waist = hip + 0.089 - 0.006 * np.cos(vx * 14)
    shorts_field = np.minimum.reduce([waist - vy, vy - hip + 0.265 - 0.017 * np.cos(vx * 18), 0.28 - vx])
    neck = np.sqrt((vx / 0.091) ** 2 + (np.minimum(0, vy - shoulder - 0.034) / 0.117) ** 2)
    armhole = (
        (j["upperarm_l"][0] - 0.03) - vx + 0.075 * np.clip((shoulder - 0.03 - vy) / 0.159, 0, 1) ** 2
    )
    top_field = np.minimum.reduce([vy - waist + 0.006, (neck - 1) * 0.09, armhole, shoulder + 0.11 - vy])
    top = lining(f, "BaseTop", p, s[t], w, top_field, 0.004, [0.072, 0.069, 0.061])
    shorts = lining(f, "BaseShorts", p, s[t], w, shorts_field, 0.006, [0.034, 0.037, 0.039])
    hand = regions == "hands"
    glove = p.copy()
    for side, sign in [("r", -1), ("l", 1)]:
        center = j["middle_01_" + side]
        take = sign * p[:, 0] > 0.3
        glove[take] = center + (p[take] - center) * 1.045
    gear.mesh("Gloves", "hide", glove, t[hand], s, uv, w, rough=0.48)
    # Coverage is metadata, independent of anatomical region and source topology.
    shirt = (y > hip + 0.088) & (y < j["neck_01"][1] - 0.085) & (x < j["lowerarm_l"][0] * 0.72)
    pants = ~arms & (y <= hip + 0.088) & (y > 0.085)
    covers = {
        "BaseTop": top,
        "BaseShorts": shorts,
        "Gloves": hand,
        "Shirt": shirt,
        "Pants": pants,
        "Boots": y < 0.085,
        "Treads": y < 0.178,
    }
    groups = {}
    for idx, region in enumerate(regions):
        keys = tuple(k for k, mask in covers.items() if mask[idx])
        groups.setdefault((str(region), keys), []).append(idx)
    runs, ordered = [], []
    for (region, keys), faces in sorted(groups.items()):
        runs.append([region, list(keys), len(ordered) * 3, len(faces) * 3])
        ordered.extend(faces)
    assert sorted(ordered) == list(range(len(t)))
    f.mesh("Body", "outlaw" if not female else "female", p, t[ordered], s, uv, w, rough=0.66)
    f.doc["nodes"][-1]["extras"] = {
        "regions": runs,
        "bodyHeight": round(float(np.ptp(p[s, 1])), 6),
        "soleOffset": round(float(p[s, 1].min()), 6),
    }
