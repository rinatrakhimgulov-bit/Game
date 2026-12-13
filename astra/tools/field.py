"""R10 garment projections on fitted MPFB geometry. Front and back share textile swatches."""

import numpy as np
from shapes import Parts, iron, trim, leather, carbon, linear


def project(p, kind, b):
    # Map 3D seam-to-seam bands to the usable fabric inside each reference cutout.
    x, y, z = p.T
    t = np.clip((y.max() - y) / np.ptp(y), 0, 1)
    if kind == "Shirt":
        v = 0.08 + 0.90 * t
        width = np.interp(t, [0, 0.19, 0.4, 0.7, 1], [0.14, 0.20, 0.2, 0.17, 0.18])
        span = np.interp(t, [0, 0.25, 0.64, 1], [0.24, 0.249, 0.23, 0.26])
        u = 0.5 + np.clip(x / width, -1, 1) * span
        v = np.maximum(0.158 - 0.22 * abs(x), v)
        sleeve = np.clip((abs(x) - 0.15) / 0.084, 0, 1)
        u = u + (0.5 + 0.7 * z + 0.23 * x - u) * sleeve
        v = v + (0.39 + t * 0.32 - v) * sleeve
    elif kind == "Weave":
        v = 0.047 + 0.909 * t
        axis = np.interp(t, [0, 0.28, 0.59, 1], [0.10, 0.131, 0.17, 0.20])
        reach = np.interp(t, [0, 0.28, 0.59, 1], [0.134, 0.124, 0.091, 0.077])
        middle = np.interp(t, [0, 0.28, 0.59, 1], [0.198, 0.25, 0.296, 0.341])
        width = np.interp(t, [0, 0.28, 0.59, 1], [0.176, 0.176, 0.125, 0.098])
        u = 0.5 + np.sign(x) * (middle + width * np.clip((abs(x) - axis) / reach, -1, 1))
    else:
        v = 0.046 + 0.897 * t
        center = abs(b.j["foot_l"][0])
        u = 0.5 + np.sign(x) * (0.351 + np.clip((abs(x) - center) / 0.069, -1, 1) * 0.067)
    return np.stack([u, 1 - v], 1)


def carapace(f):
    b = f.body
    j = b.j
    chest = "spine_03"
    y = j["upperarm_r"][1]
    hip = j["pelvis"][1]
    female = b.id == "female"
    # Continuous shaped vest with a curved neckline, raised rim and armpit relief.
    theta = np.arange(48) * np.pi / 24
    c = np.cos(theta)
    s = np.sin(theta)
    verts = []
    uv = []
    tri = []
    weights = []
    for row in range(25):
        t = row / 24
        upper = y + 0.028 - 0.087 * np.exp(-((s / 0.42) ** 2)) - 0.154 * abs(s) ** 6
        lower = hip + 0.095 + 0.021 * s**2
        h = upper + (lower - upper) * t
        w = np.interp(t, [0, 0.05, 0.30, 0.71, 0.97, 1], [0.169, 0.174, 0.196, 0.181, 0.18, 0.173])
        if female:
            w -= 0.011
        d = np.interp(t, [0, 0.025, 0.21, 0.76, 0.98, 1], [0.125, 0.14, 0.164, 0.142, 0.146, 0.138])
        if female:
            d += 0.023 * np.exp(-(((t - 0.33) / 0.24) ** 2))
        depth = 0.035 + d * np.sign(c) * abs(c) ** 0.76
        u = 0.5 + s * np.interp(t, [0, 0.22, 0.79, 1], [0.339, 0.38, 0.34, 0.36])
        v = 0.19 + 0.585 * t - 0.16 * np.exp(-(((abs(s) - 0.72) / 0.28) ** 2)) * (1 - t) ** 5
        for a in range(48):
            i = len(verts)
            if row:
                k = i + 1 if a < 47 else i - 47
                tri.extend([[i, k, k - 48], [i, k - 48, i - 48]])
            verts.append([s[a] * w, h[a], depth[a]])
            uv.append([u[a], 1 - v[a]])
            wgt = np.zeros(55)
            wgt[b.names.index(chest)] = min(1, (1 - t) * 2.65)
            wgt[b.names.index("spine_01")] = 1 - wgt.sum()
            weights.append(wgt)
    f.mesh("Hauberk", b.id + "vest", verts, tri, uv=np.array(uv), weights=weights, metal=0.28, rough=0.6)
    p = Parts(f)
    for sign in (-1, 1):
        p.band(
            [sign * 0.112, y - 0.045, 0.024],
            [0.032, 0.113, 0.132],
            leather,
            chest,
            (0, 0, -sign * 13),
            corner=0.43,
        )
        p.band(
            [sign * 0.119, y - 0.037, 0.154],
            [0.034, 0.022, 0.006],
            iron,
            chest,
            (0, 0, -sign * 15),
            corner=0.37,
        )
        for k in (-1, 1):
            p.band([sign * 0.119 + 0.016 * k, y - 0.035, 0.163], [0.003, 0.009, 0.002], trim, chest, n=8)
        p.band(
            [sign * 0.145, y - 0.238, 0.135],
            [0.029, 0.056, 0.021],
            carbon,
            chest,
            (-8, sign * 31, -8 * sign),
            corner=0.34,
        )
        for i in range(3):
            p.band(
                [sign * 0.161, y - 0.19 - 0.04 * i, 0.144],
                [0.03, 0.007, 0.012],
                leather,
                chest,
                (0, sign * 33, 0),
                corner=0.42,
            )
    p.finish("Webbing", metal=0.19, rough=0.68)


