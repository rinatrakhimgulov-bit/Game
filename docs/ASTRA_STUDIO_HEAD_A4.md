# Astra Studio A4 — procedural head authoring
Based on A3 mesh regularization candidate 146b765. Adds independent reusable tools; no changes to game or Claude branches.

- volume-csg.js: smooth constructive union and subtraction of bounded implicit volumes.
- head.js: fifteen bounded craniofacial parameters, metric scale, three mesh resolutions, parametric cranium, jaw, chin, cheeks, brows, nose, lips, ears and carved eye sockets. Two separate eye meshes. Face landmarks and neck attachment.
- head.html: standalone editor, parameter sliders, orbit and wireframe, topology audit, recipe/OBJ/GLB/landmarks export.
- Tests: signed-field union/subtraction; parameter-bound landmarks; three head profiles with independently closed oriented components; browser edits and exports; preserve A1/A2/A3 regressions.
- Limits: approximate geometric primitives, not anatomical or artistic validation; no eyelid geometry, detailed iris, teeth, production UV, texture authoring, face rig or automatic attachment to body. No automatic reconstruction from image. A3 and A4 must pass their respective CI checks before acceptance.
