# Character Studio S4.1 — native equipment authoring and fitting

Base S3. This adds an offline tool to the existing workshop; it does not change installed costumes, models, skeletons or game runtime.

## One command

```sh
python factory/studio_equipment.py recipe.json --out factory/out-equipment/new-panel
```

Install the existing factory Python requirements and run npm ci --prefix astra. Uses existing VTK Surface/contacts, continuous surface clipping and shell generation, original four-influence skinning, and the actual Three.js loader/mixer for native animation sampling.

Example:
```json
{"family":"human","source":"male","operation":"shell","name":"ChestPanel",
 "region":{"anchor":"spine_03","center":[0,0.09,0.13],"radius":[0.055,0.065,0.045]},
 "thicknessMm":2.5,"clearanceMm":22,"maxExtraMm":24,
 "against":["Shirt"],"clips":["Stand","High","Down"],"samples":5}
```

Coordinates in metres; center relative to optional bone anchor in bind-space axes. Region is an ellipsoid on the actual source surface; optional cuts are ellipsoidal holes offset from region center. Specify actual source landmarks using the S1 inspection tool. The shell uses the existing surface clipping and rim-wall implementation with inherited weights, not a second anatomy template. Each candidate is required to have one closed, manifold component. The clearance search stays inside the given envelope. It checks full skin, requested layers and face collapse at sampled native animation phases. Signed closest-surface distance is an oriented proxy, not a physical signed distance field. Intersecting triangle pairs are checked separately.

For nonhuman characters use family=creature, source=path to native creature GLB, motion=path to its native motion GLB; body defaults to Organic. Human sources remain the two installed reference bases, body defaults to Body.

## Fit existing native equipment

Set operation=fit, part=existing mesh, name=output mesh and maxMoveMm (1–30). Keep the source body and requested neighboring parts in the source GLB. The solver creates bounded corrections by mapping posed contact normals back through the weighted joint transforms and smoothing on welded adjacency. It selects worst training phases to calculate the displacement. All sampled phases, including odd-index validation phases excluded from displacement computation but used in candidate selection, must show no increase in body/layer crossings, negative-gap vertices or new collapsed faces. Bind-shape guards preserve the design and reject distorted geometry. A relative improvement can still contain contacts; it is not game readiness. No candidate is exported if the gate fails.

Operation=inspect reports baseline contacts without attempting correction. Reports contain pose and triangle/vertex indices so a later tool can locate the actual defects. Output recipe, sampling configuration, report and when accepted equipment.glb. Output must be a new directory. Exported position, UV, skin and bind are checked; exact contacts are rerun on serialized geometry.

## Scope

S4.1 is an authoring tool for surface-derived garments and armor panels, and bounded fitting of existing mesh layers. It does not import arbitrary foreign rigs, solve physical cloth, finger grips, continuous-time collision, full self-collision, containment of nested closed layers, body morphs from S3, or artistic approval. The test samples are finite, not proof of every possible motion. Existing human garments may be rejected by the solver and remain untouched. New panels are technical fixtures, not completed costumes. S4.2 will address hand/socket/weapon fitting separately.
