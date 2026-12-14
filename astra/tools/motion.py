"""Bake local joint tracks with two-link IK. Times are normalized, R12 owns all timing."""

import numpy as np
from scipy.spatial.transform import Rotation as R
from avatar import normalize
from glb import File


def frame(y, z):
    y = normalize(np.array(y, dtype=float))
    x = normalize(np.cross(y, z))
    return R.from_matrix(np.stack([x, y, np.cross(x, y)], axis=1))


def angles(x=0, y=0, z=0):
    return R.from_euler("xyz", [x, y, z], degrees=True)


def grip(b, side):
    j = b.j

    def point(part):
        return j[part + "_01_" + side] - j["hand_" + side]

    basis = frame(point("index") - point("pinky"), point("middle"))
    sign = 1 if side == "r" else -1
    center = point("middle") + basis.apply([sign * 0.024, -0.006, -0.007])
    return center, basis


def chain(j, start, upper, lower, end, target, pole):
    a = j[lower] - j[upper]
    b = j[end] - j[lower]
    ray = np.array(target) - start
    d = np.clip(
        np.linalg.norm(ray),
        abs(np.linalg.norm(a) - np.linalg.norm(b)) + 0.01,
        np.linalg.norm(a) + np.linalg.norm(b) - 0.001,
    )
    e = normalize(ray)
    line = (a @ a - b @ b + d * d) / (2 * d)
    out = normalize(pole - e * np.dot(e, pole))
    first = e * line + out * np.sqrt(max(0, a @ a - line**2))
    second = e * d - first
    axis = np.cross(a, b)
    hinge = np.cross(first, second)
    return (frame(first, hinge) * frame(a, axis).inv(), frame(second, hinge) * frame(b, axis).inv())


