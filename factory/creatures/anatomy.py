"""Anatomical landmarks in metres. +Z is forward, +Y is up."""

import numpy as np
from compile_asset import ensure, external, Mesh, load, HERE
from .geometry import Volume, Parts, unit

SIDES = [(-1, "_r"), (1, "_l")]


class Armature:
    def __init__(self):
        self.j = {}
        self.names = []
        self.parents = []
        self.chains = []

    @property
    def heads(self):
        return np.array(list(self.j.values()))

    def add(self, name, parent, p):
        ensure(name not in self.j and len(self.j) < 96, "Duplicate bone or >96 joints")
        self.j[name] = np.asarray(p, float)
        self.names.append(name)
        self.parents.append(self.names.index(parent) if parent else -1)
        return self.j[name]


class Rig(Armature):
    def __init__(self, job):
        super().__init__()
        self.quad = q = job["family"] == "grave_quadruped"
        self.surface_quality = job.get("surfaceQuality", "legacy")
        self.sculpt_profile = job.get("sculptProfile", "standard")
        self.hand_profile = job.get("handProfile", "standard")
        ensure(self.hand_profile == "standard" or not q, "Articulated hands require biped")
        self.garment_profile = job.get("garmentProfile", "none")
        ensure(self.garment_profile == "none" or not q, "Garment profile requires biped")
        ensure(self.sculpt_profile == "standard" or not q, "Withered skull requires biped")
        self.shape = a = {
            **dict.fromkeys(
                "spine chest shoulders pelvis legs arms bulk palm paw skull jaw".split(), 1.0
            ),
            "asymmetry": 0.0,
            "bend": 0.0,
            "digits": 3,
            "tail": 0,
            "wings": False,
            **job["shape"],
        }
        add = self.add
        add("Root", None, [0, 0, 0])
        hips = add("pelvis", "Root", [0, (0.72 if q else 0.938) * a["legs"], -0.33 if q else -0.075])
        waist = add(
            "waist",
            "pelvis",
            hips + ([0, 0.086, 0.315 * a["spine"]] if q else [0, 0.24 * a["spine"], -0.026]),
        )
        chest = add(
            "chest",
            "waist",
            waist + ([0, 0.03, 0.398 * a["spine"]] if q else [0, 0.292 * a["spine"], 0.076]),
        )
        neck = add("neck", "chest", chest + ([0, 0.019, 0.212] if q else [0, 0.126, 0.108]))
        head = add("head", "neck", neck + ([0, -0.045, 0.159] if q else [0, 0.047, 0.142]))
        add("jaw", "head", head + [0, -0.052, 0.041])
        for s, f in SIDES:
            hip = add("thigh" + f, "pelvis", hips + [s * 0.125 * a["pelvis"], -0.017, 0])
            knee = add(
                "calf" + f,
                "thigh" + f,
                [hip[0] + s * 0.077, hips[1] * 0.615, hips[2] + 0.196 + a["bend"]],
            )
            hock = add(
                "hock" + f,
                "calf" + f,
                [s * 0.211, hips[1] * 0.275, hips[2] - 0.107 + (s * 0.059 if not q else 0)],
            )
            add("foot" + f, "hock" + f, [s * 0.24, 0.077, hips[2] + (0.0 if q else 0.08 + s * 0.13)])
            shoulder = add(
                "upperarm" + f,
                "chest",
                chest + [s * (0.169 if q else 0.28) * a["shoulders"], 0.014, -0.008],
            )
            arm = a["arms"] * (1 - s * a["asymmetry"] * 0.44)
            if q:
                elbow = add(
                    "forearm" + f,
                    "upperarm" + f,
                    [shoulder[0] + s * 0.048, 0.5 * chest[1], shoulder[2] - 0.14 * arm],
                )
                add("wrist" + f, "forearm" + f, [s * 0.203, 0.218, shoulder[2] + 0.061 * arm])
                hand = add(
                    "hand" + f, "wrist" + f, [s * 0.215, 0.077, shoulder[2] + 0.117 * arm + s * 0.042]
                )
            else:
                elbow = add(
                    "forearm" + f,
                    "upperarm" + f,
                    shoulder + np.array([0.146 * s, -0.351, -0.089 - a["bend"]]) * arm,
                )
                hand = add("hand" + f, "forearm" + f, elbow + np.array([s * 0.039, -0.375, 0.279]) * arm)
                for i in range(a["digits"]):
                    off = i - (a["digits"] - 1) / 2
                    add(
                        "talon" + str(i) + f,
                        "hand" + f,
                        hand + np.array([s * off * (min(.045,.15/max(1,a["digits"]-1)) if self.hand_profile=="articulated_v2" else .045), -0.115, 0.056]) * a["palm"],
                    )
                if self.hand_profile in ("articulated_v1","articulated_v2"):
                    from .articulated_hand import add_hand_joints
                    add_hand_joints(self,s,f)
        tail = []
        for i in range(a["tail"]):
            t = (i + 1) / a["tail"]
            p = hips + [0.108 * np.sin(4 * t), -0.398 * np.sin(t * 2.7), -0.074 - (i + 1) * 0.119]
            n = "tail_tip" if i == a["tail"] - 1 else "tail_" + str(i)
            add(n, tail[-1] if tail else "pelvis", p)
            tail.append(n)
        self.tail = tail
        if tail:
            self.chains.append(tail)
        self.wings = []
        if a["wings"]:
            for s, f in SIDES:
                add("wing" + f, "chest", chest + [s * 0.129, 0.058, -0.096])
                add("wingtip" + f, "wing" + f, chest + [s * 0.455, 0.39, -0.27])
                self.wings.append(["wing" + f, "wingtip" + f])
            self.chains.extend(self.wings)



