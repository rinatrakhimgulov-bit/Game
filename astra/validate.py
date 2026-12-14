"""Static catalog, skin, socket and animation checks. No optional DCC dependencies."""

import hashlib
import json
import math
import re
from pathlib import Path
import struct
from functools import lru_cache

here = Path(__file__).resolve().parent
assets = here / "assets"
catalog = json.loads((assets / "catalog.json").read_text())
sockets = json.loads((assets / "equipment/sockets.json").read_text())
roles = "Stand Guard High Mid Low Block Evade Recoil Use Down Win".split()


def require(check, context):
    if not check:
        raise ValueError(context)


def file(path):
    require(
        re.fullmatch(r"assets/[a-z_]+/[\w.-]+\.(?:png|webp|jpg|jpeg|glb)", path)
        and (here / path).is_file(),
        path,
    )
    return here / path


@lru_cache(None)
def load(path):
    data = file(path).read_bytes()
    require(struct.unpack_from("<4sII", data) == (b"glTF", 2, len(data)), path)
    end = 20 + struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:end])
    require(
        not doc.get("extensionsRequired")
        and not doc.get("images")
        and not any("uri" in b for b in doc["buffers"]),
        path + " must use catalog textures and uncompressed geometry",
    )
    return doc, data[end + 8 :]


def array(path, index):
    doc, data = load(path)
    a = doc["accessors"][index]
    view = doc["bufferViews"][a["bufferView"]]
    start = view.get("byteOffset", 0) + a.get("byteOffset", 0)
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    fmt = struct.Struct(
        "<" + str(width) + {5121: "B", 5123: "H", 5125: "I", 5126: "f"}[a["componentType"]]
    )
    stride = view.get("byteStride", fmt.size)
    require(
        a["count"] > 0
        and start + (a["count"] - 1) * stride + fmt.size
        <= view.get("byteOffset", 0) + view["byteLength"],
        path,
    )
    for i in range(a["count"]):
        yield fmt.unpack_from(data, start + i * stride)


def hierarchy(doc):
    return {
        n["name"]: (
            tuple(n.get("translation", [0, 0, 0])),
            tuple(n.get("rotation", [0, 0, 0, 1])),
            tuple(n.get("scale", [1, 1, 1])),
            tuple(sorted(doc["nodes"][i]["name"] for i in n.get("children", []))),
        )
        for n in doc["nodes"]
        if "mesh" not in n
    }


@lru_cache(None)
def model(path, rigged=True, family="mpfb55"):
    doc, _ = load(path)
    nodes = doc["nodes"]
    rig = None
    if rigged:
        (skin,) = doc["skins"]
        names = [nodes[i]["name"] for i in skin["joints"]]
        require(names and names[0] == "Root" and len(set(names)) == len(names), path + " unique rig")
        if family == "creature_v2":
            require(
                8 <= len(names) <= 96 and {"head", "pelvis", "hand_r"} <= set(names),
                path + " creature rig",
            )
        else:
            require(family == "mpfb55" and len(names) == 55, path + " requires mpfb55")
        matrices = list(array(path, skin["inverseBindMatrices"]))
        require(len(matrices) == len(names), path + " inverse bind")
        rig = names, hierarchy(doc), matrices
    counts = {}
    for i, node in enumerate(nodes):
        if "mesh" not in node:
            continue
        name = node["name"]
        require(name not in counts and re.fullmatch("[a-zA-Z0-9_]+", name), path + " unique mesh names")
        if rigged:
            require(
                node.get("skin") == 0 and i in doc["scenes"][doc.get("scene", 0)]["nodes"],
                path + " mesh outside scene root",
            )
        (primitive,) = doc["meshes"][node["mesh"]]["primitives"]
        attr = primitive["attributes"]
        require(
            primitive.get("mode", 4) == 4 and {"POSITION", "NORMAL"} <= attr.keys(),
            path + " triangles and normals",
        )
        material = doc["materials"][primitive["material"]]["name"]
        if any(k.lower().endswith("map") for k in catalog["surfaces"].get(material, {})):
            require("TEXCOORD_0" in attr, path + " missing UV for " + material)
        vertices = doc["accessors"][attr["POSITION"]]["count"]
        require(
            all(doc["accessors"][a]["count"] == vertices for a in attr.values()), path + " vertex count"
        )
        if rigged:
            require(
                doc["accessors"][attr["WEIGHTS_0"]]["componentType"] == 5126, path + " float skin weights"
            )
            for weights, joints in zip(array(path, attr["WEIGHTS_0"]), array(path, attr["JOINTS_0"])):
                require(
                    len(weights) == len(joints) == 4
                    and min(weights) >= 0
                    and abs(sum(weights) - 1) < 0.0001
                    and max(joints) < len(names),
                    path + " invalid skin weights or joint",
                )
        idx = primitive["indices"]
        size = doc["accessors"][idx]["count"]
        require(
            size % 3 == 0 and all(0 <= v < vertices for v, in array(path, idx)),
            path + " triangle indices",
        )
        counts[name] = size // 3
    require(counts, path + " no meshes")
    return rig, counts


