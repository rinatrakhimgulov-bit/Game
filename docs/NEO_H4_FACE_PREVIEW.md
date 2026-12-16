# NEO H4: facial animation preview

Entry: U1 → Head & Face Studio → Профили и анимация. No new standalone engine route is required.

- “Человек” and “Монстр” are editable H4 proportion recipes, not prebaked character files. They use the existing H2 skull, H4 skin and existing anatomy controls. Selecting a preset replaces the editor's current recipe just like a reset; export the old JSON first if needed.
- The four expression previews use H4 brow and mouth-corner deformations as Three.js relative morphs with position and normal deltas. Only the preview works here; the existing H4 GLB exports and recipe storage are not changed. No lip-sync, eyelid animation or exported expression clips are claimed.
- “Проиграть челюсть · череп” animates the lower jaw and lower teeth around the existing H2 pivot. Skin and muscles do not follow the animated jaw in this version. All previews restore the previous layer and leave saved recipe state untouched.
- The expression renderer reuses the already pinned Three.js 0.175.0 dependency (MIT). No new engine code or dependency was imported into U1. References: https://threejs.org/docs/pages/Mesh.html and https://docs.blender.org/manual/en/latest/animation/shape_keys/introduction.html.
- The H4 deformation rejects face folds. Each candidate expression is checked at the target and three intermediate poses; intensity backs off when those checks fail. This is a sampled topology/deformation check, not a visual or complete self-intersection guarantee.

## Verification

From `astra/` run `node tools/check-head-expression.mjs` and `node tools/check-head-fit.mjs`. The new test covers both skulls and four expressions on both 84 and 112 resolution. Existing H4 geometry checks were run unchanged. WebGL and physical iPhone were not verified in the Dot environment. In a deployed U1 candidate, verify both profiles, all four clips, jaw stop and restoration, and that saving/loading a recipe does not store a preview pose.
