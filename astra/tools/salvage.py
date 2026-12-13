"""Author the optional scavenger set in a new pack. No runtime edits."""

from pathlib import Path
import hashlib
import json
import sys
import numpy as np
from avatar import Body
import glb
from shapes import Parts, leather, carbon, trim, iron


def make_package(source):
    out = Path(__file__).resolve().parents[1] / "packs/salvage"
    patch = {
        "heroes": {},
        "wardrobes": {
            "field": {
                "weapon": {
                    "nailBat": {
                        "prop": "assets/weapons/scrapper.glb",
                        "style": "Blade",
                        "length": 0.516,
                        "travel": 0.079,
                    }
                },
                "head": {"hunger_head": {"pack": "dust", "parts": ["Dust"], "hair": True}},
            }
        },
    }
    data = {
        "source": "ISKAZHENIE / Astra, tools/salvage.py, original meshes fitted to MPFB",
        "license": "Project assets, MPFB rig CC0. See tools/credits/README.md",
        "files": {},
        "patch": patch,
    }

    def add(f, dest):
        name = Path(dest).name
        f.save(name)
        data["files"][dest] = {
            "file": name,
            "sha256": hashlib.sha256((out / name).read_bytes()).hexdigest(),
        }

    for sex in ["male", "female"]:
        b = Body(source, sex)
        f = glb.File(b)
        p = Parts(f)
        center = b.j["head"]
        # A soft folded wrap with a reinforced seam and narrow retaining strap.
        phase = np.linspace(0, 2 * np.pi, 36, endpoint=False)
        rings = []
        for i in range(13):
            t = i / 12
            w = 0.079 - 0.022 * t + 0.004 * np.sin(i * 2.7)
            x = w * np.sin(phase)
            z = (0.083 + 0.003 * np.cos(i * 2.7)) * np.cos(phase) + 0.037
            y = 0.001 - 0.091 * t + 0.009 * np.cos(phase * 3.0 + t) + 0.008 * np.sin(phase * 2)
            rings.append(center + np.stack([x, y, z], 1))
        p.add(rings[::-1], "head", [carbon, leather, carbon, "403531"] * 3 + [carbon])
        for s in (-1, 1):
            p.band(
                center + [0.053 * s, -0.022, 0.094],
                [0.009, 0.02, 0.004],
                trim,
                "head",
                (0, 35 * s, 6 * s),
                n=10,
            )
        p.finish("Dust", metal=0.08, rough=0.87)
        path = f"assets/equipment/dust_{sex}.glb"
        patch["heroes"][sex] = {"packs": {"dust": path}}
        add(f, path)
    f = glb.File()
    p = Parts(f)
    phase = np.linspace(0, np.pi * 2, 16, endpoint=False)
    rings = []
    for y, r in [
        (-0.08, 0.023),
        (-0.068, 0.022),
        (-0.05, 0.017),
        (0.11, 0.017),
        (0.24, 0.032),
        (0.32, 0.041),
        (0.487, 0.043),
        (0.51, 0.037),
        (0.516, 0.026),
    ]:
        rings.append(np.stack([r * np.sin(phase), np.full(16, y), r * np.cos(phase)], 1))
    p.add(rings, None, [iron, leather, carbon, leather, "925134", "744331", "9e704d", "70513d", "482e22"])
    for i in range(9):
        p.band(
            [0, -0.038 + i * 0.017, 0],
            [0.019, 0.007, 0.019],
            leather if i % 2 else carbon,
            rotation=(0, 0, 9),
            n=12,
        )
    for i in range(3):
        p.band([0, 0.31 + 0.084 * i, 0], [0.046, 0.018, 0.046], iron if i != 1 else trim, n=16)
    for i in range(14):
        angle = i * 2.4
        p.band(
            [0.048 * np.cos(angle), 0.32 + 0.012 * i, 0.048 * np.sin(angle)],
            [0.008, 0.021, 0.008],
            iron,
            rotation=(0, -np.degrees(angle), -90),
            n=8,
        )
    p.finish("Scrapper", metal=0.24, rough=0.57)
    add(f, "assets/weapons/scrapper.glb")
    (out / "package.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    glb.ROOT = Path(__file__).resolve().parents[1] / "packs/salvage"
    make_package(Path(sys.argv[1]))
