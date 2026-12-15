# Astra Studio A3 — standalone appendage generator
A tool-first module, based on verified A2 (workflow 49494126302). No changes to the game, existing character assets, or Claude's branches.

## Contracts
- appendages.js: astra.studio.appendage v1, hand or foot, left or right, local metric coordinates, eight shape parameters, metric scale, three resolution settings.
- Five digit chains; thumb/hallux has two phalange segments, remaining digits three. The geometric joints are landmarks, not a skeleton. Curl controls authored shape, not deformation or animation.
- Reusable tapered capsule and ellipsoid volumes, implicit fusion with A2, shared indexed mesh and topology audit.
- Local attachment origin and digit landmarks export independently of mesh. Hand +Y distal and +Z palm; foot +Z distal and +Y dorsal. Side mirrors X.
- Standalone digits.html tool linked from A2. Both UI and mesh export preserve recipe. Static GLB, OBJ, JSON.
- Build both bundles using esbuild. No external model source or network service needed at runtime.

## Acceptance and limits
Tests cover default and curved profiles for both types, mirrored landmarks, bounded parameter limits (landmarks), topology for selected mesh cases, browser exports and recipe reload. No claim of production anatomy, finger separation at every parameter combination, UV quality, deformability, game compatibility or real phone performance. A3 uses standalone high-resolution local models; automatic welding to A2 full-body geometry and retopology remain separate tools. No modification of a specific character.
