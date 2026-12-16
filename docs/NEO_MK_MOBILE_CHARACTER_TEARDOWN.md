# NEO: production anatomy of an MK Mobile character

No Mortal Kombat asset is included, downloaded from the game, or used as a model in NEO. This report separates what the artists document from facts that need an editable model or a runtime capture.

## Primary example: Baraka, Mortal Kombat X Mobile 1.13

- **Mesh:** Kameron Wesley started the model; Nina Cammarata completed it. Cammarata also worked on Klassic Liu Kang for the same mobile patch. The [artist's case study and renders](https://www.ninacammarata.com/art/mk-x-characters) identify the versions and the authoring responsibilities.
- **Surface:** Cammarata states that she baked the textures from a high-resolution model. A high-resolution artifact and the runtime mesh serve distinct jobs; a textured render is not evidence that every crease exists as geometry.
- **Deformation:** The same artist describes weighting. This verifies that weighting was an explicit production stage, not the exact skeleton, facial control scheme, joint budget or number of weights per vertex.
- **Unmeasured:** Triangle and vertex count, material slots and texture sizes, UV layout, joint hierarchy/names, weight distribution, corrective shapes, expression strategy, animation channels, LODs, or mobile device budgets. No authorized, editable Baraka mesh was found in the cited public material; the author’s render is not the shipping GLB.

## Cross-checks: transfer the method, not the appearance

- [Undead Hunter Johnny Cage, Michael Cabezas](https://cmcabezas.artstation.com/projects/vqemE): made a new low-poly game mesh and re-baked textures from the console character. This verifies reuse of the visual work without requiring the same topology.
- [Day of the Dead Jade, Rob Hinrichsen](https://rhinrichsen.artstation.com/projects/W21LYQ): separately authored high-poly headwear and sash as part of the production. This supports splitting the authoring tasks, but does not show whether the shipping asset used separate runtime meshes.
- [Mobile implementation account](https://melon.zone/projects_prof/mortal-kombat-x-mobile/): motion import, editing timings for camera/effects/audio and adapting a four-armed rig for the existing paired animations. This does not identify Baraka's rig.

| Layer | What to reproduce on our own art | How to tell it works |
| --- | --- | --- |
| Silhouette | Strong forms of head, jaw, shoulders and appendages in geometry. | Compare clay and wireframe at the same camera; decide what must physically change the outline. |
| Surface | Author detailed form; build an intentional game mesh with UVs; bake detail for the exact target mesh. | Under one light and camera, toggle material vs clay; confirm detail without unnecessarily adding triangles. |
| Deformation | Skeletal weights and explicit face controls where needed; no assumption that a rigid-face edit transfers to a working rig. | Inspect skeleton and pose jaw/shoulder/elbow at useful extremes; check volume, seams and silhouette before adding animation polish. |
| Runtime | Measure static and animated assets independently; choose lower budgets by actual view and device, not a quoted MK count. | Compare export counts and visual reference, then run a device benchmark. |

## NEO U1: Разбор 3D-модели

Open a self-contained GLB (up to 25 MiB). Switch materials, clay and wireframe separately, show the bones, scrub a pose and download the passport. The GLB is never changed. The passport reads declared GLB data, not game internals: unique position accessor counts, stored triangle topology, default-scene instance triangle counts (not draw calls or visible triangles), presence of skin weight attribute sets (not weight quality), morph targets per primitive, images, core material maps, joint nodes and animation channels. Animation duration is the span of keyframe input accessors, or unknown if their bounds are absent. An embedded image's encoded bytes are not its GPU memory; advanced extensions are noted but not interpreted as core material maps. Separate from metadata, rendering can fail for unsupported compression or unavailable WebGL.

Browser QA uses [Khronos CesiumMan](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/6927e3f720516e33929f0361d564a2c075f4b3d2/Models/CesiumMan), a licensed test fixture, **not an MK budget proxy**. The fixture is downloaded in CI from a fixed revision and not bundled into NEO. [Cesium Man license and attribution](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/6927e3f720516e33929f0361d564a2c075f4b3d2/Models/CesiumMan/LICENSE.md).
