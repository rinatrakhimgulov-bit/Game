# Character Studio S5.1 — layered material library

The first material stage. Uses existing NumPy, SciPy, Pillow and native Three.js rendering. No additional licensed engine dependency. S4.2 grip research is frozen by owner instruction; not installed.

## Authoring

```sh
python factory/studio_material.py recipe.json --out factory/out-material/new
```

Recipe: id (lowercase unique alias), size (128/256/512/1024/2048), seed, tileMm (nominal tile size used for deriving normals from height). Base profile: skin, fabric, steel, chitin, rust, dirt, scar, oil. Each accepts sRGB hex color, roughness, metalness, reliefMm; fabric accepts threads. Up to eight overlay layers, each with a shared noise, stripe or uniform opacity mask and optional heightOffsetMm. Color blending is performed in linear reflectance space; roughness and metallic data are linear scalar quantities. This is a practical artist-oriented layer system, not a measured physical mixture. No external images used.

Output lossless WebP base-color, tangent-space normal, roughness and metalness textures, recipe, report and native catalog surface patch. Optional target={source: path to native GLB, part: node name, neutralizeVertexColor: true/false} makes a staged model with an isolated new material alias and neutral multipliers. Geometry, skin, UVs and binary payload are unchanged. Existing color attributes can be explicitly detached to avoid multiplying absolute albedo. No catalog changes or installation are performed.

Map convention: Astra uses flipY=false; base color sRGB, normal/roughness/metalness non-color. Roughness replicated in green and metalness in blue (also replicated RGB); normal from derivatives with periodic boundaries in exported UV axes. See Khronos glTF 2.0 specification and Three.js MeshStandardMaterial docs:
- https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
- https://threejs.org/docs/pages/MeshStandardMaterial.html

## Validation

```sh
python factory/tests/studio_material.py s5-output
python factory/tests/studio_material_browser.py s5-output
```

Fixtures: human Body, Shirt, actual cleaver Blade, independent gravehound Organic. Maps are deterministic at the pixel level and lossless file decoding is checked. Tests verify analytic normal direction, sRGB roundtrip, opacity endpoints, metal/nonmetal mix, neutral model factors and original mesh data. Browser preview uses real GLTFLoader/TextureLoader and MeshStandardMaterial on four technical spheres. Screenshot is not an approved character rendering.

## Remaining scope

Unique anatomical material layers and S2 normal composition, external PBR material ingest with provenance, calibrated UV density and non-repeating spatial detail, material-specific artistic approval. No claim of realistic finished characters. Current game content is unchanged. Future material stages must retain the owner's no mandatory royalties / replaceable dependency policy.
