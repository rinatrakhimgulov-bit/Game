// Astra Studio A1: standalone versioned authoring contract. No game asset dependencies.
export const PARAMS=Object.freeze({
 height:[1.35,2.4,1.8],legRatio:[.43,.57,.49],shoulder:[.19,.30,.245],pelvis:[.13,.23,.175],
 chestDepth:[.085,.17,.12],waist:[.09,.20,.135],mass:[.60,1.45,1],
 armRatio:[.32,.41,.36],armBulk:[.55,1.55,1],legBulk:[.55,1.55,1],
 headRatio:[.105,.155,.13],neck:[.65,1.35,1],hand:[.8,1.25,1],foot:[.8,1.25,1],
 stance:[.10,.25,.16],armSpread:[0,.27,.12]
});
export const LABELS=Object.freeze({height:'Рост, м',legRatio:'Длина ног / рост',shoulder:'Ширина плеч / рост',pelvis:'Ширина таза / рост',chestDepth:'Глубина груди / рост',waist:'Ширина талии / рост',mass:'Масса корпуса',armRatio:'Длина рук / рост',armBulk:'Объём рук',legBulk:'Объём ног',headRatio:'Высота головы / рост',neck:'Толщина шеи',hand:'Размер кистей',foot:'Размер стоп',stance:'Ширина стойки / рост',armSpread:'Отведение рук'});
const n=(x,lo,hi,key)=>{if(!Number.isFinite(x)||x<lo||x>hi)throw Error('Недопустимый параметр '+key);return x;};
const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
export function createRecipe(){return {schema:'astra.studio.character',version:1,anatomy:Object.fromEntries(Object.entries(PARAMS).map(([k,v])=>[k,v[2]])),material:{color:'#9b8071',roughness:.72,metalness:0}};}
export function normalizeRecipe(r){
 if(r?.schema!=='astra.studio.character'||r.version!==1||!r.anatomy||!r.material)throw Error('Несовместимый recipe');
 const anatomy=Object.fromEntries(Object.entries(PARAMS).map(([k,[lo,hi]])=>[k,n(r.anatomy[k],lo,hi,k)]));
 if(!hex(r.material.color))throw Error('Некорректный цвет');
 return {schema:r.schema,version:1,anatomy,material:{color:r.material.color.toLowerCase(),roughness:n(r.material.roughness,0,1,'roughness'),metalness:n(r.material.metalness,0,1,'metalness')}};
}
