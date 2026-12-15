import {subjects,preset,slots,paintDefaults} from './character.js';
import {dimensions} from './sculpt.js';

export const ranges={
  yaw:[-180,180,1],zoom:[.6,2.4],phase:[0,1,.001],angle:[-175,175,1],elevation:[8,85,1],
  power:[0,8],edge:[0,10],env:[0,2],shadow:[0,1],exposure:[.25,2.2],
  roughness:[.05,2],metalness:[0,1],normal:[0,5],ao:[0,1.3],skinScatter:[0,1]
};
export const labels={
  zoom:'Масштаб',yaw:'Ракурс',angle:'Азимут',elevation:'Высота',key:'Основной',rim:'Контровой',
  power:'Мощность',edge:'Контур',env:'Заполнение',shadow:'Тень',exposure:'Экспозиция',
  tint:'Тон',normal:'Рельеф',roughness:'Шероховатость',metalness:'Металл',skinScatter:'Рассеивание кожи',
  map:'Альбедо',normalMap:'Нормали',roughnessMap:'Шероховатость',metalnessMap:'Металл',aoMap:'Затенение',
  ScavengerHood:'Капюшон',ScavengerMantle:'Нагрудный покров',ScavengerBelt:'Пояс',ScavengerLappets:'Лоскуты',
  Paws:'Стопы',Claws:'Когти',Digits:'Пальцы',Sinew:'Мышцы',Ribs:'Рёбра',Mandible:'Челюсть',Teeth:'Зубы',Mouth:'Ротовая полость',
  EyeSocket:'Глазницы',Iris:'Радужка',OrbitalRim:'Глазничный край',Maxilla:'Дёсны',Canines:'Клыки',
  Masseter:'Мышцы челюсти',Flexors:'Сгибатели',Knuckles:'Костяшки',Cowl:'Складки капюшона',
  scavenger_neck_sinews_0:'Сухожилия шеи',scavenger_clavicles_v1_0:'Ключицы',
  spatial_scavenger:'Кожа',scavenger_bone:'Кость',scavenger_cloth:'Ткань',scavenger_muscle:'Мышца',
  outlaw:'Кожа',female:'Кожа',default:'Снять',tacticalArmor:'Разгрузка',b214_vest:'Бронежилет',
  lightArmor:'Перевязь',aegisArmor:'Тяжёлая броня',survivor_feet:'Ботинки',survivor_legs:'Наколенники',
  survivor_hands:'Перчатки',p01_cape:'Плащ',field_cleaver:'Тесак',r10_resp:'Респиратор',survivor_head:'Шлем'
};
export const focusOptions={all:'Рост',head:'Лицо',hand_r:'Кисть',chest:'Торс'};
export function validate(data){
  function ok(t){if(!t)throw Error('Несовместимый проект S5.3');}
  const string=v=>typeof v==='string'&&v.length<100;
  const color=v=>string(v)&&/^#[0-9a-f]{6}$/i.test(v);
  function range(k,v){
    const [a,b]=ranges[k];
    ok(Number.isFinite(v)&&v>=a&&v<=b);
  }
  ok(data?.version===1&&Object.hasOwn(subjects,data.who));
  const spec=preset(data.who);
  for(const key in data)ok(Object.hasOwn(spec,key));
  const cfg={...spec,...data};
  for(const key of Object.keys(ranges))if(key in spec)range(key,cfg[key]);
  ok(string(cfg.title)&&string(cfg.clip)&&color(cfg.key)&&color(cfg.rim));
  ok(Object.hasOwn(focusOptions,cfg.focus)&&['mobile','high'].includes(cfg.quality));
  for(const [k,v] of Object.entries(cfg.equipment))ok(Object.hasOwn(slots,k)&&slots[k].includes(v));
  for(const [k,v] of Object.entries(cfg.shape)){
    ok(Object.hasOwn(dimensions[cfg.who==='scavenger'?'beast':'human'],k)&&Number.isFinite(v)&&Math.abs(v)<=1);
  }
  ok(Array.isArray(cfg.hidden)&&cfg.hidden.length<=48&&cfg.hidden.every(n=>string(n)&&n!=='Organic'));
  ok(Array.isArray(cfg.stamps)&&cfg.stamps.length<=48);
  for(const group of cfg.stamps){
    ok(Array.isArray(group)&&group.length<=2);
    for(const {c,r,d} of group){
      for(const row of [c,r,d])ok(Array.isArray(row)&&row.length===3&&row.every(Number.isFinite));
      ok(r.every(a=>a>=.01&&a<=.35)&&Math.hypot(...d)<=.05&&Math.hypot(...c)<4);
    }
  }
  for(const [key,mat] of Object.entries(cfg.materials)){
    ok(string(key)&&!Object.hasOwn(Object.prototype,key));
    for(const [k,v] of Object.entries(mat)){
      ok(Object.hasOwn(paintDefaults,k));
      if(k==='tint')ok(color(v));
      else if(k==='finish')ok(['off','textile','leather'].includes(v));
      else range(k,v);
    }
  }
  return cfg;
}
