# H1 — human characters only

Owner decision: finish the existing human characters using Blender as an offline tool; do not alter the monster branch, monster skeleton, or design direction without approval.

Baseline M9 commit 3610dfacd093661bab08a4030b2045ad663bbd44. Both installed MPFB55 human meshes have 13,380 welded vertices, 26,756 triangles and 26 clips (132 authored keys each). Existing Astra runtime regression passed: zero UV seam gap, 7,680 wardrobe combinations per sex (combinatorial checks, not collision-free proof).

Blender 4.0.2 background process with numpy uses the actual Three.js mixer matrices and BVH triangle overlaps. Default outfit coverage masks distinguish exposed skin from hidden body intersections. Correct shirt only; preserve bind rig, UV, topology, other garments, motion and game. Candidate must reduce summed exposed shirt triangles without any per-sample increase in exposed or layer intersections, with bind triangle area ratio >0.5, normal dot >0.5, bounded displacement <=12mm. These gates are limited to the tested default outfit and key poses, not artistic approval or full equipment QA.

First run after installing system numpy succeeded as a diagnostic, but all four candidates failed geometry and/or regression gates. Baseline exposed contact poses: male 22/132, female 56/132. Summed exposed shirt triangle counts: 550 and 892. H1.1 explores smoother displacement fields, retains original thresholds. Do not select failed models, do not edit production assets. Body deformation audit is a separate independent evaluation of actual source animation key times. No need to retarget MPFB anatomy to creature_v2.

Archive ASTRA_Human_Blender_H1.zip SHA256 b89713c090840dca30545db8eec8936f178b316cec82aff3677bb8d5a66b21dd; ASTRA_Human_Anatomy_Audit_H1.zip SHA256 2a1df8c06cc306b4ce4ef0076a96cbeb934c4460a81b64c8dd6e940ae2a683e2. Both saved and verified on Google Drive in working materials. No replacement of M9 current snapshot.
