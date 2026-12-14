# Astra Atmosphere A1 — experiment
User direction, 2026-12-14: finish the reusable 3D foundation; prioritize real visual quality, not static mockups or technical reports alone. Reference: ruined clinic with cool cyan local light, red anomaly, wet floor and mist. Preserve character studio, geometry, animation and equipment systems.

A1 adds opt-in arena light presets, exposure/tone mapping, local cyan point light, red rim, optional 1024 directional shadow map and transparent shadow catcher. Existing background remains unchanged. This is rasterization, not RTX. No dynamic reflections, volumetric rays, depth map, automatic image analysis or visual approval yet.

Build the branch using the existing astra/README.md instructions. On the built battle page compare:
- battle.html (original)
- battle.html?atmosphere=clinic&quality=mobile (A1 lights, existing contact shadows)
- battle.html?atmosphere=clinic&quality=high (A1 lights and dynamic shadow map)

The option applies only to full 3D battle requests, not hybrid, profile or inspection. No production deployment. Runtime validation pending: verify shader compilation, character skinning/shadow motion, background and ground alignment, transitions, no regressions with the option off, mobile frame times and memory. Capture real WebGL A/B frames with the same actors and pose. Do not mark visual gate passed without actual screenshots.

Next: scene-depth-aware fog, localized glow and rays, wet ground/reflection proxy aligned to the backdrop, reusable authored background light/depth metadata; adaptive quality and separate study of native Metal/Vulkan/DXR ray tracing. Avoid promising hardware ray tracing in current Three.js WebGL renderer.