def key(b, kind, t, armed):
    j = b.j
    # Pose parameters: pelvis travel, torso yaw, pitch and roll, wrist targets and tool axis.
    foe = b.foe
    height = j["upperarm_r"][1]
    scale = height / 1.47
    breath = np.cos(2 * np.pi * t) if kind in ("Stand", "Guard") else 0
    pos = np.array([0.0, -0.09, 0.0])
    yaw, pitch, roll = -23, 10, 0
    right = [-0.196, -0.20, 0.36]
    left = [0.18, 0.006, 0.42]
    axis = [0.09, 0.86, 0.49]
    stride, lift = 0, 0
    if foe:
        pitch = 21
        right = [-0.41, -0.29, 0.40]
        left = [0.36, -0.17, 0.54]
        pos[1] = -0.136
        yaw = -14
    if kind == "Stand":
        yaw, pitch, roll = 5, 2, -2
        pos[:] = [0.023, -0.019, 0]
        right = [-0.299, -0.494, 0.136]
        left = [0.289, -0.48, 0.103]
        axis = [-0.61, -0.58, 0.67]
    elif kind in ("Walk", "Advance"):
        # Root translation stays in-place. The arena controller owns travel.
        phase = 2 * np.pi * t
        advancing = kind == "Advance"
        pos[:] = [
            0.028 * np.sin(phase),
            (-0.082 if advancing else -0.043) + 0.014 * np.cos(2 * phase),
            0.027,
        ]
        yaw = (-19 if advancing else 0) + 8 * np.cos(phase)
        pitch = (13 if advancing else 5) + 1.2 * np.sin(2 * phase)
        roll = 2 * np.sin(phase)
        if not advancing:
            right = [-0.337 if armed else -0.312, -0.48, 0.117 + 0.148 * np.cos(phase)]
            left = [0.31, -0.45, 0.111 - 0.148 * np.cos(phase)]
            axis = [-0.47, -0.48, 0.78]
        else:
            right = [-0.21, -0.19, 0.385 + 0.065 * np.cos(phase)]
            left = [0.185, 0.004, 0.393 - 0.055 * np.cos(phase)]
    elif kind in ("High", "Mid", "Low"):
        level = {"High": 1, "Mid": 0, "Low": -1}[kind]
        # Commit the front foot before arm extension. Counterbalance with the left arm.
        i = int(t)
        pos[:] = [
            [0, -0.09, 0],
            [-0.046, -0.139, -0.086],
            [0.022, -0.147 + 0.014 * level, 0.17],
            [0.061, -0.18 + 0.017 * level, 0.184],
            [0.034, -0.125, 0.109],
            [0, -0.09, 0],
        ][i]
        stride = [0, 0, 0.219, 0.22, 0.141, 0][i]
        lift = [0, 0.031, 0, 0, 0.05, 0][i]
        yaw = [yaw, -52, 32, 55, 14, yaw][i]
        pitch = [pitch, 5, 16 - level * 14, 22 - level * 12, 15, pitch][i]
        roll = [0, -8, -3, 8, 2, 0][i]
        right = [
            right,
            [-0.34, 0.213 * level + 0.037, -0.116],
            [-0.016, -0.075 + level * 0.254, 0.842],
            [0.401, -0.232 + 0.155 * level, 0.521],
            [-0.057, -0.247, 0.392],
            right,
        ][i]
        left = [
            left,
            [0.036, -0.006, 0.47],
            [0.259, -0.218, 0.069],
            [0.26 if level == 1 and not foe else 0.206, -0.34, -0.11],
            [0.21, -0.19, 0.267],
            left,
        ][i]
        axis = [
            axis,
            [-0.36, 0.84, -0.15],
            [0.036, 0.16 + level * 0.29, 1],
            [0.85, -0.37, 0.32],
            [0.4, 0.53, 0.76],
            axis,
        ][i]
    elif kind == "Block":
        pitch, yaw = 14, -35
        left = [0.019, 0.051, 0.365]
        right = [-0.18, 0.051, 0.25]
        axis = [0.52, 1, 0.08]
    elif kind == "Evade":
        pitch, yaw, roll = -14, -36, -13
        pos[:] = [-0.056, -0.173, -0.152]
    elif kind == "Recoil":
        pitch, yaw, roll = -16, 13, 9
        pos[:] = [0.04, -0.125, -0.125]
        right = [-0.34, -0.268, 0.091]
        left = [0.37, -0.208, 0.103]
    elif kind == "Use":
        left = [-0.013, 0.012, 0.233]
        pitch = 16
    elif kind == "Down":
        pos[:] = [0.046, -0.39 - 0.35 * t, -0.09]
        pitch, yaw, roll = 27 + 49 * t, 14, -11 * t
        right = [-0.31, -0.64, 0.458]
        left = [0.26, -0.64, 0.421]
        axis = [0.25, -0.08, 0.98]
    elif kind == "Win":
        yaw, pitch, roll = 11, -2, -4
        right = [-0.333, -0.48, 0.19]
        left = [0.27, -0.461, 0.16]
        axis = [-0.15, -0.54, 1]
        pos[1] = -0.053
    pitch += breath * 0.8
    pos[1] += 0.006 * breath
    root = j["pelvis"] + pos * scale
    hips = angles(0, yaw * 0.38)
    chest = angles(pitch, yaw, roll)
    spine = hips.inv() * chest
    q = dict(
        pelvis=hips,
        neck_01=chest.inv() * angles(pitch * 0.25, 0, roll * 0.4),
        head=angles(4 if kind == "Guard" else 0),
    )
    loc = root.copy()
    last = "pelvis"
    world = hips
    for name, value in [("spine_01", 0.23), ("spine_02", 0.35), ("spine_03", 0.42)]:
        loc += world.apply(j[name] - j[last])
        q[name] = R.from_rotvec(spine.as_rotvec() * value)
        world = world * q[name]
        last = name
    for side, s in [("r", -1), ("l", 1)]:
        leg, shin, foot = ["%s_%s" % (x, side) for x in ("thigh", "calf", "foot")]
        target = j[foot].copy()
        target[0] = s * (0.164 if kind == "Stand" else 0.226) * scale
        target[2] += (0.07 if kind == "Stand" else 0.258) * s * scale
        if s == 1:
            target += [0, lift * scale, stride * scale]
        if kind in ("Walk", "Advance"):
            phase = 2 * np.pi * t
            advancing = kind == "Advance"
            target[0] = s * (0.185 if advancing else 0.128) * scale
            target[1] += max(0, -s * np.sin(phase)) ** 2 * 0.073 * scale
            target[2] = (
                j[foot][2]
                + s
                * ((0.133 if advancing else 0) + (0.137 if advancing else 0.218) * np.cos(phase))
                * scale
            )
        if kind == "Down":
            target[2] -= 0.31 * t + 0.28
        a, c = chain(
            j, root + hips.apply(j[leg] - j["pelvis"]), leg, shin, foot, target, [s * 0.43, 0, 1]
        )
        q[leg] = hips.inv() * a
        q[shin] = a.inv() * c
        q[foot] = c.inv() * angles(-56 * t if kind == "Down" else 0, 12 if s == 1 else -29)
        upper, lower, hand = [x + "_" + side for x in ("upperarm", "lowerarm", "hand")]
        start = loc + chest.apply(j[upper] - j[last])
        goal = root + [0, height - j["pelvis"][1], 0] + np.array(right if s == -1 else left) * scale
        a, c = chain(j, start, upper, lower, hand, goal, [s * 0.59, -1, -0.66])
        q[upper] = chest.inv() * a
        q[lower] = a.inv() * c
        basis = grip(b, side)[1]
        direction = normalize(c.apply(j[hand] - j[lower]))
        if armed and side == "r":
            aim = np.array(axis, dtype=float)
            # Avoid a flipped wrist as the edge passes vertical.
            hand_frame = frame(aim, [0.12 if kind != "Stand" else -0.08, -1, 0.27])
        else:
            thumb = normalize(np.cross(direction, [s, 0, 0])) * s
            hand_frame = frame(thumb, direction)
        wrist = (c.inv() * hand_frame * basis.inv()).as_rotvec()
        q[hand] = R.from_rotvec(
            wrist * min(1, (1.24 if armed and side == "r" else 0.83) / max(0.001, np.linalg.norm(wrist)))
        )
        curl = 0.39 if foe or (kind == "Stand" and (side == "l" or not armed)) else 1
        for finger in ("index", "middle", "ring", "pinky", "thumb"):
            for idx, amplitude in enumerate([52, 72, 49], 1):
                turn = angles(0, -s * amplitude * curl, 0)
                if finger == "thumb":
                    turn = angles(13 * curl, s * idx * 9 * curl, 14 * s * curl)
                q[finger + "_0" + str(idx) + "_" + side] = basis * turn * basis.inv()
    return root, q


