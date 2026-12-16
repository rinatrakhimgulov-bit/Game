# NEO U1 · Detail Bake V1

Entry: NEO U1 → **Запекание рельефа**. The output GLB can be used as a static module in existing Character Assembly. This change does not edit any hero, monster, outfit, arena, or game build.

1. Prepare aligned, independently authored high and low GLBs (same coordinate frame and metres, positive uniform transforms). Each must contain a single static mesh and one material. The low mesh needs non-overlapping UV islands inside the 0–1 tile. External textures and required compression extensions are rejected. Keep the final low triangulation and normals unchanged after baking.
2. In NEO, select both files, texture resolution and the projection distances in metres. Bake, then compare before/after at fixed light and camera. Download the tangent-space normal PNG or the GLB with the original low mesh and anchor nodes plus the map. This does not change the outline or bake colour/roughness. Low-polygon and high-polygon meshes are authored separately; this is not automatic retopology.
3. Reuse an existing NEO_ATTACH Empty on the low GLB for installation on the Character Assembly rig. GLB export is disabled below 95% ray hits; coincidence of surfaces, good rays, or high hit rates do not prove artistic quality. UV overlap check samples pixel interiors at the chosen resolution, not subpixel UV intersections.

## Techniques applied

- Epic's [Unreal 4.27 normal bake guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/normal-map-creation-guide?application_version=4.27) explains why the final low-poly triangulation and normals must match the bake. NEO exports exactly the low triangles and tangent basis used in this operation.
- [Blender selected-to-active bake](https://docs.blender.org/manual/en/latest/render/cycles/baking.html) and the [Baking source](https://github.com/blender/blender/blob/main/source/blender/editors/object/object_bake_api.cc) inform the ray-cage workflow. NEO rasterizes the destination UVs and projects along the surface from a bounded distance, counting misses. This is its own implementation.
- Nina Cammarata's [Mortal Kombat X Mobile work](https://www.ninacammarata.com/art/mk-x-characters) describes separate modeling, detail baking from high resolution and weighting. No models, textures or game code were copied. This lab checks only the high-to-low stage; it is not a claim about all of MK Mobile or graphical parity.
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh/tree/v0.9.2), already pinned in U1, accelerates projection. Existing Three.js geometry/tangents and GLB tools are reused. The module preserves the destination basis for export; it does not claim MikkTSpace conformance.

## Checks and reproducible proof

Run from `astra/`: `node tools/check-detail-projection.mjs`, then `node tools/make-detail-bake-proof.mjs detail-proof`. The latter exports two aligned, different GLBs and the exact RGBA pixels and coverage report. To write the 512² PNG, open `normal.rgba` as raw RGBA rows without a vertical flip, then run `blender --disable-autoexec -b --python-exit-code 1 --python tools/render-detail-bake-proof.py -- detail-proof`. The optional Blender proof reopens the input GLBs, applies the NEO texture to the unchanged low model, and renders identical light/camera. The screenshots are Blender previews of the actual assets, not an iPhone or NEO WebGL test.

V1 handles static pieces only (no skinning, moving cloth, or animation bake). Browser/mobile performance and WebGL must be checked before release.

### Transfer to Character Assembly

After a successful bake, **Отправить в сборку** opens Character Assembly with the baked rigid module already selected. Choose the rig and the socket, then assemble. This is a one-time transfer within the current engine build and browser (15-minute validity); it sends nothing to a server. Manual **Игровой GLB** export remains available when browser storage is disabled or when a portable file is needed. The feature does not modify existing models.

The `NEO baked asset browser round trip` workflow builds the real engine and tests both paths, including the actual downloaded GLBs, unchanged target geometry, the attached module and pixel-exact normal map through Character Assembly. Chromium automation is not a physical iPhone test.
