"""Declarative organ graphs and local pose corrections, in Astra's own rig space."""
from collections import defaultdict
import numpy as np
from scipy.spatial.transform import Rotation, Slerp
from compile_asset import File, Mesh, ensure
from creatures.anatomy import Armature
from creatures.motion import ROLES
from creatures.geometry import Volume, unwrap


def mm(values):
    return np.asarray(values, float) / 1000


def anchor(rig, row):
    ensure(row["at"] in rig.j, "Unknown anchor " + row["at"])
    return rig.j[row["at"]]


def attach(rig, order):
    """Parents must exist before children. Each segment rotates about its own start."""
    rig.growth = []
    for row in order.get("branches", []):
        sign = np.array([-1 if row.get("mirror") else 1, 1, 1])
        pos = anchor(rig, row) + sign * mm(row["start"])
        parent = row["at"]
        chain = []
        for i, segment in enumerate(row["path"]):
            joint = f'{row["name"]}_{i}'
            ensure(np.linalg.norm(segment[:3]) >= 10, "Zero length segment " + joint)
            end = pos + sign * mm(segment[:3])
            rig.add(joint, parent, pos)
            rig.growth.append((joint, pos, end, segment[3] / 1000))
            chain.append(joint)
            parent, pos = joint, end
        rig.chains.append(chain)
    for row in order.get("muscles", []) + order.get("cuts", []):
        anchor(rig, row)
    rig.edits = tracks(order, rig, ROLES if hasattr(rig, "quad") else None)
    if rig.edits:
        def correct(role, phase, frame):
            for name, (curve, _) in rig.edits.get(role, {}).items():
                frame.local[name] = frame.local[name] @ curve(phase).as_matrix()
        rig.corrections = correct


def sculpt_fields(volume, rig, order, step):
    for name, a, b, radius in rig.growth:
        ensure(radius >= 1.5 * step, "Increase radius or reduce voxelMm for " + name)
        volume.muscle(name, a, b, radius, min(.025, radius * .55))
    for row in order.get("muscles", []):
        origin = anchor(rig, row)
        volume.muscle(row["at"], origin + mm(row["start"]), origin + mm(row["end"]),
                      mm(row["radii"]))
    for row in order.get("cuts", []):
        volume.carve(anchor(rig, row) + mm(row["center"]), mm(row["radii"]))


def brush(points, rig, edits):
    # The same bounded displacement field is evaluated on all human layers, including UV copies.
    result = np.array(points, float)
    for edit in edits:
        center = anchor(rig, edit) + mm(edit["offset"])
        move = mm(edit["push"])
        radius = edit["radius"] / 1000
        ensure(np.linalg.norm(move) <= min(.03, radius * .35), "Brush exceeds local limit")
        falloff = np.clip(1 - np.sum((result-center)**2, axis=1) / radius**2, 0, 1)**3
        ensure(falloff.max() > 0, "Brush misses surface at " + edit["at"])
        result += falloff[:, None] * move
    return result


def check_shape(before, after, tri):
    def normal(p):
        a, b, c = p[tri].transpose(1, 0, 2)
        return np.cross(b-a, c-a)
    a, b = normal(before), normal(after)
    old = np.linalg.norm(a, axis=1)
    new = np.linalg.norm(b, axis=1)
    valid = old > 1e-12
    ensure(np.all(new[valid] > .5 * old[valid]) and
           np.all((a*b).sum(1)[valid] > (.5 * old * new)[valid]), "Folded or collapsed brush result")


def tracks(order, rig, clips=None):
    rows = defaultdict(dict)
    for track in order.get("tracks", []):
        clip, bone = track["clip"], track["bone"]
        ensure(clips is None or clip in clips, "Unknown clip " + clip)
        ensure(bone in rig.names and bone != "Root", "Unknown or locked bone " + bone)
        ensure(bone not in rows[clip], "Duplicate rotation channel")
        data = np.array(track["keys"], float)
        t = data[:, 0]
        ensure(t[0] == 0 and t[-1] == 1 and np.all(np.diff(t) >= .001),
               "Keys must increase from phase 0 to 1")
        rows[clip][bone] = Slerp(t, Rotation.from_euler("xyz", data[:, 1:], degrees=True)), t
    return rows