def body(r):
    a, j, q = r.shape, r.j, r.quad
    v = Volume()
    m = v.muscle
    h, w, c, n, b = [j[k] for k in ("pelvis", "waist", "chest", "neck", "head")]
    m("pelvis", h + [0, -0.046, 0], h + 0.35 * (w - h), [0.158 * a["pelvis"], 0.136])
    m("waist", h + 0.19 * (w - h), w + 0.42 * (c - w), [0.127 * a["bulk"], 0.122], 0.047)
    m("chest", w + 0.29 * (c - w), c, [0.22 * a["chest"], 0.21 if q else 0.161], 0.059)
    if r.garment_profile in ("scavenger_rags_v1", "scavenger_surface_v2", "scavenger_drape_v3", "scavenger_posefit_v4"):
        m("neck", c, n, [0.118, 0.106], 0.037)
        m("neck", n, b, [0.083, 0.089], 0.037)
    else:
        m("neck", c, n, [0.149, 0.136], 0.042)
        m("neck", n, b, [0.102, 0.108], 0.045)
    sz = a["skull"]
    if r.sculpt_profile in ("withered_skull_v1", "withered_skull_v2"):
        # Separate cranium, temporal region and short facial bridge.
        m("head", b + [0, 0.045, -0.061], b + [0, 0.079, 0.025], [0.100 * sz, 0.105], 0.016)
        m("head", b + [0, 0.025, -0.027], b + [0, -0.034, 0.064], [0.078 * sz, 0.071], 0.024)
        m("head", b + [0, 0.035, 0.063], b + [0, -0.018, 0.098], [0.031, 0.026], 0.010)
        for side in (-1, 1):
            m("head", b + [side * 0.064, 0.012, 0.008], b + [side * 0.052, -0.027, 0.079], [0.027, 0.031], 0.014)
    else:
        m("head", b + [0, 0.037, -0.056], b + [0, 0.009, 0.081], [0.102 * sz, 0.113 * sz], 0.016)
        m(
            "head",
            b + [0, 0.018, 0.046],
            b + [0, -0.014, (0.205 if q else 0.118) * a["jaw"]],
            [0.068 * sz, 0.044],
            0.016,
        )

    if r.sculpt_profile == "withered_skull_v2":
        # Integral brow and cheek volumes, instead of hard attached brow pieces.
        for side in (-1, 1):
            m("head", b + [side*.018,.060,.077], b + [side*.075,.053,.054], [.018,.025], .014)
            m("head", b + [side*.070,-.004,.045], b + [side*.046,-.030,.083], [.020,.025], .012)
            v.carve(b + [side*.046,.036,.107], [.032,.025,.061], .004)
            v.carve(b + [side*.068,-.017,.088], [.017,.018,.036], .004)
        v.carve(b + [0,-.013,.115], [.016,.024,.044], .004)
    for s, f in SIDES:
        side = 1 - s * a["asymmetry"]
        rad = a["bulk"] * side
        u, e, d = [j[k + f] for k in ("upperarm", "forearm", "hand")]
        thigh, knee, ankle, foot = [j[k + f] for k in ("thigh", "calf", "hock", "foot")]
        m("pelvis", h, thigh, 0.123, 0.051)
        m("thigh" + f, thigh, knee, [0.096 * rad, 0.11 * rad], 0.044)
        m("thigh" + f, thigh + [s * 0.024, 0, 0.045], knee + [0, 0.052, 0.054], 0.066 * rad, 0.022)
        m("calf" + f, knee, ankle, 0.054 * rad, 0.029)
        m(
            "calf" + f,
            knee + [0, -0.038, -0.049],
            0.49 * knee + 0.51 * ankle + [0, 0, -0.046],
            0.067 * rad,
            0.019,
        )
        m("hock" + f, ankle, foot, 0.044 * rad, 0.023)
        m("chest", c, u, 0.128 * rad, 0.046)
        m("chest", c + [0, 0.078, -0.027], u + [0, 0.036, -0.02], 0.086 * rad, 0.028)
        if not q:
            m(
                "chest",
                c + [s * 0.052, -0.038, 0.106],
                u + [0, -0.044, 0.064],
                [0.077, 0.071],
                0.023,
                axis=(0, 1, 0),
            )
            for i in range(3):
                pt = w + [s * 0.044, 0.097 - i * 0.077, 0.119]
                m("waist", pt, pt + [s * 0.027, 0.023, 0], 0.035 - i * 0.003, 0.012)
        m("upperarm" + f, u, u + 0.31 * (e - u), 0.122 * rad, 0.038)
        m("upperarm" + f, u + 0.16 * (e - u), e, 0.074 * rad, 0.03)
        m(
            "upperarm" + f,
            u + 0.24 * (e - u) + [0, 0, 0.048],
            e + 0.16 * (u - e) + [0, 0, 0.033],
            0.066 * rad,
            0.015,
        )
        wrist = j["wrist" + f] if q else d
        m("forearm" + f, e, wrist, 0.054 * rad, 0.026)
        m("forearm" + f, e, e + 0.59 * (wrist - e), [0.088 * rad, 0.085 * rad], 0.022)
        m("forearm" + f, e + [s * 0.057, 0, 0], wrist + [s * 0.03, 0, 0], 0.036 * rad, 0.014)
        if q:
            m("wrist" + f, wrist, d, 0.046 * rad, 0.021)
        else:
            m("hand" + f, d, d + [0, -0.107, 0.046], [0.087 * a["palm"], 0.055], 0.022)
        for k in ["foot", "hand"] if q else ["foot"]:
            p = j[k + f]
            m(
                k + f,
                p + [0, -0.016, -0.024],
                p + [0, -0.02, 0.087 * a["paw"]],
                [0.078 * a["paw"], 0.056],
                0.015,
            )
    return v


