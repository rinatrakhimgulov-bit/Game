// M1: reversible authored PBR factor calibration; no texture replacements or new shader passes.
// Explicit catalog material IDs. Unknown materials, eyes, hair and emissive effects are untouched.
const profiles=Object.freeze({
 skin:{dry:.65,wet:.36,dark:.07,dirt:.10},
 cloth:{dry:.90,wet:.57,dark:.30,dirt:.24},
 leather:{dry:.76,wet:.34,dark:.22,dirt:.20},
 steel:{dry:.46,wet:.23,dark:.10,dirt:.13},
 bone:{dry:.81,wet:.45,dark:.15,dirt:.16}
});
const ids=Object.freeze({
 male:'skin',female:'skin',outlaw:'skin',sentinel:'skin',sinew:'skin',
 Pants:'cloth',Shroud:'cloth',fabric:'cloth',maleshirt:'cloth',maleweave:'cloth',malevest:'cloth',
 femaleshirt:'cloth',femaleweave:'cloth',femalevest:'cloth',Rags:'cloth',RibKnit:'cloth',
 Boots:'leather',Treads:'leather',hide:'leather',maleboots:'leather',femaleboots:'leather',
 Helmet:'steel',patina:'steel',steel:'steel',FieldCleaverSteel:'steel',
 Skull:'bone',chitin:'bone'
});
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
const mix=(a,b,t)=>a+(b-a)*t;
export const materialClass=name=>Object.hasOwn(ids,name)?ids[name]:null;
export function materialFactors(name,baseline,options={}){
 const group=materialClass(name),p=profiles[group];
 if(!p||options.enabled!==true)return {...baseline,group};
 const wet=unit(options.wet),dirt=unit(options.dirt),strength=unit(options.strength??1);
 // Keep the GLTF metalness, maps and emission exactly as authored.
 const rough=mix(p.dry,p.wet,wet);
 return {group,roughness:mix(baseline.roughness,Math.max(.09,Math.min(1,rough+dirt*.12)),strength),
 metalness:baseline.metalness,colorScale:1-strength*(p.dark*wet+p.dirt*dirt*(1-.35*wet))};
}
export function createMaterialCalibration(){
 const records=new Map();let state=null;
 function restore(){
  for(const [m,b] of records){m.roughness=b.roughness;m.metalness=b.metalness;m.color.copy(b.color);}
  records.clear();state=null;
 }
 function attach(roots){
  restore();
  for(const root of roots.filter(Boolean))root.traverse(o=>{
   if(!o.isMesh)return;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m?.isMeshStandardMaterial||records.has(m)||!materialClass(m.name))continue;
    records.set(m,{roughness:m.roughness,metalness:m.metalness,color:m.color.clone()});
   }
  });
 }
 function configure(options){
  const next={enabled:options?.enabled===true,wet:unit(options?.wet),dirt:unit(options?.dirt),strength:unit(options?.strength??1)};
  const key=JSON.stringify(next);if(state===key)return;state=key;
  for(const [m,b] of records){
   const f=materialFactors(m.name,{roughness:b.roughness,metalness:b.metalness,colorScale:1},next);
   m.roughness=f.roughness;m.metalness=f.metalness;m.color.copy(b.color).multiplyScalar(f.colorScale);
  }
 }
 function stats(){
  return [...records].map(([m,b])=>({name:m.name,group:materialClass(m.name),roughness:m.roughness,metalness:m.metalness,color:m.color.getHexString(),original:{roughness:b.roughness,metalness:b.metalness,color:b.color.getHexString()},maps:{color:!!m.map,normal:!!m.normalMap,roughness:!!m.roughnessMap}}));
 }
 return {attach,restore,configure,stats};
}
