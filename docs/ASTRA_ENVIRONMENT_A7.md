# Environment A7 — rendering budget and ray-tracing research

Separate experimental continuation of A6. Character production, Claude's branch, game rules and main remain untouched.

## Implemented
- Four lab modes: Full (60 fps cap, scale 1.0), Balanced (30, .82), Low (30, .60), Auto (30, adaptive .55–1). Frame pacing is an upper bound, not a promised FPS. Lower scale reduces pixel count quadratically; Low has about 36% of Full pixels at the same viewport.
- Auto reduces scale after 12 successive late frame intervals and raises it slowly after 90 intervals near the target. Adaptation is based on actual rendered-frame intervals, which include scheduling/CPU/GPU effects. Not an isolated GPU load measurement.
- Frame interval statistics, resolution, final render-pass draw calls, triangle and resource counts. Reflection pass is not included in the final-pass draw-call counter.
- Optional synchronized 12-frame benchmark reports CPU submission and completion proxy using WebGL readPixels. It is intentionally not used in the ordinary animation loop. No claim of isolated GPU duration or physical phone FPS.
- Export includes performance settings. Full is default, unchanged production rendering unless request explicitly opts into scale.

## Ray-tracing decision
A3 planar reflections use rasterization, not ray tracing. The current standard WebGPU feature list does not expose a hardware ray-tracing pipeline. WebGPU compute/software BVH tracing remains a possible independent experimental path; a native renderer could use platform-specific acceleration where supported. Neither is implemented in A7. Character Studio's earlier offline BVH AO bake is not real-time global illumination.
References: https://www.w3.org/TR/webgpu/ and https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/. Future GPU timestamps may use that optional WebGL2 extension; disjoint results must be discarded. Do not equate synchronized completion with GPU timestamps.
 
## Validation
A1–A6 regression; deterministic synthetic pacing input, adaptive decrease/recovery, actual render size, exact Full-mode restoration, benchmark/export and screenshots. Software Chromium CI is not evidence of mobile FPS. A7 is a performance foundation, not a visually complete game or hardware ray-tracing milestone.
