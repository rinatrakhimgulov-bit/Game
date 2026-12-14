// Strict, portable data. No external files or executable content in a lab preset.
export const defaults = {
  jaw: 0,
  build: 0,
  age: 30,
  complexion: 'neutral',
  hair: 'native',
  scar: false,
  implant: false,
  stance: 'Stand',
  enemy: 'sentinel',
  form: 'demon',
  spines: true,
  tendrils: true,
};
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function requireValue(test, key) {
  if (!test) throw Error('Недопустимое поле · ' + key);
}
function allowed(object, keys, label) {
  requireValue(object && typeof object === 'object' && !Array.isArray(object), label);
  for (const key of Object.keys(object)) requireValue(keys.includes(key), key);
}
export function recipe(input, catalog) {
  allowed(input, ['version', 'sex', 'equipment', 'layers', 'design'], 'проект');
  requireValue(input.version === 1, 'version');
  const { sex, equipment, layers, design } = input;
  requireValue(['male', 'female'].includes(sex), 'sex');
  const spec = catalog.heroes[sex];
  const slots = catalog.wardrobes[spec.wardrobe];
  allowed(equipment, Object.keys(slots), 'equipment');
  for (const [k, v] of Object.entries(equipment))
    requireValue(v === null || (typeof v === 'string' && v !== 'default' && own(slots[k], v)), k);
  allowed(layers, Object.keys(spec.layers), 'layers');
  for (const v of Object.values(layers)) requireValue(typeof v === 'boolean', 'layers');
  allowed(design, Object.keys(defaults), 'design');
  const d = { ...defaults, ...design };
  for (const [key, min, max] of [
    ['jaw', -2, 2],
    ['build', -2, 2],
    ['age', 22, 65],
  ])
    requireValue(Number.isInteger(d[key]) && d[key] >= min && d[key] <= max, key);
  for (const k of ['scar', 'implant', 'spines', 'tendrils']) requireValue(typeof d[k] === 'boolean', k);
  requireValue(
    ['native', 'short', 'shaved'].includes(d.hair) && !(sex === 'female' && d.hair === 'short'),
    'hair',
  );
  requireValue(['neutral', 'pale', 'bronze'].includes(d.complexion), 'complexion');
  requireValue(['Stand', 'Guard'].includes(d.stance), 'stance');
  requireValue(typeof d.enemy === 'string' && own(catalog.enemies, d.enemy), 'enemy');
  requireValue(['mutant', 'demon'].includes(d.form), 'form');
  return { version: 1, sex, layers: { ...layers }, equipment: { ...equipment }, design: d };
}
export function assemble(api, look) {
  const design = look.design;
  const hero = api.wardrobe(look);
  const foe = api.opponent(design.enemy);
  const hair = hero.spec.hair;
  if (design.hair !== 'native') {
    hero.parts = hero.parts.filter(
      (k) => !hair.includes(k) || (k === 'Undercut' && design.hair === 'short'),
    );
  }
  if (design.implant && !hero.parts.includes('Optic')) {
    hero.parts.push('Optic');
    hero.packs.add(hero.spec.packs.kit);
  }
  if (design.enemy === 'sentinel') {
    const off = new Set();
    if (design.form === 'mutant') off.add('Skull');
    if (!design.spines) off.add('Growths');
    if (!design.tendrils) off.add('Filaments');
    foe.parts = foe.parts.filter((k) => !off.has(k));
  }
  foe.key = [foe.id, ...foe.parts].join(' ');
  hero.key = [hero.id, ...hero.parts, look.equipment.weapon, hero.mantle ? 'cape' : '']
    .filter(Boolean)
    .join(' ');
  hero.reshaped = !!(design.jaw || design.build);
  return { hero, foe };
}
