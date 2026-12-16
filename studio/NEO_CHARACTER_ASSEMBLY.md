# NEO Character Assembly V1

Entry: engine menu → Сборка персонажа, in the existing Head & Face Studio. Game, saves and combat are out of scope. Use this studio as the finishing stage for authored geometry, not an image-to-3D generator.

1. In Blender, sculpt/model the character or import a licensed asset. Keep the rigged base separate from replaceable pieces. The optional NEO export add-on wraps Blender's built-in glTF add-on; no third-party service or Python package is required for assembly.
2. Select the weighted base and its one armature, plus optional `socket_*` Empties parented to bones. For each interchangeable part, select its meshes and a `NEO_ATTACH` Empty, then export. Keep the source in metres, with positive uniform socket transforms, embedded textures, and no Draco/Meshopt required extensions. The H4 animated jaw GLB includes its own neck anchor.
3. In NEO, select the base, add up to six GLB pieces and assign sockets. A part without an anchor may explicitly use its origin instead. Changing a part does not rewrite the base skin, bind matrices, or animation. Keep original input files.
4. Assemble, play one clip or the concurrently compatible tracks, and export a single animated GLB. The JSON recipe records file names and positions; to restore, select it and the exact local GLBs together. It does not contain model bytes or certify their identities; keep it with the original immutable files.

## Applied engine techniques

- [Unreal modular character workflow](https://dev.epicgames.com/documentation/unreal-engine/working-with-modular-characters-in-unreal-engine?application_version=5.1): one animation leader for modular pieces. NEO keeps the base rig and rigidly parents prepared attachments; it does not claim Unreal's skinned-leader or skeletal-merge implementations.
- [Godot glTF source](https://github.com/godotengine/godot/blob/master/modules/gltf/gltf_document.cpp) and [Godot GLTFDocument](https://docs.godotengine.org/en/stable/classes/class_gltfdocument.html): a named attachment is distinct from a skin's joints and inverse binds. NEO uses an explicit node frame and inverse part-anchor transform without synthesizing skin weights or reskinning the base.
- [Khronos Blender importer/exporter](https://github.com/KhronosGroup/glTF-Blender-IO) and [Blender node importer source](https://github.com/blender/blender/blob/main/scripts/addons_core/io_scene_gltf2/blender/imp/vnode.py): standard GLB transport with skins and inverse binds. The add-on calls the installed Blender implementation; no source is copied from Godot, Blender or Unreal. NEO uses its existing Three.js loaders/exporter. Imported part animation bindings are renamed with the piece to avoid collisions.

## Tested

- Actual Blender 4.3.2 add-on exports a shoulder with an attachment; missing attachment is rejected.
- The same base rig assembles with either an H4 human or creature GLB head and that shoulder. Export/reopen preserves the skinned base, verifies socket transforms in the animated pose, and evaluates the head's jaw morph. Unknown sockets and duplicate IDs are rejected.
- Both output GLBs reopen in Blender with the rig, shoulder, head shape key and both animation actions. The Head Studio controls have a Node handler test using a small DOM stand-in. Real browser/WebGL and physical iPhone were not validated.
- Fixture bodies and heads are technical samples. V1 supports rigid modules and morphs, but not separately skinned cloth, weight transfer, auto-retopology, one-click reconstruction from an image, or art at the supplied reference level.

Reproducible checks live in `astra/tools/check-character-assembly*.mjs` and `astra/tools/check-neo-blender-*.py`. The two head inputs can be made with the checked-in H4 jaw exporter. The acceptance artifact includes the inputs and file recipes.

## U1 integration
PR #8 is integrated as a merge commit retaining its author history; the existing H4 generator remains opt-in and unchanged. The engine entry links to the workshop, and the Blender add-on and guide are copied into the published workshop. Unified CI now runs the expression, jaw, actual GLB re-import, assembly and UI-handler tests plus a real-browser recipe restore and export on both profiles. The user-supplied offline ZIP was separately verified using its embedded Three.js modules and original two GLB recipes: both assembled assets reopened with their base skin, both animation clips, and animated sockets. The local browser administrator policy blocked both file and localhost navigation; browser validation is therefore delegated to the existing GitHub Actions browser job. Blender is not installed in the current local test environment. No claim of physical iPhone testing or production-quality anatomy.
