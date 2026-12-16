import {readFileSync,writeFileSync} from 'node:fs';
import {generate} from '../studio/core/body.js';
const [src,dest]=process.argv.slice(2);
const model=generate(JSON.parse(readFileSync(src,'utf8')));
const {segments,anchors,recipe,bones,guides,muscles,audits,support,warnings,sculptReport}=model;
if(!support)throw Error('Выберите volume, anatomy или mutant');
console.log(recipe.stage,segments.map(s=>s.indices.length/3),support.center,support.margin,warnings);
if(audits.some(a=>a.boundary||a.nonManifold||a.components!==1||a.orientationErrors||a.degenerate))throw Error('Invalid source surface');
writeFileSync(dest,JSON.stringify({schema:'astra.a6.input.v1',recipe,segments:segments.map(({name,positions,indices})=>({name,positions,indices})),anchors,bones,guides,muscles,audits,support,warnings,sculptReport}),{flag:'wx'});