def export(b):
    f = File(b, animation=True)
    doc = f.doc
    doc["animations"] = []
    for kind in [
        "Stand",
        "Guard",
        "High",
        "Mid",
        "Low",
        "Block",
        "Evade",
        "Recoil",
        "Use",
        "Down",
        "Win",
        "Walk",
        "Advance",
    ]:
        for armed in ([False, True] if not b.foe else [False]):
            name = kind + ("Blade" if armed else "")
            clip = dict(name=name, samplers=[], channels=[])
            doc["animations"].append(clip)
            values = [0]
            if kind in ("High", "Mid", "Low"):
                values = range(6)
                times = [0, 0.235, 0.46, 0.604, 0.79, 1]
            elif kind in ("Walk", "Advance"):
                values = times = np.linspace(0, 1, 13)
            elif kind in ("Stand", "Guard"):
                values = times = np.linspace(0, 1, 7)
            elif kind == "Down":
                values = times = [0, 0.42, 1]
            else:
                times = [0]
            keys = [key(b, kind, t, armed) for t in values]
            time = f.access(times, bounds=True)

            def track(target, path, data):
                clip["channels"].append(
                    dict(
                        sampler=len(clip["samplers"]), target=dict(node=b.names.index(target), path=path)
                    )
                )
                clip["samplers"].append(dict(input=time, output=f.access(data)))

            track("pelvis", "translation", [v for v, q in keys])
            for joint in keys[0][1]:
                qs = [q[joint].as_quat() for v, q in keys]
                for i in range(1, len(qs)):
                    if np.dot(qs[i - 1], qs[i]) < 0:
                        qs[i] *= -1
                track(joint, "rotation", qs)
    f.save("animations/" + b.id + ".glb")
