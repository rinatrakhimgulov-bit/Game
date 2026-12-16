# NEO H4: facial animation preview

Entry: U1 → Head & Face Studio → Профили и анимация. No new standalone engine route is required.

- “Человек” and “Монстр” are editable H4 proportion recipes, not prebaked character files. They use the existing H2 skull, H4 skin and existing anatomy controls. Selecting a preset replaces the editor's current recipe just like a reset; export the old JSON first if needed.
- The four expression previews use H4 brow and mouth-corner deformations as Three.js relative morphs with position and normal deltas. Only the preview works here; the existing H4 GLB exports and recipe storage are not changed. No lip-sync, eyelid animation or exported expression clips are claimed.
- “Проиграть челюсть · череп” animates the lower jaw and lower teeth around the existing H2 pivot. Skin and muscles do not follow the animated jaw in this version. All previews restore the previous layer and leave saved recipe state untouched.
- The expression renderer reuses the already pinned Three.js 0.175.0 dependency (MIT). No new engine code or dependency was imported into U1. References: https://threejs.org/docs/pages/Mesh.html and https://docs.blender.org/manual/en/latest/animation/shape_keys/introduction.html.
- The H4 deformation rejects face folds. Each candidate expression is checked at the target and three intermediate poses; intensity backs off when those checks fail. This is a sampled topology/deformation check, not a visual or complete self-intersection guarantee.

## Verification

From `astra/` run `node tools/check-head-expression.mjs` and `node tools/check-head-fit.mjs`. The new test covers both skulls and four expressions on both 84 and 112 resolution. Existing H4 geometry checks were run unchanged. WebGL and physical iPhone were not verified in the Dot environment. In a deployed U1 candidate, verify both profiles, all four clips, jaw stop and restoration, and that saving/loading a recipe does not store a preview pose.

## Jaw-linked skin extension

The same studio now has a parameterized cavity cut into an H4 surface and a masked jaw deformation driven by the H2 pivot. The original upper face and base of the neck remain fixed. On both profiles, the editor can set the jaw weight, play the same reusable clip, inspect the separate H2 bone preview, and export a GLB with the jaw morph animation. The released H4 generator and its export buttons are untouched. The jaw GLB includes the skin and eyes, not teeth, blink, full facial skinning or a game-ready low-poly mesh.

From `astra/`, run `node tools/check-head-jaw.mjs` for the six pose geometry check and `node tools/check-head-jaw-glb.mjs` for the actual Three.js exporter → loader round trip. The latter also evaluates the reopened animation with AnimationMixer. On review profiles, neutral vs. open lip-sample separation is about 14 mm vs. 44 mm, not a medical or realism claim. Meshes have no boundary or invalid orientation at the sampled weights; this does not prove absence of all self-intersections.

Optional real-model renders: `node tools/check-head-jaw.mjs /tmp/neo-jaw-proof.json` then `blender -b --python tools/render-head-jaw-proof.py -- /tmp/neo-jaw-proof.json /tmp/neo-jaw-frames`. The neutral/24° illustrations are Blender renders created from NEO's generated vertices under the same setup, not browser screenshots or generated concept art.
