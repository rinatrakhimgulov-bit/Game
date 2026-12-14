import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import catalog from '../assets/catalog.json' with { type: 'json' };
import * as api from '../src/content.js';
import { recipe, defaults, assemble } from '../labs/recipe.js';
import { artist } from '../labs/sculpt.js';

const sample = recipe(
  { version: 1, sex: 'male', equipment: { weapon: 'arcBlade' }, layers: {}, design: {} },
  catalog,
);
for (const patch of [
  { version: 0 },
  { sex: 'male ' },
  { layers: { cape: true } },
  { design: { build: 3 } },
  { design: { enemy: 'constructor' } },
  { equipment: { head: '__proto__' } },
  { equipment: { armor: 'https://example.com' } },
  { design: { age: 15 } },
  { design: { tendrils: 1 } },
  { design: { hair: 'short' }, sex: 'female' },
]) {
  assert.throws(() => recipe({ ...sample, ...patch }, catalog));
}
const base = assemble(api, sample);
const variant = recipe({ ...sample, design: { form: 'mutant', tendrils: false, implant: true } }, catalog);
assert.deepEqual(recipe(JSON.parse(JSON.stringify(variant)), catalog), variant);
const { hero, foe } = assemble(api, variant);
assert(hero.parts.includes('Optic'));
assert(!foe.parts.includes('Skull') && !foe.parts.includes('Filaments'));
assert(base.foe.parts.includes('Skull') && base.foe.parts.includes('Filaments'));
assert.deepEqual(assemble(api, sample).foe.parts, base.foe.parts);
for (const sex of ['male', 'female']) {
  const b = await readFile(catalog.heroes[sex].model);
  const { scene } = await new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
  const source = new Map();
  for (const node of scene.children)
    if (node.isSkinnedMesh) source.set(node.name, node.geometry.attributes.position.array.slice());
  for (const scale of [-2, 2]) {
    artist({ ...defaults, build: scale, jaw: scale })(scene);
    for (const name of ['Body', 'Shirt', 'BaseTop']) {
      const p = scene.getObjectByName(name).geometry.attributes.position.array;
      const orig = source.get(name);
      assert.notDeepEqual(p, orig);
      const points = new Map();
      for (let i = 0; i < p.length; i += 3) {
        const id = orig.slice(i, i + 3).join();
        const vertex = p.slice(i, i + 3);
        assert(vertex.every(Number.isFinite));
        if (points.has(id)) assert.deepEqual(points.get(id), vertex);
        else points.set(id, vertex);
      }
    }
    artist(defaults)(scene);
    for (const [name, orig] of source)
      assert.deepEqual(scene.getObjectByName(name).geometry.attributes.position.array, orig);
  }
  console.log(sex, 'restored all meshes after min/max lab deformation');
}
