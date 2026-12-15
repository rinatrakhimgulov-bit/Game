# Material Engine M1 — calibration lab
Separate branch based on verified Environment A12.3 (4aacbf8b98221c31c096e6623789e2b31a99f5b5). Existing game and Claude character branch untouched.

M1 exposes an opt-in calibration of named catalog materials on current GLTF actors. Skin, fabric, leather, steel and bone use separate dry/wet roughness targets and bounded color scaling for moisture and dirt. Existing metalness, emissive properties, texture maps, skinning, geometry and shader hooks remain unchanged. Unknown materials (including eyes and hair) are not modified. Repeated settings do not accumulate. Original properties restored before actor replacement; no additional pass or texture allocation.

The visual lab material.html provides fixed-time pose comparison, optional animation, two lighting configurations, original/dry/wet/dirty presets, independent sliders, material list, JSON export and synchronized completion benchmark. M1 is not yet a spatial dirt mask, water film, new normal map, subsurface skin or a replacement for character art.

Acceptance: numerical unit tests; real pixel difference, exact reset, unchanged alpha, main pass draw calls, triangle and texture counts; phone layout; original versus wet benchmark at equal settings. CI software renderer times are not target device FPS. Previous environment tests still run. iPhone screenshots from owner: control scene 844x474, scale 100%, 17 ms submission interval (~58.8/s), 12-sample completion median 4/6 ms, P95 6/7 ms. Not sustained FPS, not M1 measurements. Environment artistic acceptance with actual reference remains pending. Do not claim final material quality without inspecting actual renders.

Next after M1: spatial maps/detail for skin and fabric; realistic nonuniform dirt and wetness; validate equipment/actor consistency and real device load.
