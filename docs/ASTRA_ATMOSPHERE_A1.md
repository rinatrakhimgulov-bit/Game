# Astra Atmosphere A1 — experiment
User direction, 2026-12-14: finish the reusable 3D foundation; prioritize real visual quality, not static mockups or technical reports alone. Reference: ruined clinic with cool cyan local light, red anomaly, wet floor and mist. Preserve character studio, geometry, animation and equipment systems.

A1 adds opt-in arena light presets, exposure/tone mapping, local cyan point light, red rim, optional 1024 directional shadow map and transparent shadow catcher. Existing background remains unchanged. This is rasterization, not RTX. No dynamic reflections, volumetric rays, depth map, automatic image analysis or visual approval yet.

Build the branch using the existing astra/README.md instructions. On the built battle page compare:
- battle.html (original)
- battle.html?atmosphere=clinic&quality=mobile (A1 lights, existing contact shadows)
- battle.html?atmosphere=clinic&quality=high (A1 lights and dynamic shadow map)

The option applies only to full 3D battle requests, not hybrid, profile or inspection. No production deployment. Runtime validation pending: verify shader compilation, character skinning/shadow motion, background and ground alignment, transitions, no regressions with the option off, mobile frame times and memory. Capture real WebGL A/B frames with the same actors and pose. Do not mark visual gate passed without actual screenshots.

Next: scene-depth-aware fog, localized glow and rays, wet ground/reflection proxy aligned to the backdrop, reusable authored background light/depth metadata; adaptive quality and separate study of native Metal/Vulkan/DXR ray tracing. Avoid promising hardware ray tracing in current Three.js WebGL renderer.

## Approved direction and development checkpoint — 2026-12-15

The project owner approved retaining Astra as a reusable 3D graphics foundation for Iskazhenie and future games, with visual quality as a primary acceptance criterion. Do not replace the 3D foundation with static character images or abandon character production in favor of a cosmetic mockup. Lighting, shadows, materials, atmospheric effects and scene composition are engineering workstreams, not reasons to halt development. The supplied clinic image is an artistic reference, not a demonstrated engine render.

Retain existing Character Studio stage labels. Atmosphere A1 is a parallel experimental workstream, not a replacement for S5.2 or a renaming of S5.3. Target architecture: Character Studio, Material Studio, Light Engine, Atmosphere Engine, Environment Studio, Motion Engine and shared Render Core. The architecture is a target, not a claim that all modules exist. Mobile and High raster quality tiers are planned; hardware ray tracing is separate feasibility research (native Metal/Vulkan/DXR), not an existing WebGL feature or a guaranteed deliverable.

### Resume point (ordered)
1. Finish S5.2: preserve and validate the UV-repaired M9 Scavenger, re-bake materials, obtain real WebGL front/back and animated-pose frames; check geometry/weights, seams, normal-map behavior and actual visible quality. Human front/back technical CI previously passed; repaired creature preview and animation-dependent normal-map evaluation remain unverified. Keep the existing S5.2 full archive and UV-repair branch.
2. Validate A1 on the same real actors/pose and arena: original vs mobile vs high; compile/build/test, check shadow alignment, light response, transition/reset, rendering errors and measured performance. A1 source exists and is integrated but runtime and visual tests are pending. Keep the stable game unchanged until the experimental checks pass.
3. Proceed to S5.3 external PBR material ingestion after the S5.2 gate. Develop depth-aware fog, localized glow/rays, wet-ground reflections and scene light/depth authoring as subsequent atmosphere tasks, using actual before/after renders.
4. Save each checkpoint on GitHub (commit and recoverable backup), document actual test outcomes and supply intermediate files/actual engine screenshots for owner inspection. Distinguish generated concept art from actual output and proposed functions from verified functions. No untested claims of visual quality or mobile performance. GitHub Actions artifacts expire; retain durable source refs and separate backup copies as appropriate.

Current checkpoint: S5.2 validation pending, A1 implementation pending validation, S5.3 not started. No runtime tests executed by this documentation update.

## Follow-up on the separate character branch

The owner prioritized 3D character creation and deferred backgrounds. The original checkpoint above is historical. See [runtime checks on the repaired models and A1](astra/a2/README.md) and [Character Studio S5.3](CHARACTER_STUDIO_S5_3.md) for the implemented tools, DEV link and remaining limits. Device performance and artistic acceptance remain open.
