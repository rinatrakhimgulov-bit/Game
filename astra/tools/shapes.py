"""Bind-space costume pieces, creature growths and rigid fantasy props."""

import numpy as np
from scipy.spatial.transform import Rotation
from avatar import normalize
from glb import File


def linear(color):
    return (np.array(list(bytes.fromhex(color))) / 255.0) ** 2.2


iron = "4e575d"
trim = "b59669"
carbon = "242728"
leather = "614c3a"
rust = "7d3623"
glass = "4bded9"


class Parts:
    def __init__(self, f):
        self.f = f
        self.vertices = []
        self.triangles = []
        self.colors = []
        self.bones = []

    def add(self, rings, bone, color, capped=True):
        rows, n, _ = np.shape(rings)
        s = len(self.vertices)
        self.vertices.extend(np.reshape(rings, (-1, 3)))
        self.bones.extend([bone] * (rows * n))
        for row in range(rows):
            col = color if isinstance(color, str) else color[row]
            self.colors.extend([linear(col)] * n)
            for i in range(n):
                a = s + row * n + i
                b = s + row * n + (i + 1) % n
                if row:
                    self.triangles.extend([[a - n, b - n, b], [a - n, b, a]])
                elif capped and 0 < i < n - 1:
                    k = s + (rows - 1) * n
                    self.triangles.extend([[s, b, a], [k, k + i, k + i + 1]])

    def band(self, center, size, color, bone=None, rotation=(0, 0, 0), n=20, corner=1):
        p = np.arange(n) * np.pi * 2 / n
        outline = np.stack([np.sin(p), np.zeros(n), np.cos(p)], axis=1)
        outline = np.sign(outline) * abs(outline) ** corner
        x, y, z = size
        rings = [
            outline * [x * w, 0, z * w] + [0, h * y, 0]
            for h, w in [(-1, 0.9), (-0.78, 1), (0.78, 1), (1, 0.9)]
        ]
        rot = Rotation.from_euler("xyz", rotation, degrees=True)
        self.add(rot.apply(np.reshape(rings, (-1, 3))).reshape(-1, n, 3) + center, bone, color)

    def finish(self, name, material="patina", **kw):
        w = None
        if self.f.body:
            b = self.f.body
            w = np.eye(len(b.names))[[b.names.index(x) for x in self.bones]]
        xyz = np.asarray(self.vertices)
        uv = np.column_stack([xyz[:, 0] + 0.68 * xyz[:, 2], xyz[:, 1] + xyz[:, 2] * 0.43]) * 1.9
        self.f.mesh(name, material, xyz, self.triangles, uv=uv, weights=w, colors=self.colors, **kw)
        self.__init__(self.f)


