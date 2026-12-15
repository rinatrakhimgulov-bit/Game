# A6 — native anatomical solid union
Extends A5 in the existing U1 workshop and Character Studio. Reuses the already pinned open-source Manifold3D (Apache-2.0) dependency, proven previously in rigid jaw-module fusion. No Unreal source copied; no new engine or game content.
1. Select A5 in existing anatomy studio and save its recipe.
2. Run `python factory/workshop.py anatomy-fuse recipe.json --out anatomy-a6.json`. Node regenerates the same A5 geometry from the recipe, Python unions the six skin solids and preserves both eyes.
3. Import the A6 JSON in the same editor; standard OBJ/GLB export uses the accepted static geometry. Changes to anatomy require a fresh A6 result.
Union is accepted only if connected, closed, consistently oriented, has removed internal overlapping volume and preserved exterior bounds. The native output is written to a new path only. A5 source remains intact.
This is an exact static Boolean, not smooth retopology, stable deformation topology, final UV unwrap, skinning, or visual acceptance. Seam smoothing/retopology and a common rig remain separate tasks. Native execution is not advertised as a browser calculation.
