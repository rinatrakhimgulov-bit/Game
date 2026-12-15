# Environment A8 — composition and art review

Actual A6 proof artifact 16841905623 was reviewed (A3 combined, A5 combined, A6 before/after). The existing vertical ward.webp is cropped in landscape, the opponent nearly reaches the top of the frame with the default camera, and models/lighting still do not meet the concept-art target. The A8 branch keeps A7 defaults as the control.

- Opt-in camera span 0.85–1.35, independent of floor line, preserving geometry and combat rules.
- Clinic 16:9 experimental preset: span 1.20, floor .73, restrained fog/rays/glow, reflection .50, roughness .80, depth .15, A6 light mix .45. This is a proposed starting point rather than artistic acceptance.
- Clean PNG export composites the actual background and animated WebGL canvas without editor controls. JSON export includes frame span.
- Original owner landscape reference (1536 x 864) can be loaded via the existing image upload. It is not bundled by this commit; the built-in portrait asset remains a fallback. Local Chromium blocked navigation to the test page, so the exact owner reference has not been rendered here.
- A8 does not improve the models themselves or implement true 3D environmental geometry. The test verifies camera bounds, image export, restoration, and A1–A7 regression; physical phone and artist review remain required.
