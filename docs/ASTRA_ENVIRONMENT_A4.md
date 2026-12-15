# Environment A4 — depth-aware backdrop

Experimental continuation of A3. This branch is independent of Claude's character work. It changes the lab and a small opt-in camera offset in the arena renderer, not character production, game rules or main.

- Dedicated WebGL backdrop with depth-dependent UV reprojection, conservative camera travel and edge margin.
- Built-in **approximate perspective-floor gradient**, not AI-estimated scene depth.
- Optional local grayscale depth map (white near / black far), matched to backdrop aspect ratio, depth preview, reset, horizontal/vertical lab previews.
- Camera movement synchronized with the 3D actors through opt-in request parameters; default game renderer unchanged.
- CSS background remains fallback. Mobile backdrop cap 300k pixels; high cap 850k pixels. Additional WebGL context costs memory and performance; physical devices not yet tested.
- This is 2.5D reprojection, not reconstructed geometry. No disocclusion filling, true 3D building surfaces or automatic depth estimation. Distortion may occur at discontinuities, so use small camera motion. Actor reflections and fog remain A2/A3 techniques; backdrop depth is not a scene-wide occlusion map.
- JSON saves settings only. Keep the original images separately.

Acceptance: A1/A2/A3 regression, A4 different camera offsets, deterministic reset, depth-map import, custom-depth removal, Mobile pixel budget and responsive UI. Test fixture is a synthetic split depth map, not an artistic map for the clinic. Preserve full source and visual proof. Do not equate pixel changes with quality approval.
