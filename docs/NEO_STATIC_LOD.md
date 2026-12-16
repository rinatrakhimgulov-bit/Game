# NEO static LOD Studio

The NEO tool produces a simpler **static** GLB based on the selected triangle ratio and an appearance error limit; it reports the actual triangle count and the optimizer's error, which is not a measured screen-space visual difference. It preserves original vertex positions of surviving vertices, attributes, positive or negative parent transforms unchanged, materials, UV boundaries where detected, and the original scene/NEO_ATTACH nodes. It does not silently pass animated, skinned, morphing or multi-mesh content.

Choose the low geometry first and bake the normal map afterward. A preview/export of the reduced mesh intentionally omits the original material's normal map because the triangle/tangent basis changed. After saving the new GLB, use NEO Detail Bake to recreate the normal map for this specific LOD. Existing models and assets are never overwritten.

- Standalone source entry: `astra/studio/static-lod.html`; bundle `astra/studio/static-lod-ui.js` through the same pipeline as Detail Bake.
- Meshoptimizer v1.0 JavaScript/WASM simplifier vendored unmodified, MIT license, upstream commit 73583c335e541c139821d0de2bf5f12960a04941. Source: https://github.com/zeux/meshoptimizer/tree/73583c335e541c139821d0de2bf5f12960a04941/js
- The full upstream MIT license is present in `astra/studio/vendor/meshoptimizer-v1.0/LICENSE.md`; ship it alongside distributions.
- Unreal 4.27 automatic static-mesh LOD is the authoring workflow reference: https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-automatic-lod-generation?application_version=4.27. NEO does not embed Unreal code or copy assets and does not implement Unreal's runtime LOD switching.
