"""Build a portable catalog delta and mesh files using Astra's existing rig, lab and fitter."""

from pathlib import Path
from copy import deepcopy
import sys, json, re, hashlib, subprocess
import numpy as np
from jsonschema import Draft202012Validator
from PIL import Image

HERE = Path(__file__).resolve().parent
ASTRA = HERE.parent / "astra"
sys.path.insert(0, str(ASTRA / "tools"))
from patterns import Mesh, Reference, CATALOG, SOCKETS
from glb import File
from fit_asset import adapt, add_mesh, report as fit_report
from field import project


def ensure(condition, message):
    if not condition:
        raise ValueError(message)


def read(path):
    return Path(path).read_text(encoding="utf-8")


def load(path):
    return json.loads(read(path), parse_constant=lambda v: (_ for _ in ()).throw(ValueError(v)))


def write(path, obj):
    path.write_text(
        json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def bridge(work, mode, data):
    path = work / (mode + ".json")
    write(path, data)
    step = subprocess.run(["node", HERE / "bridge.mjs", mode, path], cwd=ASTRA, capture_output=True)
    if step.returncode:
        lines = step.stderr.decode(errors="replace").splitlines()
        reason = next((line for line in lines if line.startswith("Error:")), "Invalid laboratory input")
        raise ValueError(f"{mode}: {reason}")
    result = step.stdout
    if result:
        return json.loads(result)


def checked_job(job):
    Draft202012Validator(load(HERE / "schema.json")).validate(job)
    family = load(HERE / "library/families.json")[job["family"]]
    ensure(family["rig"] == "mpfb55", "Family needs a separate rig adapter")
    ensure(
        job["id"] not in CATALOG["enemies"] and job["id"] not in CATALOG["heroes"], "ID already installed"
    )
    ensure(job["brief"].strip() and job["label"].strip(), "Empty name or art brief")
    modules = load(HERE / "library/modules.json")
    selected = {key: modules[key] for key in job["modules"]}
    if family["mutation"]:
        ensure(
            any(
                m["type"] in ("tentacles", "horns", "spikes", "claws", "tail", "growth")
                for m in selected.values()
            ),
            "Mutant requires distinct anatomy, not just a material",
        )
    for key, m in selected.items():
        ensure(m["binding"] in {"native", "retarget", "fit"}, "Unknown binding " + key)
        if m["binding"] == "retarget":
            ensure(
                m["source"] == "sentinel"
                and m["type"] in {"tentacles", "horns", "spikes", "claws", "growth"},
                "Retarget is restricted to approved sentinel anatomy",
            )
        ensure(job["family"] in m["families"], "Incompatible anatomy " + key)
        conflicts = set(m["conflicts"]) & (job["equipment"].keys() | selected.keys())
        ensure(not conflicts, f"{key} conflicts with {sorted(conflicts)}")
        ensure(re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_]{0,62}", m["node"]), "Invalid module node")
    return family, selected


def external(key, credits):
    record = load(HERE / "library/inputs.json")[key]
    root = (HERE / "library").resolve()
    path = (root / record["file"]).resolve()
    ensure(path.is_relative_to(root) and path.stat().st_size <= 12 * 1024**2, "Invalid library input")
    ensure(
        record["source"].strip() and record["license"].strip() and record["sha256"] == digest(path),
        "Check provenance/digest " + key,
    )
    credits[key] = record
    return path


def skin(file, a, ref, positions, transform=None):
    weights = a["WEIGHTS_0"].astype(float)
    ids = a["JOINTS_0"]
    ensure(
        ids.dtype.kind == "u"
        and ids.max() < len(ref.names)
        and np.min(weights) >= 0
        and np.allclose(weights.sum(axis=1), 1, atol=0.0001),
        "Invalid source weights",
    )
    full = np.zeros((len(weights), len(ref.names)))
    np.add.at(full, (np.arange(len(weights))[:, None], ids), weights)
    sk = file.doc["skins"][0]
    ensure([file.doc["nodes"][i]["name"] for i in sk["joints"]] == ref.names, "Wrong joint order")
    ibm = file.get(sk["inverseBindMatrices"]).reshape(-1, 4, 4)
    if transform is None:
        ensure(
            np.array_equal(ibm, ref.get(ref.doc["skins"][0]["inverseBindMatrices"]).reshape(-1, 4, 4)),
            "Incompatible inverse bind matrices",
        )
    else:
        # Approved MPFB rigs use translation-only bind transforms. Preserve offsets
        # from each joint, including individually weighted finger attachments.
        ensure(np.allclose(ibm[:, :3, :], np.eye(4)[:3]), "Unsupported rotated source bind")
        origin = full @ (-ibm[:, 3, :3].astype(float))
        scale = np.array(transform.get("scale", [1, 1, 1]))
        shift = np.array(transform.get("offsetMm", [0, 0, 0])) / 1000
        ensure(
            scale.shape == shift.shape == (3,)
            and np.all((scale >= 0.5) & (scale <= 1.5))
            and abs(shift).max() <= 0.15,
            "Module transform outside limits",
        )
        positions[:] = full @ ref.heads + (positions - origin) * scale + shift
    return full


def compose(job, work, output, *, studio=None):
    family, modules = checked_job(job)
    sex = family["body"]
    ref = Reference(sex)
    id = job["id"]
    credits = {}
    for key in job.get("references", []):
        external(key, credits)
    hero = CATALOG["heroes"][sex]
    shape = dict(jaw=0, build=0, hair="native", scar=False)
    shape.update(job["shape"])
    selection = bridge(work, "select", {**job, "shape": shape, "sex": sex})
    parts = {}
    fit = {}

    def append(mesh, name, mod=None):
        target = mod["node"] if mod else name
        ensure(target not in parts, "Duplicate module " + target)
        node, a, faces, material = mesh.part(name)
        positions = a["POSITION"].astype(float)
        mode = mod["binding"] if mod else "native"
        if mod:
            ensure(mod["anchor"] in ref.j, "Unknown anchor " + target)
        if mode == "fit":
            src = Reference(mod["sourceBody"])
            positions, w, profile = adapt(src, ref, mod["pattern"], positions, faces)
            ensure(mod["anchor"] in profile["bones"], "Pattern anchor mismatch")
            fit[target] = fit_report(ref, profile, positions, faces, [])
        else:
            ensure(mode in ("native", "retarget") and node.get("skin") == 0, "Invalid skin or binding")
            w = skin(mesh, a, ref, positions, mod if mode == "retarget" else None)
            if mod:
                ensure(
                    w[:, ref.names.index(mod["anchor"])].max() > 0, "Attachment has no anchor influence"
                )
        parts[target] = (positions, a, faces, w, deepcopy(material), node.get("extras"))

    for rel in selection["files"]:
        src = Mesh(ASTRA / rel)
        names = {n["name"] for n in src.doc["nodes"] if "mesh" in n}
        for name in selection["parts"]:
            if name in names:
                append(src, name)
    ensure(set(parts) == set(selection["parts"]), "Wardrobe part missing")
    replaced = set()
    for key, m in modules.items():
        if m.get("replace", False):
            name = m["node"]
            ensure(
                name in {"Pants", "Shirt", "Boots", "Belt"} and name in parts and name not in replaced,
                "Replacement needs one matching installed clothing layer",
            )
            replaced.add(name)
            del parts[name]
        source = m["source"]
        if source == "sentinel":
            path = ASTRA / CATALOG["enemies"][source]["model"]
        elif source == "kit":
            path = ASTRA / hero["packs"]["kit"]
        elif source == "body":
            path = ref.path
        else:
            path = external(source, credits)
        append(Mesh(path), m.get("mesh", m["node"]), m)
    weaves = studio.human_fit(parts, ref, fit, replaced) if studio else {}
    ensure(job["materials"].keys() <= parts.keys(), "Material target not in this loadout")
    packed = work / "positions.f32"
    np.concatenate([v[0] for v in parts.values()]).astype("<f4").tofile(packed)
    bridge(
        work,
        "deform",
        dict(
            positions=str(packed),
            shape=shape,
            joints={
                "waist": ref.j["pelvis"][1],
                "shoulder": ref.j["upperarm_l"][1],
                "eye": ref.j["eye_l"][1],
            },
        ),
    )
    changed = np.fromfile(packed, "<f4").reshape(-1, 3)
    if studio:
        changed = studio.human_shape(changed, parts, ref)
    actor = File(ref)
    files = {}
    surfaces = {}
    sources = {}

    def include(dest, src):
        if dest in files:
            return
        leaf = dest.split("/")[1] + "_" + Path(dest).name
        destfile = output / leaf
        if src != destfile:
            destfile.write_bytes(src.read_bytes())
        files[dest] = {"file": leaf, "sha256": digest(destfile)}

    offset = 0
    (output / "modules").mkdir()
    for name, (origin, a, faces, w, mat, extras) in parts.items():
        p = changed[offset : offset + len(origin)].astype(float)
        offset += len(origin)
        edit = job["materials"].get(name, {})
        original = mat["name"]
        surface = deepcopy(CATALOG["surfaces"].get(original, {}))
        if "surface" in edit:
            surface = deepcopy(CATALOG["surfaces"][edit["surface"]])
        if "color" in edit:
            surface["color"] = edit["color"]
        if "texture" in edit:
            key = edit["texture"]
            path = external(key, credits)
            dest = f"assets/textures/{id}_{key.lower()}.webp"
            ensure(key.lower() == key, "Texture input IDs must be lowercase")
            with Image.open(path) as im:
                ensure(
                    im.format in ("PNG", "WEBP", "JPEG") and max(im.size) <= 4096,
                    "Texture format or size",
                )
                im.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
                tex = work / Path(dest).name
                im.convert("RGBA").save(tex, "WEBP", quality=90, method=6)
            include(dest, tex)
            surface["map"] = dest
        if name == "Body" and edit.get("projection", "uv") != "uv":
            raise ValueError("Body requires the original UV layout")
        if edit.get("projection", "uv") != "uv":
            a["TEXCOORD_0"] = project(p, edit["projection"], ref) * [1, -1] + [0, 1]
        if name == "Body" and shape["scar"]:
            x, y, z = p.T
            h = y - ref.j["eye_l"][1]
            mark = np.exp(-(((x - 0.043 - 0.35 * h) / 0.006) ** 2) - ((h + 0.03) / 0.035) ** 2) * (
                z > 0.075
            )
            a["COLOR_0"] = 1 - mark[:, None] * [0.28, 0.72, 0.74]
        if name in weaves:
            ensure(not ("surface" in edit or "texture" in edit), "Choose a weave or an external texture")
            folder, maps = weaves[name]
            surface.update(maps)
            for path in maps.values():
                include(path, folder / ("textures_" + Path(path).name))
        if edit or name in weaves:
            alias = id + "_" + name
            mat["name"] = alias
            surfaces[alias] = surface
            pbr = mat.setdefault("pbrMetallicRoughness", {})
            for prop in ["roughness", "metalness"]:
                if prop in edit:
                    pbr["metallicFactor" if prop == "metalness" else "roughnessFactor"] = edit[prop]
        for slot, path in surface.items():
            if slot.lower().endswith("map"):
                ensure("TEXCOORD_0" in a, "Texture needs UV on " + name)
                include(path, ASTRA / path)
        sources[name] = dict(material=mat["name"], surface=surface, triangles=len(faces))
        # The very same topology and weights go into the actor and reusable part.
        single = File(ref)
        for out in (actor, single):
            add_mesh(out, name, a, faces, mat, p, w)
            if extras:
                out.doc["nodes"][-1]["extras"] = extras
        single.save(output / "modules" / (name + ".glb"))
    dest = "assets/enemies/" + id + ".glb"
    model = output / ("enemies_" + id + ".glb")
    actor.save(model)
    include(dest, model)
    spec = dict(
        model=dest,
        motion=hero["motion"],
        rig=hero["rig"],
        base=list(parts),
        label=job["label"],
        socket=hero["socket"],
    )
    include(spec["motion"], ASTRA / spec["motion"])
    if selection.get("prop"):
        spec["held"] = dict(body=sex, item=job["equipment"]["weapon"])
        prop = selection["prop"]
        include(prop, ASTRA / prop)
        for mat in Mesh(ASTRA / prop).doc["materials"]:
            for slot, path in CATALOG["surfaces"].get(mat["name"], {}).items():
                if slot.lower().endswith("map"):
                    include(path, ASTRA / path)
    package = {
        "source": "ISKAZHENIE factory v1 / " + id,
        "license": "Project materials and CC0. See credits.json and astra/tools/credits",
        "files": files,
        "patch": {"enemies": {id: spec}, "surfaces": surfaces},
    }
    write(output / "credits.json", credits)
    write(
        output / "modules.json",
        dict(body=sex, surfaces=sources, anchors=modules, hand=SOCKETS[sex], fit=fit),
    )
    return package, ref, modules, fit
