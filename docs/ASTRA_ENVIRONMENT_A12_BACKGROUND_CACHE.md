# A12.3 — preserve the chosen background

Owner direction remains unchanged: photographic 16:9 background, real 3D actors, dynamic weather, reflections, no decorative proxy objects.

The selected PNG/JPEG/WebP is validated, then stored locally in IndexedDB. Reload restores the exact original bytes, creates a fresh Blob URL and runs the existing safe image analysis and depth pipeline. No file is sent to a remote service. Selecting a built-in background or using the new reset button clears the saved local file. Storage is limited to one image (16 MiB, 16 MP); browser eviction and privacy modes may remove or deny it. On failure the live scene remains usable, with standard background or the current unsaved selection. Cache operations have bounded timeouts. Cache is scoped to the browser origin, so moving to another device or origin requires a new upload.

The owner-supplied landscape file is verified locally: SHA256 644386320c1a89282baf570a25e72dd1f634324bf5d122b0e5a3f3ca02835e91. It is included in the separate local package A122. Actual binary transfer into the GitHub branch has not been completed. Local browser returned ERR_BLOCKED_BY_ADMINISTRATOR; do not claim a new real render with the exact reference until verified.

Tests: actual browser upload and reload with a 640×360 synthetic fixture, verify decoded dimensions and retained Blob source, apply art profile without geometry, clear stored background, reload, simulate unavailable IndexedDB and verify live actors still render. Previous A1–A12.2 regressions remain intact. Physical iPhone and original artwork still need acceptance. No Material Engine changes.

## Direct artistic entry
`environment.html?review=art` starts the High artistic profile; `?review=art-mobile` selects Mobile. Both restore the chosen local image before applying the profile, keep the full 16:9 composition without depth zoom, move the proposed floor line to .82, and set frame span to 1.0. These composition values are candidates for the user's original scene and must be visually accepted. No geometry is added. Normal URL remains the technical baseline. The readiness signal now waits for local restore and startup profile application.