def validate_actor(actor, spec):
    rig, counts = model(spec["model"], True, spec["rig"])
    names, rest, _ = rig
    require(set(spec["base"]) <= counts.keys(), actor + " base")
    creature = spec["rig"] == "creature_v2"
    if creature:
        profile = spec["anatomy"]
        require(
            actor in catalog["enemies"]
            and not {"held", "wardrobe"} & spec.keys()
            and set(spec["base"]) == counts.keys()
            and "Organic" in counts,
            actor + " creature",
        )
        require(
            profile["strike"] in names
            and 2 <= len(set(profile["support"])) <= 8
            and set(profile["support"]) <= set(names),
            actor + " landmarks",
        )
    options = {"": 0}
    total = sum(counts[k] for k in spec["base"])
    if "wardrobe" in spec:
        for key, layer in spec.get("layers", {}).items():
            for mode in ("on", "off"):
                require(set(layer[mode]) <= counts.keys(), actor + " invalid layer " + key)
            if "replacedBy" in layer:
                require(layer["replacedBy"] in catalog["wardrobes"][spec["wardrobe"]], key)
            total += max(sum(counts[p] for p in layer[mode]) for mode in ("on", "off"))
        socket = sockets[spec["socket"]]
        require(
            socket["bone"] in names
            and len(socket["position"]) == 3
            and len(socket["rotation"]) == 4
            and all(map(math.isfinite, socket["position"]))
            and abs(math.hypot(*socket["rotation"]) - 1) < 0.0001,
            actor + " socket",
        )
        packs = {}
        used = set(counts)
        for key, path in spec["packs"].items():
            kit, parts = model(path)
            require(
                rig == kit and used.isdisjoint(parts), path + " bind pose mismatch or duplicate parts"
            )
            used.update(parts)
            packs[key] = parts
        for slot, items in catalog["wardrobes"][spec["wardrobe"]].items():
            require("default" in items, slot + " missing default")
            sizes = []
            for key, entry in items.items():
                require(
                    set(entry.get("hide", [])) <= set(spec["base"]), actor + " unknown base layer " + key
                )
                require(0 <= entry.get("travel", 0) <= 1, actor + " visual travel " + key)
                source = packs[entry["pack"]] if entry.get("pack") else counts
                require(set(entry.get("parts", [])) <= source.keys(), actor + " missing mesh for " + key)
                size = sum(source[n] for n in entry.get("parts", []))
                if entry.get("hair"):
                    size += sum(counts[n] for n in spec["hair"])
                if entry.get("prop"):
                    require(0 < entry["length"] < 2, key + " missing edge point")
                    options[entry["style"]] = 1
                    size += sum(model(entry["prop"], False)[1].values())
                if entry.get("mantle"):
                    size += 504
                sizes.append(size)
            total += max(sizes)
    if "held" in spec:
        holder = catalog["heroes"][spec["held"]["body"]]
        prop = catalog["wardrobes"][holder["wardrobe"]]["weapon"][spec["held"]["item"]]
        require(
            rig == model(holder["model"])[0] and spec["socket"] == holder["socket"], actor + " grip rig"
        )
        options[prop["style"]] = 1
        total += sum(model(prop["prop"], False)[1].values())
    motion = spec["motion"]
    doc, _ = load(motion)
    require(hierarchy(doc) == rest, motion + " rest pose mismatch")
    clips = {a["name"]: a for a in doc["animations"]}
    for style in options:
        for role in (roles + ["Walk", "Advance"] if creature else roles):
            name = role + style
            key = spec.get("clips", {}).get(name, name)
            require(
                key in clips and 0 < spec.get("contact", {}).get(name, 0.46) < 1,
                motion + " missing clip or invalid contact " + key,
            )
            clip = clips[key]
            require(clip["channels"], motion + " empty " + key)
            for channel in clip["channels"]:
                target = channel["target"]
                bone = doc["nodes"][target["node"]]["name"]
                require(
                    bone in names
                    and (
                        target["path"] == "rotation"
                        or (bone == "pelvis" and target["path"] == "translation")
                    ),
                    motion + " unsupported track " + bone,
                )
                sampler = clip["samplers"][channel["sampler"]]
                times = list(array(motion, sampler["input"]))
                require(
                    times[0][0] == 0
                    and all(a < b for a, b in zip(times, times[1:]))
                    and len(times) == doc["accessors"][sampler["output"]]["count"]
                    and sampler.get("interpolation", "LINEAR") in ("LINEAR", "STEP"),
                    motion + " keyframes",
                )
                for value in array(motion, sampler["output"]):
                    require(
                        all(map(math.isfinite, value))
                        and (target["path"] == "translation" or abs(math.hypot(*value) - 1) < 0.001),
                        motion + " non-unit quaternion",
                    )
    print(
        f"{actor}: {len(names)} joints, {len(clips)} clips, <= {total:,} triangles before coverage masks"
    )


