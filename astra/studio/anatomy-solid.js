// A6 native result adapter, reused by Character Studio and the common U1 API.
// No native boolean is executed in the browser; import is explicit.
import {normalizeRecipe} from './recipe.js';
import {normalizeSurfaceSettings} from './anatomy-surface.js';
import {normalizeAssemblyDetails} from './assembly.js';
export function readFusedAnatomy(data){
 if(data?.schema!=='astra.a6.result.v1'||!Array.isArray(data.segments)||data.segments.length!==3)throw Error('Неверный результат A6');
 const names=data.segments.map(m=>m.name);
 if(names.join(',')!=='skin,L_eye,R_eye')throw Error('Неверный состав A6');
 const r=data.report;
 if(r?.backend!=='manifold3d'||r.components!==1||r.boundary!==0||r.nonManifold!==0||r.orientationErrors!==0||!(r.removedInternalVolumeM3>0)||r.rigged!==false)throw Error('A6 не прошёл контроль соединения');
 for(const m of data.segments){
  if(!Array.isArray(m.positions)||!Array.isArray(m.indices)||!Array.isArray(m.uv)||m.positions.length%3||m.indices.length%3||m.positions.length<12||m.positions.length>1800000||m.indices.length<12||m.indices.length>3600000||m.uv.length!==m.positions.length/3*2||!m.positions.every(Number.isFinite)||!m.uv.every(Number.isFinite)||!m.indices.every(i=>Number.isInteger(i)&&i>=0&&i<m.positions.length/3))throw Error('Некорректная геометрия A6');
 }
 const anchors=data.anchors;
 if(!anchors||typeof anchors!=='object'||Object.values(anchors).some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))throw Error('Некорректные ориентиры A6');
 const recipe={...normalizeRecipe(data.recipe),surface:{mode:'assembled',...normalizeSurfaceSettings(data.recipe.surface)},details:normalizeAssemblyDetails(data.recipe.details)};
 return {recipe,model:{segments:data.segments,anchors,audit:r,report:r,rigged:false,welded:true,topology:'manifold-static-skin',units:'metres'}};
}
