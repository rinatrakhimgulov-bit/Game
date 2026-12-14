# Character Studio S5.2 — bind-space spatial materials

Status: technical workshop tool only. No replacement of game assets. S4.2 grip remains frozen.

The S5.1 layer model now supports bind-space masks and microrelief baked into existing non-overlapping native UV maps. Eight profiles, up to 12 overlays, uniform/noise/ellipsoid masks with optional arbitrary named-joint anchors (read from inverse bind matrices). sRGB base color; linear data maps; physical height derivatives projected into the existing tangent frame. Output four lossless WebP maps, catalog delta, staged native GLB and mask diagnostic. Original mesh buffer, skeleton, positions, indices, normals, UVs and weights verified unchanged. Color attribute detached if present to avoid double tinting. Repeated UVs and invalid masks rejected. Not a complete mesh import or new UV generator.

Usage:
```
python factory/studio_spatial_material.py recipe.json --out staging
python factory/tests/studio_spatial_material.py research --creature path/to/scavenger.glb --size 512
```

Actual tests:
- Native male and female Body, 26,756 triangles each, 1024 atlas, 654,441 covered texels each, zero sampled UV conflicts or degenerate UV faces, all three layer masks reach surface.
- CI run 49348090807 / job 151861448500, tested commit e4360da2bac7492cf9a64ffbbcf68bfcf359d7f4. Real GLTFLoader/TextureLoader and WebGL preview front/back, 61,607 rendered triangles per view. Existing creature (14) and contract (2) tests, npm test and build passed.
- Native M9 Scavenger Organic (external preserved project artifact, not installed): 28,000 triangles, 512 bake passed; at 1024 original atlas rejected (5 texels >0.2 mm position disagreement); at 2048 original atlas 18 conflicts. Research-only conservative sparse repair isolated 15 triangles, duplicated 45 attribute-identical corners, preserved original geometry and weights exactly, then 512/1024/2048 sampled overlap checks passed. Repaired 1024 spatial bake passed locally. Repair source in separate research branch, not deployed. No WebGL preview of repaired creature validated in CI.
- Repeated UV Shirt and deliberately overlapped triangles rejected. Missing joint rejected. Analytic reflected tangent frame and mask opacity/metal endpoints checked.

Limitations: overlap gate samples texel centers with 0.2 mm spatial tolerance, not continuous intersection proof; no all-mip seam guarantee; normal maps not evaluated on animated poses; no external PBR image ingestion yet; no artistic approval. Browser screenshot uses original neutral base clothes, not new clothing fits. No game runtime changes, no new dependencies. 
