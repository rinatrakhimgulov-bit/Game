"""Run python3 pack.py PATH_TO_WEB_ASSETS to regenerate the MPFB set offline."""

from pathlib import Path
import sys
import subprocess
import numpy as np

sys.path.insert(0, str(Path(__file__).parent / "tools"))
from avatar import Body
from glb import ROOT, File
from motion import export, grip
from field import project, carapace, field_tools, tendrils
from shapes import costume, mutation, prop
import json


def pack(b):
    f = File(b)
    gear = File(b)
    j = b.j
    pos, tri, source, uv, skin = b.mesh()
    centers = pos[source[tri]].mean(axis=1)
    x, y, z = centers.T
    head = (y > j["neck_01"][1] - 0.085) & (abs(x) < 0.117)
    wrist = j["hand_l"]
    direction = wrist - j["lowerarm_l"]
    hands = (np.stack([abs(x), y, z], axis=1) - wrist) @ direction > -0.033 * np.linalg.norm(direction)
    arms = abs(x) > abs(j["lowerarm_r"][0]) * 0.72
    hands &= abs(x) > abs(wrist[0]) * 0.77
    f.mesh("Face", "outlaw" if b.id == "male" else b.id, pos, tri[head], source, uv, skin, rough=0.63)
    if b.foe:
        f.mesh("Arms", b.id, pos, tri[arms], source, uv, skin, rough=0.56)
    else:
        f.mesh("Forearms", b.id, pos, tri[arms & ~hands], source, uv, skin, rough=0.69)
        f.mesh("Hands", b.id, pos, tri[hands], source, uv, skin)
        # Reuse the finger topology for close-fitting articulated gloves.
        gp = pos.copy()
        for side, sign in [("r", -1), ("l", 1)]:
            center = j["middle_01_" + side]
            take = sign * pos[:, 0] > 0.3
            gp[take] = center + (pos[take] - center) * 1.045
        gear.mesh("Gloves", "hide", gp, tri[hands], source, uv, skin, rough=0.48)

    def item(name, id, mat=None, folder=f, rigid=None, **opts):
        p, t, s, u, w = b.mesh(id)
        if rigid:
            w = np.zeros_like(w)
            w[:, b.names.index(rigid)] = 1
        if name == "Crop":
            p[:, 1] += 0.001
            p[:, 2] -= 0.006
        if name == "Helmet":
            opts.update(metal=0.28, rough=0.65, cutout=True)
        if name == "Skull":
            center = j["head"]
            # Pull the heavy horn crown back to a damaged human cranium.
            p[:, 2] = center[2] + np.where(p[:, 2] < center[2], 0.235, 0.84) * (p[:, 2] - center[2])
            p[:, 0] *= 0.8
            p[:, 1] = center[1] + (p[:, 1] - center[1]) * 0.906
        if name == "Boots" and not b.foe:
            # Remove the white sock insert concealed by the cargo trousers.
            v = u[t].mean(axis=1)
            t = t[~((v[:, 0] > 0.71) & (v[:, 1] < 0.29))]
        if name == "Helmet":
            t = t[p[s[t], 1].mean(axis=1) > j["eye_l"][1] + 0.014]
        if name == "Shirt":
            p[:, 1] -= 0.093 * np.clip((j["upperarm_l"][1] - 0.164 - p[:, 1]) / 0.2, 0, 1)
            p[:, 0] *= 1.033
            p[:, 2] = 0.013 + (p[:, 2] - 0.013) * 1.062
        if name == "Treads":
            p[:, 1] *= 0.82
        if name == "Pants":
            if b.id == "female":
                # Fit each leg around its own joint axis, preserving belt and boot cuffs.
                for side, sign in [("r", -1), ("l", 1)]:
                    take = sign * p[:, 0] > 0
                    v = p[take]
                    y = v[:, 1]
                    hip, knee, foot = (j[k + "_" + side] for k in ("thigh", "calf", "foot"))
                    t = np.clip((y - knee[1]) / (hip[1] - knee[1]), 0, 1)
                    u = np.clip((y - foot[1]) / (knee[1] - foot[1]), 0, 1)
                    center = np.where((y >= knee[1])[:, None], knee + t[:, None] * (hip - knee), foot + u[:, None] * (knee - foot))
                    gain = np.clip((0.93 - y) / 0.19, 0, 1) * np.clip((y - 0.17) / 0.15, 0, 1)
                    v[:, 0] = center[:, 0] + (v[:, 0] - center[:, 0]) * (1 - 0.19 * gain)
                    v[:, 2] = center[:, 2] + (v[:, 2] - center[:, 2]) * (1 - 0.15 * gain)
                    p[take] = v
            # Tuck trouser cuffs inside both boot heights.
            for side, sign in [("r", -1), ("l", 1)]:
                take = sign * p[:, 0] > 0
                anchor = j["foot_" + side][[0, 2]]
                k = np.clip((0.3 - p[take, 1]) / 0.142, 0, 1)
                p[np.ix_(take, [0, 2])] = anchor + (p[take][:, [0, 2]] - anchor) * (
                    1 - (0.34 if b.foe else 0.19) * k[:, None]
                )
        if name == "Pants" and b.id == "female":
            # Second fitting: close the waistband and reduce thigh volume,
            # preserving ankle overlap, the crotch seam and the existing rig.
            y = p[:, 1]
            waist = np.clip((y - 0.78) / 0.15, 0, 1)
            p[:, 0] *= 1 - 0.10 * waist
            p[:, 2] = 0.045 + (p[:, 2] - 0.045) * (1 - 0.12 * waist)
            for side, sign in [("r", -1), ("l", 1)]:
                take = sign * p[:, 0] > 0
                v = p[take]
                y = v[:, 1]
                hip, knee, foot = (j[k + "_" + side] for k in ("thigh", "calf", "foot"))
                t = np.clip((y - knee[1]) / (hip[1] - knee[1]), 0, 1)
                u = np.clip((y - foot[1]) / (knee[1] - foot[1]), 0, 1)
                center = np.where((y >= knee[1])[:, None], knee + t[:, None] * (hip - knee), foot + u[:, None] * (knee - foot))
                gain = np.clip((0.89 - y) / 0.13, 0, 1) * np.clip((y - 0.17) / 0.18, 0, 1)
                v[:, 0] = center[:, 0] + (v[:, 0] - center[:, 0]) * (1 - 0.12 * gain)
                v[:, 2] = center[:, 2] + (v[:, 2] - center[:, 2]) * (1 - 0.10 * gain)
                p[take] = v
        if b.foe and name == "Pants":
            mat = "Rags"
            u = project(p[s], "Weave", b)
        if b.foe and name == "Shroud":
            mat = "Shroud"
            u = project(p[s], "Shirt", b)
        if not b.foe and name in ("Shirt", "Pants", "Treads"):
            region = {"Shirt": "Shirt", "Pants": "Weave", "Treads": "Boots"}[name]
            u = project(p[s], region, b)
            mat = b.id + region.lower()
        folder.mesh(name, mat or name, p, t, s, u, w, **opts)

    item("Eyes", "low-poly", rigid="head", rough=0.18)
    item("Pants", "toigo_wool_pants" if b.foe else "cortu_cargo_pants", "Pants" if b.foe else "Cargo")
    item(
        "Boots",
        "rehmanpolanski_viking_boots" if b.foe else "shoes02",
        "Treads" if b.foe else "Boots",
        rough=0.66,
    )
    if b.foe:
        item("Shroud", "toigo_basic_tucked_t-shirt")
        item("Skull", "culturalibre_skull_helmet", rigid="head", rough=0.48)
        mutation(f)
        tendrils(f)
    else:
        item("Brows", "eyebrow004", rigid="head", cutout=True)
        item("Lashes", "eyelashes01", rigid="head", cutout=True)
        if b.id == "male":

            item("Undercut", "short04", rigid="head", cutout=True)
            item("Crop", "cortu_short_messy_hair", rigid="head", cutout=True)
        else:
            item("Pony", "ponytail01", rigid="head", cutout=True)
        item("Shirt", "toigo_basic_tucked_t-shirt")
        item(
            "Helmet", "culturalibre_motorcycle_helmet", folder=gear, rigid="head", rough=0.36, metal=0.38
        )
        item("Treads", "rehmanpolanski_viking_boots", folder=gear, rough=0.58)
        costume(gear, f)
        carapace(gear)
        field_tools(gear)
        gear.save("equipment/" + b.id + ".glb")
    f.save(("enemies/" if b.foe else "characters/") + b.id + ".glb")
    export(b)
    if not b.foe:
        p, r = grip(b, "r")
        return dict(bone="hand_r", position=p.round(6).tolist(), rotation=r.as_quat().round(6).tolist())


if __name__ == "__main__":
    source = Path(sys.argv[1])
    sockets = {}
    for actor in ["male", "female", "sentinel"]:
        socket = pack(Body(source, actor))
        if socket:
            sockets[actor] = socket
    (ROOT / "equipment/sockets.json").write_text(json.dumps(sockets, indent=2) + "\n")
    prop("relic", False)
    prop("pulse", True)
    prop("salvage", False)
    for key in ["Diffuse", "Rough", "nor_gl"]:
        subprocess.run(
            [
                "convert",
                source / ("metal_plate_02-" + key + ".jpg"),
                "-resize",
                "512x512",
                "-quality",
                "88",
                ROOT / "textures" / ("iron_" + key.lower() + ".webp"),
            ],
            check=True,
        )
    for line in (Path(__file__).parent / "tools/maps.txt").read_text().splitlines():
        src, dest, size = line.split()
        subprocess.run(
            [
                "convert",
                source / "textures" / src,
                "-resize",
                size + "x" + size + ">",
                "-quality",
                "88",
                ROOT / "textures" / (dest + ".webp"),
            ],
            check=True,
        )
