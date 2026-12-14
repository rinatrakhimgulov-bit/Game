# Character Studio S2 — high-detail master and normal baking

Base: S1.1. Additive offline production capability. No mobile DCC dependency, no runtime/catalog changes.

## One production command

```sh
python factory/studio_detail.py detail.json --out factory/out-detail
```

Requires existing factory Python requirements and Blender with NumPy support. Supply `--blender /path/to/blender` if needed.

Human job:
```json
{"family":"human","source":"male","part":"Body","levels":1,"size":256,
 "atlas":"preserve",
 "brushes":[{"type":"groove","center":[0,1.35,0.12],"radius":[0.09,0.08,0.05],
 "axis":[1,0,0],"depth":0.0006,"wavelength":0.045}]}
```

Creature job: family=creature, source=existing native non-human GLB path, part=Organic. Use atlas=unique for previously tiled UVs, or preserve for a valid unique source layout. Human UVs and regional clothing metadata are preserved, not re-unwrapped.

Coordinates are meters in existing Astra bind space. Optional brush anchor names a bone; center is then offset from the authored joint. Inspect source joint positions and part bounds with S1 before selecting the brush center. Four supported tools: ridge, groove, nodules, raise. Radius controls localized falloff; depth is non-negative (groove subtracts); axis sets directional pattern. Wavelength controls spacing. Max 32 brushes, combined depth <=12 mm. Limits prevent destructive automatic operations; do not lower them to force acceptance.

S2 subdivides welded source triangles with deterministic shared-edge midpoint subdivision and exact face lineage, creates actual high-density geometry in Blender, saves an editable .blend master and transfers differential normals onto the original low-density mesh UVs by barycentric correspondence. The first BVH ray approach was rejected after detecting back-facing projections on thin human anatomy. The final method does not cast rays across adjacent surfaces. Tangent frame uses the same exported UV convention as normal_atlas.py; a neutral baseline preserves authored low-poly shading. Low-poly positions, oriented faces, native skin and rig are preserved. For a creature new unique UV layout the texture package must be rebaked before use. The normal map is a separate staged file, not yet installed in a catalog.

## Outputs

- master.blend — real high-poly geometry for offline editing.
- module.glb — original low-poly mesh with original native rig, or new unique UVs for a creature.
- normal.webp — lossless projected normal map.
- baseline.webp — same projection without authored details.
- recipe.json, settings.json, report.json — inputs, resolved coordinates and measured checks.

Cache keys include source bytes, recipe, relevant tool hashes and dependency versions. Cache hits verify output digests. No accepted record on failed operations.

## Scope and limitations

This tool is for secondary geometric detail, not automatic creation of primary anatomy or a full image-to-3D solution. It does not certify high-poly artistic quality, animation behavior, global self-collision, runtime rendering parity or garment fit. Normal maps cannot change the silhouette; silhouette changes belong in S1 geometry or a future mesh authoring tool. High-poly subdivisions do not represent anatomical retopology. Source texture integration and complete model export require a later stage. Existing baked textures are not silently replaced.

Test: `python factory/tests/studio_detail.py s2-output`. Results are engineering fixtures, not artistic approval. Use the existing factory and quality gates for assembled game characters.
