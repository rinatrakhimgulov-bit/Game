"""Export rigged fit surfaces / anchors from the actual installed body GLBs."""

from pathlib import Path
import argparse
import hashlib
import json
import struct
import numpy as np
from glb import File, ROOT
from avatar import normalize

TABLE = ROOT / "equipment/patterns.json"
CATALOG = json.loads((ROOT / "catalog.json").read_text())
SOCKETS = json.loads((ROOT / "equipment/sockets.json").read_text())
# label, slot, regions, anchors, binding, target / maximum gap (mm), outer envelope (mm).
RECIPES = {
    "helmet": ("Шлем", "head", "head", "head", "rigid", 8, 35, 65),
    "respirator": ("Маска и респиратор", "head", "head neck", "head", "rigid", 5, 26, 105),
    "visor": ("Визор", "head", "head", "head", "rigid", 12, 49, 56),
    "vest": ("Бронежилет", "armor", "torso shoulders pelvis", "spine_03 pelvis", "skin", 14, 64, 100),
    "plate": ("Нагрудник", "armor", "torso", "spine_03", "rigid", 19, 68, 95),
    "pauldrons": ("Наплечники", "armor", "shoulders", "upperarm_r upperarm_l", "pair", 14, 60, 78),
    "gloves": ("Перчатки", "hands", "hands forearms", "hand_r hand_l", "skin", 3, 16, 30),
    "pants": (
        "Брюки",
        "legs",
        "pelvis thighs shins",
        "pelvis thigh_r thigh_l calf_r calf_l",
        "skin",
        9,
        44,
        55,
    ),
    "knees": ("Наколенники", "legs", "thighs shins", "calf_r calf_l", "pair", 12, 38, 64),
    "boots": ("Обувь", "feet", "feet shins", "foot_r foot_l", "skin", 8, 46, 54),
    "cloak": ("Плащ", "backpack", "shoulders neck torso", "upperarm_r upperarm_l", "drape", 29, 220, 500),
    "pack": ("Рюкзак", "backpack", "torso shoulders", "spine_03", "rigid", 22, 260, 350),
    "accessory": ("Аксессуар пояса", "accessory", "pelvis", "pelvis", "rigid", 12, 70, 95),
    "implant": ("Имплант предплечья", "accessory", "forearms", "lowerarm_l", "rigid", 2, 22, 44),
    "weapon": ("Предмет в кисти", "weapon", "hands", "hand_r", "socket", 0, 15, 32),
}