def appendages(parts):
    r = parts.rig
    a, j, q = r.shape, r.j, r.quad
    add = parts.curve
    b = j["head"]
    snout = (0.205 if q else 0.118) * a["jaw"]
    jaw = j["jaw"]
    for s, f in SIDES:
        # External cheek, eye socket, luminous nictitating eyes and split mandible.
        def at(x, y, z):
            return b + [s * x * a["skull"], y, z]

        add(
            "Visage",
            "chitin",
            "head",
            [
                at(0.045, 0.054, -0.031),
                at(0.093, 0.016, 0.051),
                at(0.072, -0.033, 0.112),
                at(0.101, -0.091, 0.081),
            ],
            [0.056, 0.042, 0.026, 0.004],
            ridge=0.15,
        )
        add(
            "Brow",
            "bone",
            "head",
            [
                at(0.014, 0.059, 0.131),
                at(0.069, 0.075, 0.099),
                at(0.099, 0.099, 0.022),
                at(0.117, 0.14, -0.081),
            ],
            [0.017, 0.032, 0.031, 0.004],
            ridge=0.12,
        )
        # Paired sunken orbit, bright lids, nasal shield and temple ridges.
        eye = at(0.048, 0.038, 0.144 if not q else 0.166)
        add(
            "Orbit",
            "cavity",
            "head",
            [eye - [s * 0.015, 0, 0.009], eye + [s * 0.024, 0.011, -0.013], at(0.089, 0.052, 0.086)],
            [0.026, 0.028, 0.018],
            flat=0.79,
        )
        add(
            "Eyes",
            "glow",
            "head",
            [eye + [0, 0, 0.019], eye + [s * 0.019, 0.009, 0.012], eye + [s * 0.04, 0.02, -0.018]],
            [0.003, 0.009, 0.002],
            sides=11,
        )
        pupil = eye + [s * 0.014, 0.008, 0.024]
        add(
            "Orbit",
            "cavity",
            "head",
            [pupil + [0, 0.006, 0], pupil + [0, -0.006, 0]],
            [0.003, 0.002],
            sides=7,
        )
        add(
            "Visage",
            "chitin",
            "head",
            [
                at(0.018, 0.111, -0.037),
                at(0.027, 0.106, 0.066),
                at(0.019, 0.057, 0.127),
                at(0.013, 0.005, snout + 0.03),
            ],
            [0.031, 0.037, 0.026, 0.015],
            ridge=0.16,
        )
        add(
            "Orbit",
            "cavity",
            "head",
            [at(0.023, 0.002, snout + 0.024), at(0.042, -0.011, snout + 0.017)],
            [0.014, 0.008],
        )
        for i in range(3):
            add(
                "JawRidge",
                "bone",
                "head",
                [
                    at(0.071, 0.032 + 0.023 * i, -0.023),
                    at(0.113, 0.019 + 0.022 * i, -0.06),
                    at(0.13, 0.009 + 0.019 * i, -0.163 + 0.013 * i),
                ],
                [0.021, 0.017, 0.002],
                ridge=0.11,
            )
        add(
            "Mandible",
            "muscle",
            "jaw",
            [
                at(0.056, -0.036, 0.01),
                at(0.062, -0.106, 0.084),
                at(0.045, -0.12, snout + 0.011),
                at(0.0, -0.119, snout + 0.023),
            ],
            [0.034, 0.035, 0.02, 0.025],
        )
        add(
            "JawRidge",
            "bone",
            "jaw",
            [at(0.075, -0.063, 0.041), at(0.068, -0.114, 0.105), at(0.018, -0.133, snout + 0.005)],
            [0.018, 0.021, 0.009],
        )
        for is_upper in [True, False]:
            y = -0.03 if is_upper else -0.108
            gum = [
                at(0.058, y, 0.055),
                at(0.056, y, 0.08),
                at(0.045, y, (snout + 0.108) * 0.5),
                at(0.037, y, snout + 0.028),
                at(0, y, snout + 0.029),
            ]
            add("Gums", "muscle", "head" if is_upper else "jaw", gum, [0.018, 0.021, 0.017, 0.016, 0.018])
        for i in range(6):
            t = i / 5
            z = 0.081 + (snout - 0.053) * t
            for top in [True, False]:
                pt = at(0.06 - 0.022 * t, -0.031 if top else -0.111, z)
                length = (0.071 if i in (0, 4) else 0.027 + 0.009 * (i % 2)) * (-1 if top else 1)
                add(
                    "Teeth",
                    "bone",
                    "head" if top else "jaw",
                    [pt, pt + [s * 0.006, length * 0.55, 0.008], pt + [-s * 0.003, length, -0.001]],
                    [0.010, 0.007, 0.0012],
                    sides=6,
                )
        for k in (["hand", "foot"] if q else ["foot"]):
            p = j[k + f]
            for i in range(a["digits"]):
                off = i - (a["digits"] - 1) * 0.5
                root = p + [off * 0.035, -0.028, 0.036]
                toe = p + [off * 0.046 * a["paw"], -0.046, (0.154 - 0.022 * abs(off)) * a["paw"]]
                add(
                    "Paws",
                    "chitin",
                    k + f,
                    [root, (root + toe) * 0.5 + [0, 0.007, 0], toe],
                    [0.033, 0.036, 0.023],
                )
                add(
                    "Claws",
                    "bone",
                    k + f,
                    [
                        toe + [0, 0.006, -0.011],
                        toe + [0, 0.005, 0.028],
                        toe + [off * 0.008, -0.027, 0.058],
                    ],
                    [0.018, 0.011, 0.002],
                    sides=7,
                )
        if not q and r.hand_profile in ("articulated_v1","articulated_v2"):
            from .articulated_hand import add_articulated_hand
            add_articulated_hand(parts,s,f)
        elif not q:
            for i in range(a["digits"]):
                name = "talon" + str(i) + f
                off = i - (a["digits"] - 1) * 0.5
                p = j[name]
                size = a["palm"] * (1 - 0.5 * s * a["asymmetry"])
                short = 0.78 if r.garment_profile in ("scavenger_rags_v1", "scavenger_surface_v2", "scavenger_drape_v3", "scavenger_posefit_v4") else 1.0
                tip = p + np.array([s * 0.052 * off, -0.154 + 0.018 * abs(off), 0.047]) * size * short
                add(
                    "Digits",
                    "muscle",
                    name,
                    [p + [0, 0.04, -0.015], (p + tip) * 0.5 + [0, 0.005, -0.023], tip],
                    [0.031, 0.026, 0.022],
                )
                add(
                    "Claws",
                    "bone",
                    name,
                    [
                        tip + [0, 0.014, -0.007],
                        tip + np.array([0, -0.046, 0.012]) * short,
                        tip + np.array([-s * 0.014, -0.091, 0.067]) * short,
                        tip + np.array([-s * 0.039, -0.093, 0.125]) * short,
                    ],
                    [0.023, 0.019, 0.011, 0.0015],
                    ridge=0.13,
                )
            p = j["hand" + f]
            add(
                "Digits",
                "muscle",
                "hand" + f,
                [p, p + [-s * 0.088, -0.079, 0.02], p + [-s * 0.12, -0.132, 0.101]],
                [0.036, 0.027, 0.009],
            )
        for anchor in ["forearm", "calf"]:
            p = j[anchor + f]
            add(
                "Spurs",
                "chitin",
                anchor + f,
                [p, p + [0.045 * s, 0.058, -0.094], p + [s * 0.084, 0.157, -0.148]],
                [0.064, 0.038, 0.002],
                ridge=0.17,
            )
        u = j["upperarm" + f]
        add(
            "Carapace",
            "chitin",
            "upperarm" + f,
            [
                u + [0, 0.06, 0],
                u + [s * 0.05, 0.03, 0],
                u + [s * 0.092, -0.088, -0.028],
                u + [s * 0.12, -0.193, -0.061],
            ],
            [0.092, 0.106, 0.073, 0.018],
            flat=1.28,
            ridge=0.14,
        )
        # Fine extensor bundles lead into overlapping forearm plates.
        for anchor, tip in [("forearm", "wrist" if q else "hand"), ("thigh", "calf")]:
            p, d = j[anchor + f], j[tip + f]
            delta = d - p
            outward = unit(np.cross([1, 0, 0], delta))
            radius = (0.085 if anchor == "forearm" else 0.11) * a["bulk"] * (1 - s * a["asymmetry"])
            for i in range(3):
                off = np.array([s * (i - 1) * 0.025, 0, 0])
                add(
                    "Sinew",
                    "muscle",
                    anchor + f,
                    [
                        p + 0.09 * delta + off - outward * radius * 0.63,
                        p + 0.35 * delta + off - outward * radius,
                        p + 0.84 * delta + 0.63 * off - outward * radius * 0.69,
                    ],
                    [0.011, 0.016, 0.005],
                    flat=0.71,
                )
            for i in range(3):
                origin = p + delta * (0.13 + i * 0.185) + np.array([s * radius * 0.8, 0, 0])
                add(
                    "Scutes",
                    "chitin",
                    anchor + f,
                    [
                        origin - 0.052 * delta,
                        origin + [s * 0.012, 0, 0],
                        origin + delta * 0.22 + [s * 0.026, 0, -0.041],
                    ],
                    [0.045, 0.056, 0.005],
                    flat=0.58,
                    ridge=0.11,
                )
        # Interleaved rib plates follow the chest axis in each family.
        c = j["chest"]
        for i in range(5):
            if q:
                base = c + [0, 0, 0.101 - i * 0.083]
                points = [
                    base + [0, 0.189, 0],
                    base + [s * 0.165, 0.119, -0.018],
                    base + [s * 0.255, 0.016, -0.063],
                    base + [s * 0.183, -0.14, -0.112],
                ]
            else:
                base = c + [0, -i * 0.056, 0]
                points = [
                    base + [0, 0.041, -0.132],
                    base + [s * (0.18 - i * 0.009), 0.021, -0.085],
                    base + [s * (0.214 - i * 0.013), -0.01, 0.063],
                    base + [s * (0.065 + i * 0.009), -0.087, 0.15],
                ]
            add("Ribs", "bone", "chest", points, [0.027, 0.035, 0.028, 0.004], flat=0.72, ridge=0.12)
        c = j["chest"]
        line = [
            c + ([s * 0.193, 0.152, 0.043] if q else [s * 0.143, 0.036, 0.148]),
            c + ([s * 0.247, 0.082, -0.06] if q else [s * 0.052, -0.045, 0.181]),
            c + ([s * 0.258, 0.022, -0.099] if q else [s * 0.025, -0.119, 0.143]),
        ]
        add("Fissure", "glow", "chest", line, [0.0015, 0.005, 0.0015])
    add(
        "Mouth",
        "cavity",
        "jaw",
        [jaw + [0, -0.015, 0.009], jaw + [0, -0.027, snout * 0.73]],
        [0.052, 0.049],
        flat=0.75,
    )
    for i in range(6):
        p = j["chest"] + ([0, 0.157, 0.12 - 0.084 * i] if q else [0, 0.082 - 0.084 * i, -0.135])
        add(
            "Vertebrae",
            "chitin",
            "chest" if i < 4 else "waist",
            [p, p + [0, 0.083, -0.074], p + [0, 0.143, -0.183]],
            [0.047, 0.031, 0.002],
            ridge=0.2,
        )
    if r.tail:
        pts = [j["pelvis"] + [0, 0, -0.04]] + [j[k] for k in r.tail]
        add(
            "Tail",
            "skin",
            ["pelvis"] + r.tail,
            pts,
            np.linspace(0.095, 0.018, len(pts)),
            sides=14,
            ridge=0.09,
        )
    for wing, tip in r.wings:
        s = np.sign(j[wing][0])
        add("WingSpars", "bone", wing, [j[wing], j[tip]], [0.048, 0.032])
        for i in range(5):
            end = j[tip] + [s * (0.07 + i * 0.061), -0.63 + 0.091 * i, -0.29]
            add("WingSpars", "bone", tip, [j[tip], end], [0.018, 0.003])
            if i:
                parts.add(
                    "WingMembrane", "muscle", np.array([j[tip], prev, end]), np.array([[0, 1, 2]]), tip
                )
            prev = end