def rotation_channel(out, clip, index, seconds, rotations, channel=None):
    q = rotations.as_quat()
    for i in range(1, len(q)):
        if q[i] @ q[i-1] < 0:
            q[i] *= -1
    sampler = dict(input=out.access(seconds, bounds=True), output=out.access(q), interpolation="LINEAR")
    if channel is None:
        channel = dict(target=dict(node=index, path="rotation"))
        clip["channels"].append(channel)
    channel["sampler"] = len(clip["samplers"])
    clip["samplers"].append(sampler)


def edit_human_motion(source, dest, order, ref):
    src = Mesh(source)
    out = File()
    out.doc, out.binary = src.doc, bytearray(src.data)
    clips = {c["name"]: c for c in out.doc["animations"]}
    names = [n["name"] for n in src.doc["nodes"]]
    for name, changes in tracks(order, ref, clips).items():
        clip = clips[name]
        lookup = {ch["target"]["node"]: ch for ch in clip["channels"]
                  if ch["target"]["path"] == "rotation"}
        duration = max(float(src.get(s["input"])[-1, 0]) for s in clip["samplers"])
        for bone, (curve, t) in changes.items():
            index = names.index(bone)
            channel = lookup.get(index)
            if channel:
                prev = clip["samplers"][channel["sampler"]]
                ensure(prev.get("interpolation", "LINEAR") == "LINEAR", "Linear tracks only")
                clock = src.get(prev["input"]).ravel().astype(float)
                base = Slerp(clock, Rotation.from_quat(src.get(prev["output"])))
                seconds = np.unique(np.r_[clock, t * duration].astype(np.float32)).astype(float)
                rot = base(np.clip(seconds, clock[0], clock[-1])) * curve(seconds / duration)
            else:
                seconds, rot = t * duration, curve(t)
            rotation_channel(out, clip, index, seconds, rot, channel)
        # Discard replaced sampler references, preserving shared channels.
        used = sorted({ch["sampler"] for ch in clip["channels"]})
        clip["samplers"] = [clip["samplers"][i] for i in used]
        for ch in clip["channels"]:
            ch["sampler"] = used.index(ch["sampler"])
    out.save(dest)


def independent(studio, folder):
    """Unrestricted connected branch layout, without biped or quadruped defaults."""
    rig = Armature()
    rig.add("Root", None, [0, 0, 0])
    attach(rig, studio.order)
    ensure(len(rig.names) >= 4, "An independent organ needs at least three segments")
    vol = Volume()
    p, t, w = studio.sculpt(vol, rig, dict(target=5000, step=.007))
    src, faces, uv = unwrap(p, t)
    out = File(rig)
    out.mesh("Organic", "tissue", p, faces, source=src, uv=uv, weights=w, rough=.78)
    for name, changes in rig.edits.items():
        clip = dict(name=name, channels=[], samplers=[])
        for bone, (curve, t) in changes.items():
            rotation_channel(out, clip, rig.names.index(bone), t, curve(t))
        out.doc.setdefault("animations", []).append(clip)
    path = folder / "organ.glb"
    out.save(path)
    model = Mesh(path)
    _, attr, faces, _ = model.part("Organic")
    a,b,c = attr["POSITION"][faces].transpose(1,0,2)
    ensure(np.all(np.linalg.norm(np.cross(b-a,c-a),axis=1) > 1e-12), "Degenerate organ")
    ensure(np.allclose(attr["WEIGHTS_0"].sum(1), 1) and attr["JOINTS_0"].max() < len(rig.names),
           "Invalid serialized skin")
    return dict(status="module_only", bones=len(rig.names), joints=rig.names, parents=rig.parents,
                points=rig.heads.tolist(), clips=list(rig.edits), volume=vol.stats,
                triangles=len(faces), assetBytes=path.stat().st_size, review=[])
