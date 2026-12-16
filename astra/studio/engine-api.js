// One shared DEV authoring API, retained in the engine's unified distribution.
// The gameplay bootstrap does not import it. No model is generated until requested.
export * as recipe from './recipe.js';
export * as anatomy from './anatomy.js';
export * as surface from './anatomy-surface.js';
export * as volume from './volume-fusion.js';
export * as csg from './volume-csg.js';
export * as appendages from './appendages.js';
export * as head from './head.js';
export * as environment from '../labs/environment-ingest.js';
export * as surfaces from '../labs/environment-surfaces.js';
export * as layers from '../labs/environment-layers.js';
export * as lighting from '../labs/light-analysis.js';
export * as materials from '../labs/scene-materials.js';
export * as assembly from './assembly.js';
export * as solidAnatomy from './anatomy-solid.js';
export const engineAuthoringVersion='U1';

export * as skinLighting from '../labs/skin-light.js';
export * as anatomyCore from './core/body.js';
export * as animationNotifies from './animation-notifies.mjs';
export * as assetInspection from './asset-inspector.mjs';
export * as locomotion from './locomotion-core.mjs';
export * as locomotionRig from './locomotion-rig.mjs';
export * as motionFace from './compose-motion-face.mjs';
