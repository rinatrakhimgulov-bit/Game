# A8 Safari compatibility patch

Owner's iPhone screenshot of A7 on raw.githack.com showed CSS backdrop, no actors, "Глубина: The operation is insecure." Cause not conclusively diagnosed: cross-origin redirects/tainted canvas or browser WebGL behavior are candidates. Desktop Chromium success is not iPhone validation.

Changes:
- HTTP(S) image reads use CORS fetch then local Blob decode. No bypass of denied CORS; fallback to ordinary CSS background. Depth texture upload uses explicit RGBA bytes instead of canvas upload.
- Main 3D renderer initializes before optional second WebGL context. Optional depth initialization, upload and draw failures do not replace actor status. Depth-dependent camera offsets disabled if depth failed. Light analysis and PNG export use safe image loader.
- Separate 3D and depth statuses. Missing model configuration gets explicit error.
- Regression injects a SecurityError into backdrop pixel access and requires nonzero 3D actor pixels plus normal CSS fallback. This tests graceful degradation, not Safari itself. Normal A1–A8 regression remains in CI.
- No changes to Claude's branch, models, main game mechanics or artistic background. Actual device re-test required.