def costume(f, base):
    b = f.body
    j = b.j
    p = Parts(f)
    chest = "spine_03"
    hip = "pelvis"
    y = j["upperarm_r"][1]
    female = b.id == "female"
    belt = Parts(base)
    cy = j[hip][1] + 0.058
    # Open waist loops contoured around the body. A capped cylinder would
    # run two discs straight through the hips, even under an opaque garment.
    from surface import Surface

    xyz, faces, source, _, _ = b.mesh()
    torso = Surface(xyz, source[faces])
    theta = np.arange(48) * np.pi / 24
    for half, clearance, color in [
        (0.036 if female else 0.044, 0.026, carbon),
        (0.023 if female else 0.029, 0.031, leather),
    ]:
        rings = []
        for t in [-1, -0.82, 0.82, 1]:
            ring = np.stack(
                [0.20 * np.sin(theta), np.full(48, cy + t * half), 0.03 + 0.16 * np.cos(theta)], axis=1
            )
            for _ in range(3):
                _, n, gap, _, _ = torso.nearest(ring)
                ring += (clearance - 0.002 * abs(t) ** 6 - gap)[:, None] * n
            rings.append(ring)
        belt.add(rings, hip, color, capped=False)
    first_pouch = len(belt.vertices)
    belt.band([0, cy, 0.18], [0.039, 0.028, 0.01], trim, hip, corner=0.26)
    belt.band([0, cy, 0.191], [0.027, 0.017, 0.003], iron, hip, corner=0.33)
    for sign in (-1, 1):
        for i in range(2):
            c = [sign * (0.103 + i * 0.061), cy - 0.014, 0.162 - i * 0.043]
            belt.band(
                c,
                [0.032, 0.05, 0.021],
                leather if i else carbon,
                hip,
                (0, sign * (20 + i * 20), 0),
                corner=0.3,
            )
            belt.band(
                np.add(c, [sign * 0.009, 0.019, 0.016]),
                [0.033, 0.017, 0.008],
                iron,
                hip,
                (0, sign * (20 + i * 20), 0),
                corner=0.45,
            )
    if female:
        # Match the waist: compact utility belt, smaller buckle and pouch bulk.
        v = np.asarray(belt.vertices)
        v[first_pouch:, 0] *= 0.94
        v[first_pouch:, 1] = cy + (v[first_pouch:, 1] - cy) * 0.79
        v[first_pouch:, 2] += 0.009
        belt.vertices = v.tolist()
    # Translate each pouch as a unit until its nearest point clears the waist.
    v = np.asarray(belt.vertices)
    for start in range(first_pouch, len(v), 160):
        pair = v[start : start + 160]
        for _ in range(3):
            _, n, gap, _, _ = torso.nearest(pair)
            i = np.argmin(gap)
            pair += max(0, 0.021 - gap[i]) * n[i]
    belt.vertices = v.tolist()
    belt.finish("Belt", metal=0.21)
    # Light expedition harness and worn asymmetric shoulder cover.
    z = 0.173 if female else 0.157
    # Carry the strap behind the lower pouch and around the far side of the torso.
    p.band([-0.119, y - 0.303, 0.029], [0.048, 0.043, 0.144], leather, chest, (0, -9, -28), corner=0.57)
    p.band([-0.005, y - 0.129, -0.081], [0.033, 0.213, 0.015], leather, chest, (0, 0, -34), corner=0.32)
    p.band([0.013, y - 0.131, z], [0.034, 0.23, 0.015], leather, chest, (-6, 0, -34), corner=0.25)
    p.band([0.019, y - 0.119, z + 0.013], [0.028, 0.208, 0.005], carbon, chest, (-6, 0, -34), corner=0.34)
    p.band([0.068, y - 0.055, z + 0.01], [0.039, 0.028, 0.012], trim, chest, (-6, 0, -34), corner=0.22)
    p.band(
        [0.068, y - 0.055, z + 0.024], [0.027, 0.017, 0.004], leather, chest, (-6, 0, -34), corner=0.28
    )
    p.band(
        [-0.081, y - 0.252, z + 0.029], [0.062, 0.059, 0.023], leather, chest, (-4, 0, -24), corner=0.24
    )
    p.band([-0.075, y - 0.24, z + 0.052], [0.062, 0.025, 0.009], iron, chest, (-4, 0, -24), corner=0.24)
    p.band([0.12, y - 0.023, 0.027], [0.033, 0.088, 0.131], leather, chest, (0, 0, -8), corner=0.4)
    for i in range(2):
        p.band(
            j["upperarm_r"] + [-0.021 - i * 0.032, 0.017 - 0.046 * i, 0],
            [0.095, 0.043, 0.115],
            [carbon, leather, iron, trim] if i == 0 else leather,
            "upperarm_r",
            (0, 0, -36),
            corner=0.7,
        )
    p.finish("Harness", metal=0.22, rough=0.65)
    # Tapered layered carrier, front buckles, collar and utility belt.
    for sign, side in [(1, "l"), (-1, "r")]:
        p.band(
            [sign * 0.108, y - 0.064, 0.035],
            [0.034, 0.118, 0.139],
            carbon,
            chest,
            (0, 0, -sign * 8),
            corner=0.37,
        )
        p.band([sign * 0.102, y - 0.038, 0.177], [0.025, 0.032, 0.01], leather, chest, corner=0.25)
        p.band([sign * 0.102, y - 0.04, 0.187], [0.026, 0.006, 0.003], trim, chest, corner=0.26)
    z = 0.036 if female else 0.018
    p.band([0, y - 0.15, z], [0.184, 0.15, 0.156], carbon, chest, corner=0.65)
    for i in range(3):
        p.band(
            [0, y - 0.108 - i * 0.063, z + 0.139 - i * 0.013],
            [0.126 - 0.008 * i, 0.049, 0.036],
            iron,
            chest,
            (-8, 0, 0),
            corner=0.47,
        )
    for i in range(3):
        p.band(
            [-0.065 + i * 0.023, y - 0.09, z + 0.176],
            [0.007, 0.014, 0.003],
            trim,
            chest,
            (0, 0, -17),
            n=8,
            corner=0.45,
        )
    p.finish("Carrier", metal=0.34, rough=0.52)
    for sign, side in [(1, "l"), (-1, "r")]:
        shoulder = "upperarm_" + side
        for i in range(3):
            p.band(
                j[shoulder] + [sign * (0.02 + i * 0.03), 0.019 - 0.037 * i, 0],
                [0.103 - i * 0.009, 0.046, 0.128 - 0.009 * i],
                [iron, trim, iron, iron] if i == 0 else iron,
                shoulder,
                (0, 0, sign * 36),
                corner=0.71,
            )
        p.band(
            j["lowerarm_" + side] + [sign * 0.07, -0.066, 0.099],
            [0.076, 0.088, 0.071],
            iron,
            "lowerarm_" + side,
            (-55, 0, sign * 44),
            corner=0.75,
        )

    p.finish("Pauldrons", metal=0.55, rough=0.39)
    # Irregular folds around the neck. Close the inner edge under the collar.
    a = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    rings = []
    for i, (r, h) in enumerate(
        [
            (0.143, -0.006),
            (0.158, 0.008),
            (0.149, 0.02),
            (0.155, 0.028),
            (0.138, 0.041),
            (0.149, 0.05),
            (0.127, 0.072),
            (0.128, 0.081),
            (0.106, 0.092),
            (0.069, 0.084),
            (0.057, 0.014),
        ]
    ):
        radius = r + 0.008 * np.sin(a * 3 + i * 0.3) + 0.007 * np.cos(a * 4 - i * 0.2)
        drop = (
            (0.065 - 0.006 * i) * np.cos(a) ** 3 + 0.01 * np.sin(3 * a + i * 0.47) + 0.009 * np.sin(a * 2)
        )
        rings.append(
            np.stack([radius * np.sin(a), y + h + 0.027 - drop, 0.03 + radius * np.cos(a)], axis=1)
        )
    p.add(
        rings,
        chest,
        [
            "441817",
            "813127",
            "471d19",
            "993d26",
            "65221a",
            "9c3c27",
            "61221c",
            "903a20",
            "672819",
            "301a16",
            "2b1410",
        ],
    )
    p.finish("Cowl", "fabric")
    for sign, side in [(1, "l"), (-1, "r")]:
        thigh = "thigh_" + side
        leg = "calf_" + side
        p.band(j[thigh] + [sign * 0.01, -0.201, 0.043], [0.121, 0.027, 0.122], leather, thigh)
        p.band(j[thigh] + [sign * 0.12, -0.212, 0.019], [0.035, 0.097, 0.068], carbon, thigh, corner=0.37)
        p.band(j[leg] + [0, -0.015, 0.002], [0.092, 0.04, 0.099], leather, leg)
        p.band(j[leg] + [0, -0.02, 0.079], [0.085, 0.098, 0.039], iron, leg, corner=0.58)
        p.band(j[leg] + [0, -0.014, 0.107], [0.066, 0.071, 0.02], carbon, leg, corner=0.56)
    p.finish("Greaves", metal=0.22, rough=0.55)
    for sign, side in [(1, "l"), (-1, "r")]:
        p.band(j["hand_" + side], [0.057, 0.042, 0.053], carbon, "lowerarm_" + side, (-55, 0, sign * 44))
        p.band(j["hand_" + side], [0.058, 0.01, 0.054], trim, "lowerarm_" + side, (-55, 0, sign * 44))
    p.finish("Cuffs", metal=0.28, rough=0.53)
    for sign in (-1, 1):
        center = j["head"] + [sign * 0.089, 0.014, 0]
        p.band(center, [0.025, 0.065, 0.052], carbon, "head", corner=0.63)
        p.band(center + [sign * 0.02, 0, 0], [0.014, 0.043, 0.041], iron, "head", corner=0.52)
        p.band(center + [sign * 0.035, 0, 0], [0.004, 0.003, 0.026], trim, "head")
    p.finish("Comms", metal=0.42)
    p.band(j["head"] + [0, 0.037, 0.111], [0.099, 0.028, 0.056], "172a30", "head", (3, 0, 0), corner=0.56)
    p.finish("Visor", metal=0.66, rough=0.21)
    p.band(j["head"] + [0, 0.038, 0.164], [0.062, 0.003, 0.005], glass, "head")
    p.finish("Lenses", "lights", emissive=[0.03, 0.82, 1])


