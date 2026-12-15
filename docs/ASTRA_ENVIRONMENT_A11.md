# Environment A11 — environment response
Optional extension to A10. No character assets or game rules changed.

- Rain and approximate splash-ring height use the highest top surface within the horizontal footprint of up to 48 authored objects. Rotated boxes and elliptical cylinders are supported. Computation is deterministic in the vertex shader, not a rigid-body or fluid simulation. Drops are reparameterized over the available fall height; the splash stream is independent and not a per-drop impact event. No rain collision with characters or arbitrary meshes.
- Concrete, steel and rust material instances darken and reduce roughness based on a manual wetness control modulated by rain strength. This is a stateless environmental approximation, not accumulation or drying over time. Actor materials are unchanged; Material Engine follows environment acceptance.
- Two fixed local point lights at clinic-side positions with adjustable intensity, affecting real 3D geometry and characters, not the photographic backdrop. Existing A3 reflections and A5 rain distortion remain available.
- All changes opt-in, disabled by default; exact reset is tested. Export existing JSON settings. Custom geometry still imported via A10.
- Tests: A1–A10 regression, A11 contact pixel changes, roof heights, material changes, local light changes, reset and combined render. Technical CI does not establish phone performance or artistic acceptance.
- A12 next: verify combined landscape scene and real device load, improve composition and retain visual proof. No Material Engine until environment accepted. Follow docs/ASTRA_GRAPHICS_ROADMAP.md.
