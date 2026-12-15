# Astra Studio — production tools first (A1)
Owner direction, 2026-12-15: stop game-content refinement. Build reusable authoring instruments for characters and environments. No new character art, no changes to game or Claude branches. Work on isolated branch from tested Environment Ingest I2; Environment Ingest I3 remains separate and passed CI 49491541048.

## A1 contract
- recipe.js: schema astra.studio.character v1, 16 bounded anatomy parameters, PBR color/roughness/metalness.
- anatomy.js: deterministic profile sweep API, 15 independently closed procedural meshes, 16 joint landmarks in metres. No existing character assets are loaded.
- studio.js: local reference import, orbit camera, front/side/back, wireframe, landmark display, parameter editing, presets, recipe round trip, OBJ and static GLB export.
- A1 has no continuous fused skin, detailed digits/face, production UV seam layout, skeleton, weights, clothing, collision or auto-fitting. Closed individual segments do not guarantee a connected body or absence of segment intersections. Reference is a visual input only; no AI reconstruction.
- Build: from astra, npm ci, mkdir -p dist-studio, cp studio/index.html dist-studio/index.html, npx --no-install esbuild studio/studio.js --bundle --format=esm --outfile=dist-studio/studio.js. Serve dist-studio over HTTP.
- Tests: parameter limits and seeded combinations, finite coordinates, oriented closed individual meshes, nondegenerate faces, deterministic recipe, exports, browser interaction and GLB container validity. These are engineering checks, not artistic acceptance.

## Planned tools (not implemented)
A2 topology and continuous anatomy surface, anatomical joint and digit generators; B modular clothing and surface-fitting with seam/clearance tools; C material/texture authorship and UV layout; D face and head geometry; E skeleton/skin weights and motion validation; F asset assembly, slot contracts and export validation. Environment Studio remains an independent tool chain. Shared contracts and compatibility gates before integration. No production content changes until these tools meet acceptance.
