"""Bake creature poses as standard local glTF tracks, sampled by the R12 mixer."""

import numpy as np
from scipy.spatial.transform import Rotation
from .anatomy import SIDES
from .geometry import unit
from compile_asset import File, ensure

ROLES = "Stand Guard Walk Advance High Mid Low Block Evade Recoil Use Down Win".split()
ATTACK = {"High": 1, "Mid": 0, "Low": -1}


def euler(x=0, y=0, z=0):
    return Rotation.from_euler("xyz", [x, y, z], degrees=True).as_matrix()


def align(a, b):
    v = np.cross(unit(a), unit(b))
    length = np.linalg.norm(v)
    return Rotation.from_rotvec(unit(v) * np.arctan2(length, unit(a) @ unit(b))).as_matrix()


class Pose:
    def __init__(self, r):
        self.r = r
        self.local = {name: np.eye(3) for name in r.names}
        self.shift = np.zeros(3)

    def world(self, name):
        i = self.r.names.index(name)
        parent = self.r.parents[i]
        if parent < 0:
            return self.r.j[name], self.local[name]
        ancestor = self.r.names[parent]
        p, rot = self.world(ancestor)
        return (
            p + rot @ (self.r.j[name] - self.r.j[ancestor]) + (self.shift if name == "pelvis" else 0),
            rot @ self.local[name],
        )

    def aim(self, start, end, direction):
        _, matrix = self.world(start)
        self.local[start] = self.local[start] @ align(
            self.r.j[end] - self.r.j[start], matrix.T @ direction
        )

    def plant(self, bones, delta):
        # Solve the upper two links to the planted hock. Last link restores pad orientation.
        a, b, c, d = bones
        j = self.r.j
        p = self.world(a)[0]
        dest = j[c] + delta
        u = unit(dest - p)
        l1 = np.linalg.norm(j[b] - j[a])
        l2 = np.linalg.norm(j[c] - j[b])
        reach = np.clip(np.linalg.norm(dest - p), abs(l1 - l2) + 0.0001, l1 + l2 - 0.0001)
        bend = j[b] - j[a]
        base = unit(j[c] - j[a])
        pole = bend - base * (bend @ base)
        normal = unit(pole - u * (pole @ u))
        x = (l1 * l1 + reach * reach - l2 * l2) / (2 * reach)
        elbow = u * x + normal * np.sqrt(max(0, l1 * l1 - x * x))
        self.aim(a, b, elbow)
        self.aim(b, c, u * reach - elbow)
        self.aim(c, d, j[d] + delta - self.world(c)[0])
        self.local[d] = self.world(c)[1].T