def accessories(r, job, credits):
    registry = load(HERE / "creatures/modules.json")
    for key in job["modules"]:
        entry = registry[key]
        ensure(job["family"] in entry["families"], "Incompatible module " + key)
        for i, item in enumerate(entry.get("curves", [])):
            anchor = item["anchor"]
            ensure(anchor in r.j, "Missing anchor " + anchor)
            for s in ([1, -1] if item.get("mirror") else [1]):
                data = np.asarray(item["points"], float)
                ensure(
                    2 <= len(data) <= 12
                    and data.shape[1] == 4
                    and np.max(abs(data[:, :3])) <= 1.2
                    and data[:, 3].min() > 0
                    and data[:, 3].max() <= 0.23,
                    "Invalid module curve",
                )
                pts = r.j[anchor] + data[:, :3] * [s, 1, 1]
                bind = anchor
                if item.get("chain"):
                    bind = []
                    for index, p in enumerate(pts):
                        name = f"{key}_{i}_{'a' if s==1 else 'b'}_{index}"
                        r.add(name, bind[-1] if bind else anchor, p)
                        bind.append(name)
                    r.chains.append(bind)
                # Delay skin matrices until all optional bones are known.
                yield key + "_" + str(i), item["material"], bind, pts, data[:, 3], item.get("ridge", 0)
        if "external" in entry:
            spec = entry["external"]
            data = Mesh(external(spec["source"], credits))
            _, a, t, _ = data.part(spec["mesh"])
            scale = spec.get("scale", 1)
            ensure(0 < scale <= 10, "External scale")
            pts = a["POSITION"] * scale
            # Bend and taper a local attachment along its Y extent, then place on the bone.
            u = (pts[:, 1] - pts[:, 1].min()) / max(np.ptp(pts[:, 1]), 1e-6)
            taper, bend = spec.get("taper", 0), spec.get("bend", 0)
            ensure(abs(taper) <= 0.65 and abs(bend) <= 0.35, "External deformation limits")
            pts[:, [0, 2]] *= 1 + u[:, None] * taper
            pts[:, 2] += bend * u * u
            pts += np.asarray(spec.get("offset", [0, 0, 0]))
            ensure(np.max(abs(pts)) <= 1.4 and len(t) <= 25000, "External part outside adapter bounds")
            bone = spec["anchor"]
            yield key, spec["material"], bone, pts + r.j[bone], t, None
