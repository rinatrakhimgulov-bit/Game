# M5 — separated hand anatomy and bounded grip experiments

Retain original M3 articulated_v1; add opt-in articulated_v2. Limit primary digit envelope relative to spacing, reduce lateral spread, use parallel flexion planes, move thumb anchor outwards. M4's original 42-pose cylindrical probe is intentionally unchanged for paired diagnostics; it is near the knuckles and not a realistic grasp target. Separate M5 fixed test gauge center [0,-.168,.108]*palm m, radius 16 mm, half-length 110 mm. No changing gauge between candidate algorithms.

Compare deterministic scalar curl search and SciPy bounded Powell independent joint optimization. Evaluate skinned triangle samples and VTK finger/finger surface intersections. Reject candidate unless each digit has near-contact samples, there are zero sampled penetrations deeper than 1 mm and no finger/finger triangle intersections. This is a limited geometric gate, not force closure, continuous collision detection, palm or claw clearance or a real weapon grip. Never install fitted rotations into animations automatically.

M3 full build on CI passed lab and battle capture using original bestiary identity in disposable checkout. Report manual_review due to Down ground clearance -139.17 mm. No production approval. M5 experimental job remains separate; keep the original R5 and M3 packages available. 
