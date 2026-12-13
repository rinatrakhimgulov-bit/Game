import assert from 'node:assert/strict';
import config from '../assets/catalog.json' with { type: 'json' };
import { wardrobe, opponent } from '../src/content.js';

function* combinations(slots, index = 0, equipment = {}) {
  if (index === slots.length) {
    yield equipment;
    return;
  }
  const [slot, items] = slots[index];
  for (const key of Object.keys(items))
    yield* combinations(slots, index + 1, { ...equipment, [slot]: key === 'default' ? null : key });
}
for (const [sex, spec] of Object.entries(config.heroes)) {
  const slots = config.wardrobes[spec.wardrobe];
  let total = 0;
  for (const equipment of combinations(Object.entries(slots))) {
    const set = wardrobe({ sex, equipment });
    assert(set && set.spec === spec);
    assert.equal(new Set(set.parts).size, set.parts.length, set.key);
    assert(set.parts.includes('Body'));
    assert.equal(set.parts.includes('Gloves'), !!equipment.hands);
    assert.equal(set.parts.includes('Boots'), !equipment.feet);
    assert.equal(!!set.mantle, !!slots.backpack[equipment.backpack || 'default'].mantle);
    assert.equal(!!set.prop, !!equipment.weapon);
    assert(!set.packs.has(undefined));
    total++;
  }
  assert.equal(wardrobe({ sex, equipment: { weapon: '_missing' } }), undefined);
  assert.equal(wardrobe({ sex, equipment: { backpack: '_future' } }), undefined);
  console.log(sex, total, 'outfit combinations');
}
assert.equal(opponent('_missing'), undefined);
for (const id in config.enemies) assert.equal(opponent(id).spec, config.enemies[id]);
