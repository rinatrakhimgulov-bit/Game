# Character Studio S1.0 — recipe-driven authoring

Baseline: M9, 3610dfacd093661bab08a4030b2045ad663bbd44.
This is an additive offline workshop, not a new game engine. Human and creature rigs remain independent. Existing M9 recipes, runtime, catalog, and archive are unchanged.

## One command

```sh
python factory/studio.py recipe.json --out factory/out-studio
```

Install existing factory requirements with `python -m pip install -r factory/requirements.txt`.
For optional Blender remeshing install Blender with Python NumPy support; use `--blender /path/to/blender`.
Outputs are immutable directories keyed by the recipe, source SHA256, tool hashes and dependency versions. The same job returns the previous verified GLB. Failed operations never create a reusable entry.

Each successful job emits module.glb, recipe.json and report.json. The optional remesher also stores the input/output arrays. These are isolated research modules, not finished game characters.

## Edit a human body

```json
{"operation":"edit","family":"human","source":"male","part":"Body",
 "sculpt":[{"op":"push","center":[0.03,1.67,0.07],"radius":[0.05,0.07,0.07],"delta":[0.0015,0,0.001]}]}
```

Use the native human coordinates in meters, Y up. Inspect Reference("male").j / Reference("female").j for actual landmarks. A smooth ellipsoidal falloff controls each operation.
- push: delta vector in meters.
- scale: anisotropic local scale, 0.5..1.5.
- crease: signed displacement along a unit axis, -30..30 mm.
The source part's skin weights, skeleton, UV corners and original triangle sequence are retained. The human region metadata is kept. Normals are recomputed on welded positions. A shape change is rejected if it folds or excessively compresses/stretches source triangles. This does not certify deformation in animation or self-collision.

## Create independent creature anatomy

```json
{"operation":"create","family":"creature","name":"Organic",
 "bones":[{"name":"Root","head":[0,0.6,0]},
 {"name":"body","parent":"Root","head":[0,0.65,0]},
 {"name":"neck","parent":"body","head":[0,0.75,0.1]},
 {"name":"head","parent":"neck","head":[0,0.83,0.15]}],
 "forms":[{"bone":"body","a":[0,0.55,0],"b":[0,0.72,0],"radius":[0.11,0.09],"blend":0.025},
 {"bone":"neck","a":[0,0.71,0.02],"b":[0,0.81,0.12],"radius":[0.065,0.06]},
 {"bone":"head","a":[0,0.79,0.12],"b":[0,0.88,0.16],"radius":[0.08,0.07]}],
 "cuts":[{"center":[0,0.87,0.23],"radius":[0.025,0.02,0.025]}],
 "triangles":6000,"voxel":0.008,"color":[0.35,0.27,0.22]}
```

Use arbitrary parent-first joint trees (4–96 joints, one root) and authored muscle volumes; no human base or human skeleton in this route. No requirement for a predefined number of limbs. Shapes are fused continuously, automatically skinned from the contributing anatomy fields, and exported using the existing Astra native GLB writer. The mesh must be one closed connected component. For separate moving organs create separate modules using the same rig. Existing creature module GLBs can be edited by specifying family=creature, source=path, part=module node, and sculpt operations.

Optional `"remesh":{"voxel":0.008,"triangles":6000}` runs Blender OpenVDB voxel remeshing, decimation and closest-source-triangle barycentric weight transfer, followed by native export. It is allowed only on newly authored creature geometry: remeshing an existing human body would destroy clothing coverage and UV topology. A remesh is rejected for disconnected/open topology, excessive volume change or transfer distance.

## S1.1: connect authoring to the existing pipeline

Inspection without building: recipe `{"operation":"inspect","family":"human","source":"male"}`, then `python factory/studio.py inspect.json`. Returns actual joint coordinates and part bounds, not a long source listing. Creature inspection uses a native creature GLB path.

All sculpt strokes may specify an `anchor` bone. Then center is an offset in meters from that joint, in the bind-space axes (not local rotation axes).

In the existing Creature Factory v2 recipe, optional `studioSculpt` accepts the same stroke list. The operation runs on Organic before garment fitting, paint and atlas creation. The original skeleton and motion are unchanged; the existing factory quality gate is still required. Example:

```json
"studioSculpt": [
  {"op":"push","anchor":"chest","center":[0,0.12,0],"radius":[0.09,0.09,0.09],"delta":[0,0.004,0]}
]
```

This optional field does not change any legacy recipe. The regression uses the real gravehound recipe to prove the new operation changes the exported Organic mesh without altering its animation or rig, and verifies its native package. New arbitrary skeletons are still exported as isolated modules until their movement semantics are implemented.

## Regression / reusable examples

```sh
python factory/tests/studio.py s1-output --blender
```

This creates repeatable male/female sculpt tests, a six-limb geometry fixture, an edit of that fixture, and a Blender remesh candidate; the generated recipes are in s1-output/recipes. These are engineering fixtures, NOT art assets. Checks enforce cache integrity, family separation, and rejection of destructive edits.

## What S1 does not solve

No automatic conversion of concept images into high quality 3D. No finished humans or monsters. No new animation generation, garment fit, grip, texture baking, corrective morphs, or game catalog promotion in S1. Blender remeshing is not anatomical retopology and does not guarantee deformation quality. Native projection UVs for newly generated surfaces are temporary, not unique PBR atlases. Do not silently downgrade existing artist-approved materials or animation. All modules remain staged until assembled, animated and approved in the existing factory.

Next tools should attach to this recipe interface and use the existing workshop rather than duplicate it. A production-ready handoff requires actual artistic review and runtime testing, not only passing geometry tests.
