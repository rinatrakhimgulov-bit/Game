// Use the runtime loader and mixer, including its quaternion interpolation.
import { readFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Vector3, Matrix4, Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import catalog from '../assets/catalog.json' with { type: 'json' };
import sockets from '../assets/equipment/sockets.json' with { type: 'json' };
import assert from 'node:assert/strict';

async function read(path) {
  const b = await readFile(path);
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
}
const id = process.argv[2];
const spec = catalog.heroes[id] || catalog.enemies[id];
const { scene } = await read(spec.model);
const { animations } = await read(spec.motion);
const skin = scene.getObjectByProperty('isSkinnedMesh', true);
const bones = skin.skeleton.bones;
const mixer = new AnimationMixer(scene);
const frames = {};
const socket = sockets[spec.socket];
const v = new Vector3();
const point = (name) => scene.getObjectByName(name).getWorldPosition(new Vector3());
const grip =
  socket &&
  new Matrix4().compose(
    v.fromArray(socket.position),
    new Quaternion().fromArray(socket.rotation),
    new Vector3(1, 1, 1),
  );
const lengths = new Map();
for (const clip of animations) {
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1).play();
  action.paused = action.clampWhenFinished = true;
  const dense = clip.name === "Down" && process.argv.includes("--dense-down");
  const extra = dense ? Array.from({length: 121}, (_, i) => clip.duration * i / 120) : [];
  const times = [...new Set([...clip.tracks.flatMap((track) => Array.from(track.times)), ...extra])].sort((a, b) => a - b);
  frames[clip.name] = [];
  for (const time of times) {
    action.time = time;
    mixer.update(0);
    scene.updateMatrixWorld(true);
    skin.skeleton.update();
    const matrices = Array.from(skin.skeleton.boneMatrices);
    assert(matrices.every(Number.isFinite));
    for (const bone of bones) {
      if (!bone.parent?.isBone || bone.name === 'pelvis') continue;
      const length = bone.getWorldPosition(v).distanceTo(point(bone.parent.name));
      if (!lengths.has(bone)) lengths.set(bone, length);
      assert(Math.abs(lengths.get(bone) - length) < 1e-5, 'stretched bone ' + bone.name);
    }
    const phase = clip.duration ? time / clip.duration : 0;
    const frame = { phase: +phase.toFixed(5), matrices };
    if (grip && clip.name.endsWith('Blade')) {
      const inv = scene.getObjectByName(socket.bone).matrixWorld.clone().multiply(grip).invert();
      const digits = ['index', 'middle', 'ring', 'pinky', 'thumb'].map((name) =>
        point(name + '_03_r').applyMatrix4(inv),
      );
      frame.digits = digits.map((p) => Math.round(Math.hypot(p.x, p.z) * 1000));
      assert(
        frame.digits.every((d) => Number.isFinite(d) && d < 130),
        'detached finger',
      );
    }
    frames[clip.name].push(frame);
  }
  action.stop();
}
process.stdout.write(JSON.stringify(frames));
