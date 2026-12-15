# Motion Engine — baseline audit (preparation only)
This independent diagnostic branch preserves all existing runtime code, characters and cinematic settings. It is not the start of production Motion Engine and does not change Claude's work. Production development remains gated on Cinematic Engine validation and user acceptance.
## Existing implementation
- `astra/src/actors.js`: paused AnimationMixer actions sampled from authored GLTF clips; blends Guard/Stand with attacks, recoil, block, evade, use, down and win. Contact is tied to the event's normalized phase; approach uses a separate root translation curve.
- Weapon socket is attached to the authored right-hand bone; it must remain bound when models are exchanged. Existing clip names and creature mapping are read from the catalog.
- `astra/tools/check-motion.mjs`: verifies strike heights and foot height at impact, finite wrist positions during strikes. Does not measure full-clip horizontal foot displacement or endpoint continuity.
## New diagnostic
Samples 121 poses per clip across the actual catalog after restore. Records skeleton size, clip duration, track binding, world-space support trajectories relative to bone rest positions, hand height, largest sample-to-sample step and largest local bone angle difference between clip endpoints. These are bone-joint measurements, not shoe-sole collision, physics or evidence of visual quality. Endpoint differences in non-looping reactions may be intentional. Raw clips are sampled independently of gameplay blending, root translation, equipment deformation and procedural corrections; those are separate future runtime checks. Only missing required bones, missing target bindings and nonfinite values are hard errors. Other measurements are baseline diagnostics, not invented acceptance thresholds.
## Proposed next steps after C5 acceptance
1. Establish rig/clip compatibility contract for current and future Claude models (bone mapping, support joints, right-hand weapon socket, units, rest pose).
2. Controlled idle/guard playback, loop seam and breathing assessment; compare planted-foot motion on actual render.
3. Event-timed attack and recovery blending, with contact locked to game mechanics; inspect hand/socket and equipment.
4. Movement and foot support: assess root translation, prevent unintended sliding rather than force every foot static.
5. Full-scene sustained device measurement and visual approval. No new combat mechanics or model replacements in this audit.
