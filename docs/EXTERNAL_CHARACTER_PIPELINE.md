# External Character Pipeline — E1

Purpose: recreate an existing approved 2D character as an authored 3D asset, then adapt it to Astra. Never replace the approved concept with procedural anatomy or a generated beauty render. The former Creature Factory remains available in reserve.

## External tools (offline production only)

| Tool | Upstream | Role | Status |
| --- | --- | --- | --- |
| TRELLIS.2 | https://github.com/microsoft/TRELLIS.2 | Image to textured PBR GLB; official setup requires NVIDIA CUDA and >=24 GB VRAM | Candidate; inference not run |
| TripoSR | https://github.com/VAST-AI-Research/TripoSR | Lower-resource image-to-mesh baseline | Candidate; inference not run |
| Blender | https://www.blender.org/ | Topology, transform baking, retopology, garment and weapon separation, GLB export | Planned |
| UniRig | https://github.com/VAST-AI-Research/UniRig | Skeleton and skinning proposals | Planned; must retarget to Astra |
| MPFB | https://github.com/makehumancommunity/mpfb2 | Reusable parametric human body | Existing Astra body lineage; verify imported compatibility |
| NVIDIA Blueprint | https://github.com/NVIDIA-AI-Blueprints/3d-object-generation | Optional Blender production reference | Research only |
| AMD ROCm | https://github.com/ROCm/ROCm | Alternative compute infrastructure; not a model generator | No CUDA parity assumed |

Review exact pinned versions, code, model weights, dependent checkpoints, training/data and output terms before use. MIT for a repository does not establish all dependency or output rights. Do not send private concept images to third-party services without approval. Use local or explicitly authorized GPU infrastructure.

## E1: implemented staging adapter

Astra's existing `patterns.Mesh` expects local uncompressed GLB with external catalog materials. Typical image-to-3D exports embed PBR textures and can use EXT_texture_webp. Run:

```sh
python factory/external_glb.py candidate.glb --out /tmp/character_stage \
  --asset-id survivor_candidate --provider TRELLIS.2 \
  --license "record verified terms here" --provenance "record model revision and concept hash here"
python factory/tests/external_glb.py
```

Adapter writes a staged GLB, extracted lossless PNG maps, channel-separated roughness/metalness, and staging.json with provenance, checksums and surfaces mapping. The geometry/skin BIN buffer is preserved byte for byte, including now-unreferenced image bytes; compaction is later. It cannot certify topology, anatomical likeness, rigging, UV/tangent correctness, sampler parity or engine render parity. Embedded textures with unsupported semantics (e.g. occlusion, transform, nonunit normal scale) block instead of silently losing content. Inputs may still need mesh splitting, applied transforms, real dimensions, and index/accessor validation. The adapter does not generate any geometry, install or modify the catalog. No model checkpoints enter the shipped mobile game.

## E2–E4 acceptance gates

1. Original approved 2D concept, isolate hero without opponent/background; preserve silhouette, recognizable face, outfit, palette, grip. Make actual raw GLB using a pinned model on permitted infrastructure. Compare front/profile/back real renders. Reject fused hands/weapons, inseparable clothes, bad anatomy.
2. Blender segmentation (body, equipment, weapon), topology/UV budget and material review. Rig with reference bones or UniRig proposal; retarget to exact Astra joint ordering and inverse bind matrices. Do not force arbitrary rig onto engine; validate skin weights, hands, body coverage.
3. Produce an additive Astra package using existing tools/import_asset.py. Dry run on isolated copy, check-motion, game build, pose and clothing contacts, weapon grip. Same GLB ID in wardrobe and battle, compare real screenshots. Approve only after human visual review.

No automatic promotion of the existing procedural Scavenger R5 or any externally generated asset. Production acceptance is separate from tests. The main game branch remains untouched.