def check_fit_report():
    report = json.loads((assets / "equipment/fit_report.json").read_text())
    for sex in ("male", "female"):
        data = report["figures"][sex]
        reference = catalog["heroes"][sex]["model"]
        old = f"assets/equipment/before_{sex}.glb"
        for k, path in [("fixture", old), ("reference", reference)]:
            require(
                hashlib.sha256(file(path).read_bytes()).hexdigest() == data[k], "Stale fit data " + path
            )
        rig, parts = model(reference)
        prior, original = model(old)
        require(rig == prior, sex + " comparison bind mismatch")
        for stage, meshes in [("before", original), ("after", parts)]:
            for part, test in data[stage]["body"].items():
                name = ("Original" if stage == "before" else "") + part
                require(
                    meshes[name] == test["faces"]
                    and all(0 <= idx < test["faces"] for idx in test["crossingFaces"]),
                    sex + " fit indices",
                )
                if stage == "after":
                    require(
                        not test["crossingFaces"] and test["belowSurface"] == 0,
                        sex + " base skin contact " + name,
                    )
        require(data["transferTest"]["status"] == "bind-pose-pass", sex + " transfer failure")


def check_patterns():
    table = json.loads((assets / "equipment/patterns.json").read_text())
    require(
        table["version"] == 1 and table["rig"] == "mpfb55" and table["units"] == "m", "pattern format"
    )
    require(len(table["patterns"]) >= 15, "missing fit patterns")
    for hero in ("male", "female"):
        spec = catalog["heroes"][hero]
        rig, _ = model(spec["model"])
        require(
            hashlib.sha256(file(spec["model"]).read_bytes()).hexdigest() == table["sources"][hero],
            "refresh patterns after editing reference " + hero,
        )
        for key, recipe in table["patterns"].items():
            f = recipe["profiles"][hero]
            require(set(recipe["bones"]) <= set(rig[0]), key + " anchors")
            require(recipe["slot"] in catalog["wardrobes"][spec["wardrobe"]], key + " slot")
            require(0 <= recipe["minGap"] < recipe["maxGap"], key + " limits")
            if recipe["binding"] == "socket":
                require(f["socket"] == sockets[spec["socket"]], key + " socket")
            else:
                lo, hi = f["bounds"]
                require(len(lo) == len(hi) == 3 and all(a < b for a, b in zip(lo, hi)), key + " bounds")
                require(
                    set(f["anchors"]) == set(recipe["bones"]) and f["triangles"] > 0, key + " profile"
                )


def check_motion_report():
    report = json.loads((assets / "equipment/motion_report.json").read_text())
    for sex in ("male", "female"):
        spec = catalog["heroes"][sex]
        data = report[sex]
        kit = spec["packs"]["kit"]
        for key, path in [("rig", spec["model"]), ("kit", kit), ("motion", spec["motion"])]:
            require(
                hashlib.sha256(file(path).read_bytes()).hexdigest() == data[key],
                "Run tools/motion_report.py after editing " + path,
            )
        sizes = {**model(spec["model"])[1], **model(kit)[1]}

        def check(part, runs):
            require(part in data["pieces"] and part in sizes, "unknown contact mesh")
            end = 0
            for span in runs.split(","):
                start, n = map(int, span.split(":"))
                require(n > 0 and start >= end and start + n <= sizes[part], part + " bad contact range")
                end = start + n

        clips = {a["name"]: a for a in load(spec["motion"])[0]["animations"]}
        require(clips.keys() == data["clips"].keys(), "missing motion report")
        for name, clip in clips.items():
            samples = data["clips"][name]
            times = sorted(
                {v for idx in {s["input"] for s in clip["samplers"]} for v, in array(spec["motion"], idx)}
            )
            require(len(samples) == len(times), name + " sample count")
            for t, s in zip(times, samples):
                require(abs(s["phase"] - t / (times[-1] or 1)) < 0.00001, name + " phase")
                if name.endswith("Blade"):
                    require(
                        len(s["digits"]) == 5 and all(0 <= v < 130 for v in s["digits"]), name + " grip"
                    )
                for part, runs in s["body"].items():
                    check(part, runs)
                for pair, ranges in s["pairs"].items():
                    require(len(pair.split("/")) == len(ranges) == 2, "bad contact pair")
                    for part, runs in zip(pair.split("/"), ranges):
                        check(part, runs)


def validate():
    check_motion_report()
    check_patterns()
    check_fit_report()
    require(catalog["version"] == 2, "catalog version")
    for key, arena in catalog["arenas"].items():
        require(file(arena["map"]).suffix in {".jpg", ".webp", ".jpeg", ".png"}, key + " arena")
        require(arena["label"] and 0.5 <= arena["floor"] <= 0.8, key + " floor")
        for k in ("key", "rim"):
            require(re.fullmatch(r"#[a-fA-F0-9]{6}", arena[k]), key + " light")
    require(0.17 < catalog["effects"]["blade"]["duration"] <= 1, "arc duration")
    for surface in catalog["surfaces"].values():
        require(
            surface.get("effect") in (None, "rift", "wear", "weave", "face", "knit"), "unknown effect"
        )
        for k, v in surface.items():
            if k.lower().endswith("map"):
                file(v)
    for group in ("heroes", "enemies"):
        for actor, spec in catalog[group].items():
            validate_actor(actor, spec)


if __name__ == "__main__":
    validate()