def field_tools(f):
    j = f.body.j
    p = Parts(f)
    a = j["head"]
    p.band(a + [0, -0.024, 0.09], [0.074, 0.056, 0.056], carbon, "head", (-21, 0, 0), corner=0.65)
    for s in (-1, 1):
        for i in range(3):
            p.band(
                a + [s * (0.047 + i * 0.008), -0.037, 0.125 + i * 0.01],
                [0.034 - 0.004 * i, 0.011, 0.036 - 0.004 * i],
                [iron, leather, carbon][i],
                "head",
                (89, 33 * s, 0),
                n=20,
            )
        for i in range(5):
            p.band(
                a + [s * 0.071, -0.048 + i * 0.006, 0.151],
                [0.014, 0.0013, 0.003],
                iron,
                "head",
                (0, 33 * s, 0),
                n=8,
            )
        p.band(
            a + [s * 0.074, -0.005, 0.047], [0.008, 0.01, 0.063], carbon, "head", (12, -s * 12, 0), n=12
        )
    p.finish("Breather", metal=0.37, rough=0.52)
    p.band(a + [0, -0.017, 0.104], [0.068, 0.064, 0.053], iron, "head", (-18, 0, 0), corner=0.56)
    for i in range(6):
        p.band(
            a + [0, -0.016 - i * 0.008, 0.16 - i * 0.002],
            [0.042 - i * 0.004, 0.002, 0.003],
            carbon,
            "head",
            n=10,
        )
    p.finish("GuardMask", metal=0.55, rough=0.33)
    p.band(a + [-0.036, 0.039, 0.096], [0.031, 0.03, 0.021], iron, "head", (90, 0, 0))
    p.band(a + [-0.036, 0.039, 0.119], [0.019, 0.005, 0.019], "bf6635", "head", (90, 0, 0))
    p.finish("Optic", metal=0.39, rough=0.25)


def tendrils(f):
    b = f.body
    p = Parts(f)
    a = b.j["spine_03"]
    rng = np.random.default_rng(42)
    for n in range(24):
        side = 1 if n % 2 else -1
        length = rng.uniform(0.22, 0.58)
        start = a + [side * rng.uniform(0.03, 0.16), rng.uniform(0.09, 0.365), -0.061]
        radii = rng.uniform(0.009, 0.025)
        phase = np.arange(7) * np.pi * 2 / 7
        rings = []
        color = []
        offset = rng.uniform(0, 6)
        for t in np.linspace(0, 1, 16):
            mid = start + [
                side * (0.04 * t + 0.045 * np.sin(offset + 5 * t)),
                length * (0.61 + np.sin(n)) * 0.66 * t - 0.15 * t * t + 0.052 * np.cos(offset + 6 * t),
                -length * t,
            ]
            thickness = radii * (1 - 0.98 * t) * (0.93 + 0.15 * np.sin(56 * t))
            rings.append(mid + thickness * np.stack([np.cos(phase), -np.sin(phase), np.zeros(7)], 1))
            color.append("9b362a" if n % 5 == 1 else ("5d2622" if t < 0.7 else "311815"))
        p.add(rings, "spine_03", color)
    p.finish("Filaments", "sinew", metal=0.15, rough=0.29)
