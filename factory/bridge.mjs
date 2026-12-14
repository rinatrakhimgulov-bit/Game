// Use the same selection and bind-space deformation as the interactive lab.
import { readFile, writeFile } from 'node:fs/promises';
import { BufferAttribute } from '../astra/node_modules/three/build/three.module.js';
import { recipe, assemble } from '../astra/labs/recipe.js';
import { reshape } from '../astra/labs/sculpt.js';
import * as api from '../astra/src/content.js';
import catalog from '../astra/assets/catalog.json' with { type: 'json' };

const [mode, file] = process.argv.slice(2);
const data = JSON.parse(await readFile(file, 'utf8'));
if (mode === 'select') {
  const project = recipe(
    { version: 1, sex: data.sex, layers: data.layers, equipment: data.equipment, design: data.shape },
    catalog,
  );
  const { hero } = assemble(api, project);
  if (hero.mantle) throw Error('Simulated cape cannot be baked as a rigid garment');
  if ((hero.style || '') !== (data.animation === 'blade' ? 'Blade' : ''))
    throw Error('Grip profile does not match the selected item');
  console.log(
    JSON.stringify({ parts: hero.parts, files: [hero.spec.model, ...hero.packs], prop: hero.prop }),
  );
} else if (mode === 'deform') {
  const b = await readFile(data.positions);
  const pos = new BufferAttribute(new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4), 3);
  reshape({ geometry: { attributes: { position: pos } } }, data.shape, data.joints);
  await writeFile(data.positions, b);
} else throw Error('Unknown bridge operation');
