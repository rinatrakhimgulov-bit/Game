// Read the actual R12 definitions extracted by build.py. Never write into dist or the catalog.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import catalog from '../assets/catalog.json' with { type: 'json' };
import * as api from '../src/content.js';
import { recipe, assemble } from '../labs/recipe.js';

globalThis.window = {};
await import('../dist/lab-core.js');
const { combat, economy } = window.LabR12;
delete globalThis.window;
const has = (o, key) => Object.hasOwn(o, key);
const cast = Object.keys(catalog.heroes);
const enemies = combat.BESTIARY.map(({ id, name, level, description }) => ({
  id,
  name,
  level,
  description,
  model: catalog.enemies[id]?.model ?? null,
  mode: api.opponent(id) ? 'astra' : 'hybrid',
}));
const gear = Object.entries(economy.GEAR).map(([id, { name, slot }]) => ({
  id,
  name,
  slot,
  active: economy.ACTIVE_GEAR.includes(id),
  actors: cast.filter((sex) => !!api.wardrobe({ sex, equipment: { [slot]: id } })),
}));
const zones = Object.values(combat.ZONES).map(({ id, name }) => ({
  id,
  name,
  map: catalog.arenas[id]?.map ?? null,
  fallback: has(catalog.arenas, id) ? null : 'street',
}));
for (const list of [enemies, gear, zones]) {
  assert.equal(new Set(list.map((e) => e.id)).size, list.length, 'duplicate ID');
  for (const entry of list) assert.match(entry.id, /^[a-zA-Z0-9_]+$/);
}
const covered = (g) => cast.every((sex) => g.actors.includes(sex));
const active = gear.filter((g) => g.active);
assert.equal(active.length, economy.ACTIVE_GEAR.length);
const counts = {
  enemies: enemies.length,
  astraEnemies: enemies.filter((e) => e.model).length,
  gear: gear.length,
  coveredGear: gear.filter(covered).length,
  active: active.length,
  coveredActive: active.filter(covered).length,
  zones: zones.length,
  ownMaps: zones.filter((z) => z.map).length,
};
const sha = async (path) =>
  createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
async function geometryKey(foe) {
  const b = await readFile(foe.spec.model);
  const { scene } = await new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
  return foe.parts
    .map((part) => {
      const geo = scene.getObjectByName(part).geometry;
      return createHash('sha256')
        .update(geo.attributes.position.array)
        .update(geo.index.array)
        .digest('hex');
    })
    .sort()
    .join('/');
}
const sources = { r12: await sha('r12/game.js'), catalog: await sha('assets/catalog.json') };
const inventory = JSON.stringify({ sources, counts, enemies, gear, zones }, null, 2) + '\n';
const [action, input, out] = process.argv.slice(2);
if (!action) process.stdout.write(inventory);
else if (action === '--check') {
  assert.equal(
    inventory,
    await readFile(input, 'utf8'),
    'rebuild inventory after modifying R12 or the catalog',
  );
  console.log(counts);
} else if (action === '--drafts' && input && out) {
  const jobs = JSON.parse(await readFile(input, 'utf8'));
  assert(Array.isArray(jobs) && jobs.length > 0, 'expected a list of art assignments');
  const seen = new Set(),
    shapes = new Set(),
    entries = [];
  for (const { id, brief, project } of jobs) {
    const target = enemies.find((e) => e.id === id);
    assert(target && !seen.has(id), 'unknown or repeated R12 ID');
    seen.add(id);
    assert(typeof brief === 'string' && brief.trim().length > 0, 'an art brief is required');
    const config = recipe(project, catalog);
    const { foe } = assemble(api, config);
    // Different names, skin colours and descriptions cannot disguise a duplicate silhouette.
    const shape = await geometryKey(foe);
    assert(!shapes.has(shape), 'duplicate enemy geometry in this batch');
    shapes.add(shape);
    const preview = config.design.enemy !== id;
    entries.push({
      target,
      brief,
      source: foe.id,
      parts: foe.parts,
      proxyOnly: preview,
      state: 'needs-review',
      project: config,
    });
  }
  await mkdir(out);
  for (const { target, project } of entries)
    await writeFile(join(out, target.id + '.json'), JSON.stringify(project, null, 2) + '\n', {
      flag: 'wx',
    });
  await writeFile(join(out, '_review.json'), JSON.stringify({ sources, entries }, null, 2) + '\n', {
    flag: 'wx',
  });
  console.log(entries.length, 'lab projects prepared. No game files changed.');
} else throw Error('Run after npm run build. Use --check inventory.json or --drafts jobs.json NEW_DIR');
