// Exercise the actual GLTFLoader and AnimationMixer without a GPU or a DOM.
import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AnimationMixer, Vector3 } from 'three';

const config = JSON.parse(await readFile('assets/catalog.json', 'utf8'));
async function read(path) {
  const data = await readFile(path);
  return new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  );
}
for (const [id, spec] of Object.entries({ ...config.heroes, ...config.enemies })) {
  const [{ scene }, { animations }] = await Promise.all([read(spec.model), read(spec.motion)]);
  const mixer = new AnimationMixer(scene);
  const position = (name) => scene.getObjectByName(name).getWorldPosition(new Vector3());
  const anatomy = spec.rig === 'creature_v2' && spec.anatomy;
  const feet = anatomy ? anatomy.support : ['foot_r', 'foot_l'];
  const rest = feet.map((name) => position(name).y);
  const tips = [];
  for (const name of ['High', 'Mid', 'Low', 'HighBlade', 'MidBlade', 'LowBlade']) {
    if (name.endsWith('Blade') && !spec.wardrobe) continue;
    const clip = animations.find((a) => a.name === (spec.clips?.[name] || name));
    const action = mixer.clipAction(clip).play();
    const contact = spec.contact?.[name] ?? 0.46;
    action.paused = true;
    action.time = contact * clip.duration;
    mixer.update(0);
    const hand = position(anatomy ? anatomy.strike : 'hand_r');
    assert(hand.z > 0.5, id + ' ' + name + ' extension');
    for (const [i, foot] of feet.entries())
      assert(Math.abs(position(foot).y - rest[i]) < 0.012, id + ' ' + name + ' floating foot');
    tips.push(hand.y);
    for (let i = 0; i < 31; i++) {
      action.time = (i * clip.duration) / 31;
      mixer.update(0);
      assert(Number.isFinite(position(anatomy ? anatomy.strike : 'index_03_r').length()), id + ' ' + name + ' invalid wrist');
    }
    action.stop();
  }
  for (let i = 0; i < tips.length; i += 3)
    assert(tips[i] > tips[i + 1] && tips[i + 1] > tips[i + 2], id + ' hit levels');
  console.log(id, 'strike heights at contact (m)', tips.map((h) => h.toFixed(2)).join(' '));
}