def mutation(f):
    j = f.body.j
    p = Parts(f)
    for s, side in [(1, "l"), (-1, "r")]:
        for i in range(5):
            a = j["upperarm_" + side] + [-s * 0.026, -0.036 * i, -0.041]
            angle = 1.1 - 0.27 * i
            d = (
                np.array([s * (0.52 + i * 0.06), np.sin(angle), -1])
                * (0.178 - 0.021 * i)
                * (0.72 if s == 1 else 1)
            )
            # Curved osteophytes with asymmetric growth.
            r = 0.057 - 0.006 * i
            phase = np.arange(9) * np.pi * 2 / 9
            axis = normalize(np.cross(d, [1, 0, 0]))
            other = normalize(np.cross(d, axis))
            rings = [
                a
                + t * d
                + [0, 0.09 * t * t, 0]
                + r * (1 - t) ** 1.48 * (axis * np.cos(phase)[:, None] + other * np.sin(phase)[:, None])
                for t in (0, 0.18, 0.26, 0.54, 0.79, 0.999)
            ]
            p.add(rings, "spine_03", ["27171a", "912b1e", "452521", "291c1c", "594135", "d3a379"])
        for digit in ["index", "middle", "ring", "pinky"]:
            tip = digit + "_03_" + side
            a = j[tip]
            d = normalize(a - j[digit + "_02_" + side])
            h = np.arange(7) * 2 * np.pi / 7
            rings = [
                a
                + t * d * 0.116
                + [-s * 0.036 * t * t, 0, 0]
                + 0.014 * (1 - t) * np.stack([np.sin(h) * s, np.cos(h), np.zeros(7)], 1)
                for t in (0, 0.4, 0.7, 0.999)
            ]
            if s == 1:
                rings = [ring[::-1] for ring in rings]
            p.add(rings, tip, ["3d1c19", "241718", "805a43", "d2b380"])
    p.finish("Growths", "chitin", metal=0.23, rough=0.38)
    for s in (-1, 1):
        p.band(
            j["eye_l" if s > 0 else "eye_r"] + [0, 0, 0.017],
            [0.031, 0.007, 0.023],
            "ff9821",
            "head",
            (0, 0, s * 21),
        )
    p.finish("Embers", "hot", emissive=[1, 0.085, 0.003])


