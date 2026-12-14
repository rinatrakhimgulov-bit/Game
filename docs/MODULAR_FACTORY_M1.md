# Astra Creature Factory M1 — modular solid assembly

Decision 2026-12-14: keep the original modular procedural workshop as long-term technology for ISKAZHENIE and future games. Use external libraries where they replace low-level modeling algorithms; do not make a one-shot image-to-3D generator the only production path. E1 external import remains available.

## Implemented
- Manifold3D 3.5.3 (Apache-2.0; upstream https://github.com/elalish/manifold, package https://pypi.org/project/manifold3d/3.5.3/) as an offline Boolean backend.
- Opt-in rigid jaw module union. Inputs are original authored closed sweeps, not AI-generated images. Same material and single joint binding required; reject disconnected, degenerate, non-manifold and unsupported mixed-joint components. Preserve original bounds and verify real removed internal volume. No modification until all checks pass.
- Original Scavenger job and R5 baseline retained. Experimental job scavenger_fusion enables profile rigid_jaw_v1. Tests export real before/after jaw GLBs on the original character rig and on a second rig with altered proportions. Teeth and other separate groups must remain unchanged.
- Geometry QA is not artistic QA. Boolean union eliminates internal surfaces but may retain sharp exterior seams; future local fillet/smoothing and pose/visual validation are separate tasks. This does not yet solve body sculpt fidelity, down ground clearance, skin fusion between joints, or clothing.

## Next
Use modular sculpt and geometric tools on more anatomical regions only when visual/pose tests pass. Reference each part to approved concept; preserve adjustable components and source meshes. Blender/MPFB for human topology and deformation, UniRig for optional skeleton suggestions, TRELLIS/TripoSR for optional external geometry inputs. No GPU tools in shipped mobile runtime.

Do not claim a character is finished before real engine render and manual acceptance. Save verified current checkpoints on Drive, keep code history on GitHub.
