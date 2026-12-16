# NEO U1: Motion Controller v1

Entry: **Движение и опора** in NEO U1's Motion section. Press **Прогон 8 секунд** to reproduce a walk, turn, stop, turn in place and short restart. The inspector reports actual ankle error after bone transforms and the largest shift between consecutive sampled planted frames. The controller itself is a reusable module, not a recorded clip.

## Frame contract

1. **Motion** consumes move amount and heading. Velocity changes with bounded acceleration/braking; yaw is rate-limited; simulation substeps at 120 Hz. The controller owns root displacement and emits idle, accelerating, moving, braking, turning and settling states. Do not simultaneously add displacement from a root-motion clip in this v1.
2. **Pose blending** exposes normalized idle/walk weights and quaternion slerp. The laboratory uses independent arm channels; this is not yet a directional walk/run blend tree driven by authored clips.
3. **Contact** stores stance position and yaw in world coordinates. Only the swing leg plans a new target. Two-bone IK uses the law-of-cosines geometry from the existing support guard principle, generalized for a fixed stance target. The explicit Three.js adapter re-evaluates from the recorded rest pose and reports reachable/unreachable; it does not accumulate correction and does not auto-retarget. A direct, uniformly scaled thigh→knee→ankle chain is required. The test mannequin assumes its soles point along local +Z.
4. **Upper body ownership** keeps view and arms separate from lower-body IK. The v1 exposes bounded head and eye yaw as separate values and forwards face-channel values unmodified. It does not create facial anatomy, skin weights or corrective morphs. The offline body+face clip composer validates non-overlapping animation binding ownership, start/end neutral values and placement within the original body duration. The mouth track may be time-shifted without modifying the body track. The authoring API exposes this separately; the demo mannequin has no facial rig attached.

Published authoring modules: `locomotion`, `locomotionRig`, `motionFace`. The current game combat code and assets are unchanged.

## Production references and gates

[Epic UE 4.27 Character Movement](https://dev.epicgames.com/documentation/en-us/unreal-engine/character-movement-component?application_version=4.27), [Two Bone IK setups](https://dev.epicgames.com/documentation/en-us/unreal-engine/ik-setups?application_version=4.27), and [Layered Animations](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-layered-animations?application_version=4.27) inform the separations. No Epic source code or game assets copied; uses the project's Three.js. The old ME2 combat height guard/presentation is untouched.

CPU gate: fixed support through walk/turn/stop, exact lengths, inaccessible targets, same replay at 30/60/120 Hz, independent look/face values and blend. Browser gate: run the actual U1 menu and the 8-second sequence, verify real bone positions, planted error <2 mm, movement and final idle. Record the results before considering gameplay use.

Out of scope of this pass: stairs/slopes, raycast or collision geometry, IK on arbitrary skeletons, an animation graph editor, authored gait transitions with swing/stance matching, production eyes/lips/eyelids, or physical iPhone test. Next quality gate: run an authored humanoid walk/stop on a known rig, test the sole toe/heel and contact on a sloped surface before binding a game actor.
