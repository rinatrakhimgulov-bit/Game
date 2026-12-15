# Astra Image-to-Character I1 — experimental

Owner direction: load a generated reference image into Astra and automatically assemble and reshape a real 3D character from its existing modules, like a puzzle and sculpting clay. Preserve the reusable 3D foundation. This branch is separate from S6.1 and does not change the game.

## Implemented
- Reference upload (PNG/JPEG/WebP, 16 MiB, max decoded 16 megapixels), local preview; no server or API key.
- Extract alpha mask or remove connected nearly uniform border background. Reject cropped or invalid masks. Choose front, three-quarter or side.
- Compare real WebGL silhouettes of seven configurations: male and female base/field/patrol and Scavenger.
- Pick the highest intersection-over-union (IoU), then try positive/negative changes on four existing morph axes, accepting only improvements. Deformation fold guard retained.
- Editable Character Studio project, recipe JSON and normal GLB export. Input image is not embedded in recipe; save it separately.
- The fit replaces the current configuration; save edited project/GLB first. Reference remains in the current editor session.

## Scope
No semantic vision, automatic pose detection, new mesh generation, exact clothing/face recognition, PBR transfer, or reconstruction from multiple views. IoU measures a normalized 2D silhouette, not identity or artistic similarity. The target must be an uncropped single full-body figure on a simple background with matching orientation and approximate pose. The browser test is a controlled self-reference, not proof of generalization to generated artwork. Background segmentation is heuristic and may fail even on simple backgrounds. External services are not used in I1.

## Test and next
Build as in S5.3. Run node astra/tools/check-reference.mjs and python3 astra/tools/check_reference.py review/i1 after npm run concept --prefix astra and installation of Playwright/Chromium. Verify actual input PNG, selected configuration, recipe and screenshot in Actions. Test new generated references separately before calling this useful for production.

Next: semantic descriptions with validated module IDs, material color estimation, multi-view matching and more robust constrained fitting; only then evaluate external vision/3D APIs. No stable game deployment.