def pose(r, role, t, params):
    q = r.quad
    frame = Pose(r)
    m = frame.local
    moving = role in ("Walk", "Advance")
    strike = role in ATTACK
    level = ATTACK.get(role, 0)
    cyc = 2 * np.pi * t
    wave = np.sin(cyc)
    pulse = np.sin(np.pi * t) ** 2
    power = params.get("ferocity", 1)
    sway = params.get("sway", 1)
    fall = t * t * (3 - 2 * t) if role == "Down" else 0
    lift = (0.68 + 0.26 * wave) if role == "Win" else 0
    guard = 0 if role == "Stand" else 1
    recoil = pulse if role == "Recoil" else 0
    evade = pulse if role == "Evade" else 0
    brace = pulse if role == "Block" else 0
    use = pulse if role == "Use" else 0
    hit = np.sin(np.pi * 0.5 * min(t / 0.46, (1 - t) / 0.54)) ** 4 if strike else 0
    load = np.sin(np.pi * min(t / 0.32, 1)) ** 2 if strike else 0
    drop = 0.022 * guard + 0.009 * (1 - wave) + (0.034 * (1 - np.cos(2 * cyc)) if moving else 0)
    drop += (0.044 - 0.035 * level) * hit + 0.081 * load + 0.043 * brace + 0.048 * evade
    frame.shift = np.array(
        [0.069 * evade, -drop, 0.067 * hit - 0.053 * load - 0.07 * evade - 0.052 * recoil]
    )
    frame.shift[1] -= fall * (r.j["pelvis"][1] - (0.38 if q else 0.442))
    # Opt-in Down correction before leg IK; calibrate per character.
    frame.shift[1] += fall * params.get("downLift", 0.0)
    if q:
        m["waist"] = euler(
            1 + wave * 0.9 + hit * (2 - level * 3) + brace * 3 + fall * 2, 2 * wave + evade * 8
        )
        m["chest"] = euler(hit * (2 - level * 4) + load * 4 + brace * 6, 2.4 * np.sin(cyc + 0.3))
        m["neck"] = euler(
            7 * guard
            - 6 * wave
            + hit * (-16 - 24 * level)
            + load * 28
            + brace * 18
            - recoil * 27
            - lift * 42
            + fall * 9,
            8 * wave + evade * 19,
        )
        m["head"] = euler(
            -4 + hit * (12 - level * 15) - lift * 18 + use * 31, 3 * wave + recoil * 32, -13 * hit
        )
    else:
        m["waist"] = euler(
            4 * guard
            + wave * 1.6
            + hit * (7 - 10 * level)
            - recoil * 19
            + brace * 11
            + fall * 57
            - lift * 13,
            -7 * guard - 13 * load + 19 * hit,
            evade * 17 + fall * 42,
        )
        m["chest"] = euler(
            3 * guard + (2 - 6 * level) * hit + load * 9 + use * 18 + fall * 17,
            13 * load + 23 * hit - 6 * guard + wave * 3,
            -12 * recoil,
        )
        m["neck"] = euler(
            2 * wave - 6 * guard + 23 * brace - 12 * recoil - lift * 27, 9 * guard - 21 * hit - 18 * evade
        )
        m["head"] = euler(4 * wave + 8 * hit - 11 * lift, 6 * wave - 11 * hit, 9 * load + recoil * 28)
    m["jaw"] = euler(
        4 + 3 * wave + power * (24 * load + 12 * hit + 21 * recoil + 27 * lift) + 11 * fall + use * 22
    )
    for s, f in SIDES:
        stride = (0.159 if q else 0.144) * (1.12 if role == "Advance" else 1)
        delta = (
            np.array([0, max(0, s * wave) * 0.115, -s * np.cos(cyc) * stride]) if moving else np.zeros(3)
        )
        frame.plant([k + f for k in ["thigh", "calf", "hock", "foot"]], delta)
        if q:
            off = (
                np.array([0, max(0, -s * wave) * 0.1, s * np.cos(cyc) * stride])
                if moving
                else np.array([s * 0.07 * fall, 0, 0.42 * fall])
            )
            frame.plant([k + f for k in ["upperarm", "forearm", "wrist", "hand"]], off)
        else:
            lead = s == -1
            arc = hit * power if lead else 0.17 * hit
            sweep = -s * wave * 24 if moving else 0
            m["upperarm" + f] = euler(
                -16 * guard
                - arc * (68 + 26 * level)
                + load * 27
                + sweep
                - 44 * brace
                - 55 * lift
                + fall * (67 if lead else 54),
                -s * (8 + 13 * brace) - 16 * arc,
                s * (8 + load * 31 - 19 * arc + recoil * 22 + 26 * lift),
            )
            m["forearm" + f] = euler(
                -11 * guard + 11 * arc - 42 * load - 59 * brace - 19 * use + wave * 3 - 44 * fall,
                s * (-23 * guard + 9 * arc + 15 * load),
                0,
            )
            m["hand" + f] = euler(11 * guard - 13 * arc + 9 * wave, 0, -12 * s * brace)
            for i in range(r.shape["digits"]):
                m["talon" + str(i) + f] = euler(
                    -10 + 8 * np.sin(cyc + 0.32 * i) - 23 * brace + 16 * arc, 0, s * (i - 1) * 3 * arc
                )
            if r.hand_profile in ("articulated_v1","articulated_v2"):
                from .articulated_hand import animate_hand
                animate_hand(r,m,s,f,guard,arc,brace,use,wave)
    for i, chain in enumerate(r.chains):
        for k, name in enumerate(chain):
            amp = (4.5 if chain == r.tail else 7) * sway
            m[name] = euler(
                amp * np.sin(cyc - 0.8 * k + i) + hit * 4, amp * np.cos(cyc - 0.68 * k + i) - hit * 5, 0
            )
    if r.tail:
        first = r.tail[0]
        m[first] = euler(49 * fall if q else 54 * fall) @ m[first]
    if hasattr(r, "corrections"):
        r.corrections(role, t, frame)
    return frame


def bake(r, params, path):
    out = File(r, animation=True)
    clips = out.doc["animations"] = []
    for role in ROLES:
        time = np.unique(np.r_[np.linspace(0, 1, 13), 0.46] if role in ATTACK else np.linspace(0, 1, 13))
        for _, times in getattr(r, "edits", {}).get(role, {}).values():
            time = np.unique(np.round(np.r_[time, times], 7))
        frames = [pose(r, role, t, params) for t in time]
        duration = {"Guard": 3.18, "Stand": 3.18, "Walk": 1.27, "Advance": 1.02, "Down": 1.7}.get(
            role, 0.94
        )
        clock = out.access(time * duration / params.get("pace", 1), bounds=True)
        clip = {"name": role, "channels": [], "samplers": []}

        def put(name, kind, v):
            index = len(clip["samplers"])
            clip["channels"].append(dict(sampler=index, target=dict(node=r.names.index(name), path=kind)))
            clip["samplers"].append(dict(input=clock, output=out.access(v), interpolation="LINEAR"))

        put("pelvis", "translation", [r.j["pelvis"] + f.shift for f in frames])
        for name in r.names:
            track = Rotation.from_matrix(np.stack([f.local[name] for f in frames])).as_quat()
            if np.allclose(track[:, :3], 0):
                continue
            for i in range(1, len(track)):
                if track[i] @ track[i - 1] < 0:
                    track[i] *= -1
            put(name, "rotation", track)
        clips.append(clip)
    out.save(path)
