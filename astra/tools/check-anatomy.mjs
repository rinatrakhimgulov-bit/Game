// Validate the installed reference surfaces, including UV cuts and concealed skin.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import catalog from '../assets/catalog.json' with { type: 'json' };
import { wardrobe } from '../src/content.js';

async function read(path) {
  const b = await readFile(path);
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
}
for (const sex of ['male', 'female']) {
  const spec = catalog.heroes[sex];
  const { scene } = await read(spec.model);
  const { animations } = await read(spec.motion);
  const skin = scene.getObjectByName('Body');
  const { index, attributes } = skin.geometry;
  const { position, normal, skinIndex, skinWeight } = attributes;
  const { regions, bodyHeight } = skin.userData;
  assert.equal(index.count, 26756 * 3);
  assert.equal(bodyHeight, sex === 'male' ? 1.815 : 1.745);
  const ids = new Map(),
    vertices = [],
    seams = [];
  const vec = (a, i) => Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize));
  for (let i = 0; i < position.count; i++) {
    const key = vec(position, i).join();
    if (!ids.has(key)) ids.set(key, i);
    const k = ids.get(key);
    vertices.push(k);
    if (k !== i) {
      for (const a of [normal, skinIndex, skinWeight]) assert.deepEqual(vec(a, i), vec(a, k));
      seams.push([k, i]);
    }
  }
  assert.equal(ids.size, 13380);
  const edges = new Map();
  const neighbors = new Map();
  for (let i = 0; i < index.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = vertices[index.getX(i + k)],
        b = vertices[index.getX(i + ((k + 1) % 3))];
      assert.notEqual(a, b);
      const key = Math.min(a, b) * position.count + Math.max(a, b);
      const side = edges.get(key) || [];
      side.push(a < b ? 1 : -1);
      edges.set(key, side);
      if (!neighbors.has(a)) neighbors.set(a, new Set());
      neighbors.get(a).add(b);
    }
  }
  for (const signs of edges.values()) {
    assert.equal(signs.length, 2, 'open edge');
    assert.equal(signs[0] + signs[1], 0, 'inverted winding');
  }
  const component = new Set([vertices[0]]);
  for (const i of component) for (const k of neighbors.get(i)) component.add(k);
  assert.equal(component.size, ids.size, 'detached body component');
  let cursor = 0;
  for (const [, covers, start, count] of regions) {
    assert.equal(start, cursor);
    for (const name of covers) assert(scene.getObjectByName(name) || ['Treads', 'Gloves'].includes(name));
    cursor += count;
  }
  assert.equal(cursor, index.count);
  assert.equal(new Set(regions.map((r) => r[0])).size, 10);
  for (let i = 0; i < 8; i++) {
    const layers = { shirt: !!(i & 1), pants: !!(i & 2), shoes: !!(i & 4) };
    const { parts } = wardrobe({ sex, layers, equipment: {} });
    assert(parts.includes('Body'));
    assert.equal(parts.includes('Shirt'), layers.shirt);
    assert.equal(parts.includes('BaseTop'), !layers.shirt);
    assert.equal(parts.includes('Pants'), layers.pants);
    assert.equal(parts.includes('Belt'), layers.pants);
    assert.equal(parts.includes('BaseShorts'), !layers.pants);
    assert.equal(parts.includes('Boots'), layers.shoes);
  }
  const mixer = new AnimationMixer(scene);
  let worst = 0,
    poses = 0;
  const left = new Vector3(),
    right = new Vector3();
  for (const clip of animations) {
    const action = mixer.clipAction(clip).play();
    action.paused = true;
    for (const t of new Set(clip.tracks.flatMap((track) => Array.from(track.times)))) {
      action.time = t;
      mixer.update(0);
      scene.updateMatrixWorld(true);
      for (const [a, b] of seams) {
        skin.getVertexPosition(a, left);
        skin.getVertexPosition(b, right);
        worst = Math.max(worst, left.distanceTo(right));
      }
      poses++;
    }
    action.stop();
  }
  assert(worst < 1e-6);
  console.log(
    sex,
    ids.size,
    'unique vertices,',
    edges.size,
    'closed edges,',
    seams.length,
    'UV pairs,',
    poses,
    'poses, max seam gap',
    worst,
    'm',
  );
}
