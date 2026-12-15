# Environment A6 — image-guided light matching

Separate continuation of Environment A5. Character production, Claude's branch, game rules and main are unchanged.

## Implementation
- Locally downsample the current background image to at most 192 pixels on its longest side, then measure linear RGB luminance percentiles, global and ground colors, bright-region centroid and opposite-side chromatic highlights.
- Suggest a bounded key, fill, ground and rim palette, key direction and elevation, brightness and exposure. Report heuristic directional/contrast strength, **not a probability that the light estimate is correct**.
- Optional blend of suggestions into the existing real Three.js directional, hemisphere and accent lights. Geometry, skin, textures and animation are not modified. The source rig is restored when disabled or blend is zero. Default remains A1 lighting to preserve compatibility.
- Environment lab has enable/disable, manual blend amount and a palette preview; recalculates on a changed background. Settings JSON includes the numerical light profile. No uploads to third-party services. Original background image must be retained separately.
- A6 analyzes the whole image, not its current crop. Bright surfaces may be mistaken for emitters; actual source depth, occlusion, exposure and HDR radiance cannot be recovered from one LDR image. This is a conservative lighting heuristic, not learned inverse rendering, ray tracing or a measured light field. Artistic correction remains necessary.

## Validation
Run the A1–A5 regression and A6 browser test with the real arena. Compare clinic baseline/auto/reset pixels, two controlled warm-left/cold-right fixtures, applied light positions and colors, zero-blend restoration, and settings export. Synthetic fixtures verify direction and color response, not fidelity on arbitrary concept art. Preserve screenshots and full backup. Physical phone performance and artistic acceptance remain outstanding.