class Mesh:
    """Read Astra's bounded, local GLB subset including strided Blender attributes."""

    def __init__(self, path):
        data = Path(path).read_bytes()
        if struct.unpack_from("<4sII", data) != (b"glTF", 2, len(data)):
            raise ValueError("Expected glTF 2 binary")
        end = 20 + struct.unpack_from("<I", data, 12)[0]
        self.doc = json.loads(data[20:end])
        self.data = data[end + 8 :]
        if (
            self.doc.get("extensionsRequired")
            or self.doc.get("images")
            or any("uri" in b for b in self.doc["buffers"])
        ):
            raise ValueError("Uncompressed GLB with catalog materials required")

    def get(self, i):
        acc = self.doc["accessors"][i]
        view = self.doc["bufferViews"][acc["bufferView"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[acc["type"]]
        dtype = np.dtype({5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[acc["componentType"]])
        stride = view.get("byteStride", n * dtype.itemsize)
        offset = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        if "sparse" in acc or acc.get("normalized") or stride < n * dtype.itemsize or offset < 0:
            raise ValueError("Unsupported accessor")
        return np.ndarray((acc["count"], n), dtype, self.data, offset, strides=(stride, dtype.itemsize))

    def part(self, name):
        matches = [
            (i, n) for i, n in enumerate(self.doc["nodes"]) if n.get("name") == name and "mesh" in n
        ]
        if (
            len(matches) != 1
            or matches[0][0] not in self.doc["scenes"][self.doc.get("scene", 0)]["nodes"]
        ):
            raise ValueError(f"{name} must be a unique scene-root mesh")
        node = matches[0][1]
        if any(k in node for k in ("rotation", "scale", "translation", "matrix")):
            raise ValueError("Apply transforms before fitting")
        (prim,) = self.doc["meshes"][node["mesh"]]["primitives"]
        if prim.get("mode", 4) != 4:
            raise ValueError("Triangle mesh required")
        attributes = {k: self.get(a) for k, a in prim["attributes"].items()}
        indices = self.get(prim["indices"]).reshape(-1, 3)
        size = len(attributes["POSITION"])
        if (
            not size
            or not len(indices)
            or indices.max() >= size
            or indices.dtype.kind != "u"
            or any(len(a) != size or not np.isfinite(a).all() for a in attributes.values())
        ):
            raise ValueError("Invalid vertex data or triangle index")
        return node, attributes, indices, self.doc["materials"][prim["material"]]


class Reference(Mesh):
    def __init__(self, sex):
        self.id = sex
        self.path = ROOT.parent / CATALOG["heroes"][sex]["model"]
        super().__init__(self.path)
        node, a, self.faces, _ = self.part("Body")
        self.ranges = node["extras"]["regions"]
        self.p = a["POSITION"].astype(float)
        self.normal = a["NORMAL"].astype(float)
        bones = self.doc["skins"][0]["joints"]
        self.names = [self.doc["nodes"][i]["name"] for i in bones]
        self.locals = [self.doc["nodes"][i]["translation"] for i in bones]
        self.parents = [-1] * len(bones)
        for i, k in enumerate(bones):
            for c in self.doc["nodes"][k].get("children", []):
                self.parents[bones.index(c)] = i
        self.heads = (
            -self.get(self.doc["skins"][0]["inverseBindMatrices"])
            .reshape(-1, 4, 4)[:, 3, :3]
            .astype(float)
        )
        self.j = dict(zip(self.names, self.heads))
        self.w = np.zeros((len(self.p), len(bones)))
        np.add.at(self.w, (np.arange(len(self.p))[:, None], a["JOINTS_0"]), a["WEIGHTS_0"])
        self.signature = hashlib.sha256(self.path.read_bytes()).hexdigest()

    def select(self, kind):
        region_names = RECIPES[kind][2].split()
        take = np.zeros(len(self.faces), bool)
        for name, _, start, count in self.ranges:
            if name in region_names:
                take[start // 3 : (start + count) // 3] = True
        x, y, z = self.p[self.faces].mean(axis=1).T
        j = self.j
        eye = j["eye_l"][1]
        height = j["upperarm_l"][1]
        if kind == "helmet":
            take &= y > eye - 0.021
        if kind == "respirator":
            take &= (y < eye + 0.015) & (y > j["neck_01"][1] - 0.02) & (z > 0.01)
        if kind == "visor":
            take &= (abs(y - eye) < 0.049) & (z > 0.021)
        if kind == "pack":
            take &= (z < 0) & (abs(x) < 0.21)
        if kind == "plate":
            take &= (z > 0.025) & (y > j["spine_02"][1])
        if kind == "cloak":
            take &= (z < 0.03) & (y > height - 0.18)
        if kind == "vest":
            take &= (abs(x) < 0.22) & (y > j["pelvis"][1] + 0.045)
        if kind == "pauldrons":
            take &= y > height - 0.13
        if kind == "pants":
            take &= y <= j["pelvis"][1] + 0.1
        if kind == "knees":
            take &= (abs(y - j["calf_l"][1]) < 0.103) & (z > -0.015)
        if kind == "boots":
            take &= y < 0.21
        if kind == "gloves":
            take &= abs(x) > j["hand_l"][0] - 0.05
        if kind == "accessory":
            take &= abs(y - j["pelvis"][1] - 0.045) < 0.065
        if kind == "implant":
            take &= x > 0
        if kind == "weapon":
            take &= x < 0
        if not take.any():
            raise ValueError("Empty envelope " + kind)
        return take

    def profile(self, kind):
        _, _, _, anchors, binding, gap, _, margin = RECIPES[kind]
        mask = self.select(kind)
        surface = self.faces[mask]
        intervals = np.flatnonzero(np.diff(np.r_[False, mask, False])).reshape(-1, 2)
        runs = ",".join(f"{start}:{end-start}" for start, end in intervals)
        pts = self.p[np.unique(surface)]
        lo, hi = pts.min(0) - margin * 0.001, pts.max(0) + margin * 0.001
        if binding == "drape":
            lo[1] = 0.055
        if binding == "socket":
            return {
                "runs": runs,
                "socket": SOCKETS[self.id],
                "length": [0.05, 1.1],
                "gripRadius": margin * 0.001,
            }
        return dict(
            runs=runs,
            bounds=np.round([lo, hi], 5).tolist(),
            anchors={k: self.j[k].round(5).tolist() for k in anchors.split()},
            triangles=len(surface),
            clearance=gap * 0.001,
        )

    def shell(self, kind, path):
        # A reference surface for an artist, not a finished piece of equipment.
        if kind == "weapon":
            path.write_bytes((ROOT / "weapons/field_cleaver.glb").read_bytes())
            return
        f = File(self)
        f.mesh(
            "Guide",
            "Guide",
            self.p + self.normal * RECIPES[kind][5] * 0.001,
            self.faces[self.select(kind)],
            weights=self.w,
            colors=np.tile([0.11, 0.22, 0.21], (len(self.p), 1)),
        )
        f.save(path.resolve())


def table():
    bodies = {s: Reference(s) for s in ("male", "female")}
    result = {
        "version": 1,
        "rig": "mpfb55",
        "units": "m",
        "sources": {s: b.signature for s, b in bodies.items()},
        "patterns": {},
    }
    for key, (label, slot, regions, anchors, mode, gap, limit, margin) in RECIPES.items():
        result["patterns"][key] = dict(
            label=label,
            slot=slot,
            regions=regions.split(),
            bones=anchors.split(),
            binding=mode,
            minGap=gap * 0.001,
            maxGap=limit * 0.001,
            profiles={s: b.profile(key) for s, b in bodies.items()},
        )
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--write", action="store_true")
    cli.add_argument("--export", nargs=3, metavar=("SEX", "KIND", "OUTPUT"))
    opts = cli.parse_args()
    if opts.export:
        sex, kind, path = opts.export
        if Path(path).exists():
            cli.error("Choose an unused output path")
        Reference(sex).shell(kind, Path(path))
    else:
        generated = table()
        if opts.write:
            TABLE.write_text(json.dumps(generated, ensure_ascii=False, indent=2) + "\n")
        elif json.loads(TABLE.read_text()) != generated:
            raise ValueError("Outdated patterns. Review changes and run --write.")
        print(len(RECIPES), "patterns x 2 bodies")
