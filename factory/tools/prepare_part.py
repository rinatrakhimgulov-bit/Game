"""Blender 4.3 background adapter for a trusted, authored local anatomical part.
Exports static local, Y-up geometry. Binding and projection happen in Creature Factory.
"""

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "astra/tools"))
from glb import File


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--mesh", help="exact Blender object name, required for multi-mesh scenes")
    parser.add_argument("--node", default="Attachment")
    parser.add_argument("--origin", choices=["bounds", "base", "preserve"], default="bounds")
    parser.add_argument("--budget", type=int, default=3000)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    source = args.source.resolve(strict=True)
    target = args.target.resolve()
    if not (32 <= args.budget <= 25000 and re.fullmatch("[a-zA-Z][a-zA-Z_0-9]{0,62}", args.node)):
        parser.error("Choose a valid node name and a triangle budget of 32 to 25000")
    if target.exists() or target.suffix != ".glb":
        parser.error("Supply a new .glb path")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    loaders = {
        ".glb": bpy.ops.import_scene.gltf,
        ".obj": bpy.ops.wm.obj_import,
        ".ply": bpy.ops.wm.ply_import,
    }
    loader = loaders.get(source.suffix.lower())
    if not loader:
        parser.error("Supported sources: GLB, OBJ, PLY")
    loader(filepath=str(source))
    objects = [
        o
        for o in bpy.context.scene.objects
        if o.type == "MESH" and (not args.mesh or o.name == args.mesh)
    ]
    if len(objects) != 1:
        parser.error("Select exactly one mesh with --mesh")
    obj = objects[0]
    obj.data.calc_loop_triangles()
    total = len(obj.data.loop_triangles)
    if total > args.budget:
        mod = obj.modifiers.new(name="Triangle budget", type="DECIMATE")
        mod.ratio = 0.99 * args.budget / total
        mod.use_collapse_triangulate = True
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(graph)
    mesh = evaluated.to_mesh()
    mesh.calc_loop_triangles()
    t = np.array([list(face.vertices) for face in mesh.loop_triangles], dtype=int)
    if not 0 < len(t) <= args.budget:
        parser.error("Empty mesh or simplify further in source DCC")
    pos = np.array([list(evaluated.matrix_world @ v.co) for v in mesh.vertices])
    points = pos[:, [0, 2, 1]] * [1, 1, -1]
    if evaluated.matrix_world.to_3x3().determinant() < 0:
        t = t[:, [0, 2, 1]]
    if args.origin != "preserve":
        pivot = (points.min(0) + points.max(0)) / 2
        if args.origin == "base":
            pivot[1] = points[:, 1].min()
        points -= pivot
    if not np.isfinite(points).all():
        parser.error("Invalid coordinates")
    glb = File()
    glb.mesh(args.node, "Attachment", points, t)
    glb.save(target)
    print(
        json.dumps(
            {
                "inputSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
                "mesh": args.node,
                "triangles": len(t),
                "file": target.name,
                "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
            }
        )
    )


if __name__ == "__main__":
    main()
