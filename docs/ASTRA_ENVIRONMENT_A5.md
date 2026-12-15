# Environment A5 — dynamic atmospheric effects

Separate experimental continuation of A4. No changes to character models, combat rules, main branch or Claude's work.

- Deterministically seeded GPU point particles in world coordinates with depth testing: rain, translucent smoke sprites, drifting ash, glowing embers and ground splash rings.
- Rain modifies the existing A3 reflection sampling and blur. This is a shader approximation, not fluid simulation. Splash sprites are approximate screen-aligned rings, not physically simulated impact collisions.
- Wind direction, intensity per stream, motion toggle and clear/rain/ruins/fire presets. Settings exported via existing JSON.
- Mobile uses 38% of the High particle budget, adjusted further by intensity. High maxima: 1000 rain, 100 smoke, 280 ash, 140 embers, 240 splash particles. Streams with zero intensity are not drawn. These counts do not establish device FPS.
- Defaults are clear weather, preserving A1–A4. No automatic weather system, volumetric smoke or physically based lighting of particles. Effects are designed for the existing orthographic arena. Weather is not yet a production game feature.

Acceptance: A1–A4 regression, real WebGL pixel differences for each stream, splash count, complete reset, Mobile budget, preset selection, actual captures and backup. Independent inspection of artistic quality and physical phone testing still required.
