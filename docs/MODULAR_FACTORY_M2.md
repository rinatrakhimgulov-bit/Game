# M2 — multi-backend geometry finishing

Keep the user-selected modular anatomical workflow. Use external technology for its strengths, not exclusively. M1 Manifold3D performs closed solid unions. M2 compares SciPy sparse Taubin smoothing and VTK windowed-sinc smoothing near the boolean join. Preserve exterior extrema, topology, single-joint binding and adjacent teeth. Try three local strengths; limit vertex displacement to 0.7 mm, volume drift to 1%, face rotation to 60 degrees. Require at least 3% reduction in edge-length-weighted mean dihedral angle on the original seam neighborhood. Preserve exact M1 if neither candidate qualifies. This metric is a geometric proxy, not a visual acceptance test or a proof of absence of self-intersections.

Opt-in job scavenger_fusion uses rigid_jaw_finish_v2. Base R5 recipe remains unchanged. Export actual before/after GLBs and comparison data on two rigs. No changes to the game runtime.

Next: full-character isolated build and visual/pose verification, then apply appropriate reusable geometry backends to other anatomical components rather than optimizing one jaw indefinitely. Existing external asset bridge remains available.