def prop(name, pulse):
    f = File()
    p = Parts(f)
    for i in range(10):
        p.band([0, -0.064 + i * 0.014, 0], [0.017, 0.008, 0.021], carbon if i % 2 else leather, n=10)
    p.band([0, -0.08, 0], [0.023, 0.014, 0.024], trim)
    p.band([0, 0.076, 0], [0.025, 0.018, 0.083], iron, corner=0.46)
    p.band([0, 0.092, 0], [0.026, 0.01, 0.042], trim, corner=0.51)
    p.finish("Wrap", "hardware", metal=0.31)
    sections = (
        [
            (0.097, 0.034, 0),
            (0.13, 0.04, 0),
            (0.39, 0.04, 0.019),
            (0.463, 0.026, 0.037),
            (0.54, 0.001, 0.018),
        ]
        if pulse
        else [
            (0.097, 0.023, 0),
            (0.12, 0.032, 0.004),
            (0.307, 0.031, 0),
            (0.376, 0.021, 0.011),
            (0.443, 0.001, 0.019),
        ]
    )
    if name == "salvage":
        sections = [
            (0.097, 0.024, 0),
            (0.125, 0.029, 0.005),
            (0.30, 0.037, 0.014),
            (0.424, 0.048, 0.026),
            (0.45, 0.046, 0.021),
            (0.485, 0.021, 0.005),
            (0.495, 0.001, -0.012),
        ]
    outline = np.array(
        [[0, 1], [0.81, 0.67], [1, 0], [0.66, -0.8], [0, -1], [-0.66, -0.8], [-1, 0], [-0.81, 0.67]]
    )
    p.add(
        [
            np.stack([outline[:, 0] * min(0.012, w), np.full(8, y), z + w * outline[:, 1]], 1)
            for y, w, z in sections
        ],
        None,
        "a5b0b3",
    )
    p.colors = [
        linear(x)
        for x in ["fcf7db", "97a2a3", "353e45", "6b7273", "ccd1ca", "6b7273", "353e45", "97a2a3"]
    ] * len(sections)
    p.finish("Edge", "patina" if name == "salvage" else "steel", metal=0.55, rough=0.36)
    if pulse:
        p.band([0, 0.257, 0.01], [0.013, 0.126, 0.005], glass, None, (4, 0, 0), n=8)
        p.finish("Flux", "lights", emissive=[0.01, 0.88, 1])
    f.save("weapons/" + name + ".glb")
