
"use strict";
(()=>{const modules=Object.create(null);const DEVELOPER_BUILD=true;
modules.combat=(()=>{

/** Combat protocol v1. All times are integer milliseconds. */
const VERSION = 1;
const cloneState=typeof globalThis.structuredClone==='function'?x=>globalThis.structuredClone(x):x=>JSON.parse(JSON.stringify(x));
const hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const DIRECTIONS = Object.freeze(['up','center','down']);
const SIDES = Object.freeze(['hero','enemy']);
const other = side => side === 'hero' ? 'enemy' : 'hero';
function command(battleId, turn, actor, kind, direction) {
  return {version:VERSION,battleId,turn,actor,kind,...(kind==='attack'?{direction}:{})};
}

// Battle-local consumables. No persistent inventory or economy.
const EFFECTS=Object.freeze({
 food:Object.freeze({amount:15}),
 heal:Object.freeze({amount:30}),
 power:Object.freeze({multiplier:1.5}),
 guard:Object.freeze({multiplier:0.6})
});
const DEFAULT_EFFECT_RULES=Object.freeze({healAmount:30,powerMultiplier:1.5,guardMultiplier:.6,guardAttempts:1});
function effectRules(input={}){
 const rules={...DEFAULT_EFFECT_RULES,...input};
 if(!Number.isSafeInteger(rules.healAmount)||rules.healAmount<1||!Number.isFinite(rules.powerMultiplier)||rules.powerMultiplier<1||!Number.isFinite(rules.guardMultiplier)||rules.guardMultiplier<=0||rules.guardMultiplier>1||!Number.isSafeInteger(rules.guardAttempts)||rules.guardAttempts<1||rules.guardAttempts>10)throw new RangeError('Invalid effect rules');
 return {healAmount:rules.healAmount,powerMultiplier:rules.powerMultiplier,guardMultiplier:rules.guardMultiplier,guardAttempts:rules.guardAttempts};
}
function createEffects(spec={}){
 const items={};
 for(const k of Object.keys(EFFECTS)){const n=spec[k]??0;if(!Number.isSafeInteger(n)||n<0)throw new RangeError('Invalid item count');items[k]=n;}
 return {items,power:false,guard:false,guardLeft:0};
}
function canUse(f,kind){
 if(!hasOwn(EFFECTS,kind)||f.items[kind]<=0)return false;
 return (kind==='heal'||kind==='food')?f.hp<f.maxHp:!f[kind];
}
function useEffect(f,kind,rules=DEFAULT_EFFECT_RULES){
 if(!canUse(f,kind))throw new Error('Unavailable item');
 f.items[kind]--;
 if(kind==='heal'||kind==='food'){const amount=Math.min(f.maxHp-f.hp,kind==='food'?EFFECTS.food.amount:rules.healAmount);f.hp+=amount;return amount;}
 f[kind]=true;if(kind==='guard')f.guardLeft=rules.guardAttempts;return 0;
}
function attackFactor(a,d,rules=DEFAULT_EFFECT_RULES){
 const factor=d.guard?rules.guardMultiplier:1;
 // Consumed by the next attempted attack, including a miss.
 a.power=false;if(d.guard){d.guardLeft=Math.max(0,d.guardLeft-1);d.guard=d.guardLeft>0;}return factor;
}


function fighter(spec) {
  for (const key of ['hp','attack','armor','hitChance']) {
    if (!Number.isFinite(spec[key])) throw new TypeError('Invalid '+key);
  }
  if (!Number.isInteger(spec.hp)||spec.hp<1||spec.attack<=0||spec.armor<0||spec.hitChance<0||spec.hitChance>1) throw new RangeError('Invalid stats');
  return {id:spec.id,maxHp:spec.hp,hp:spec.hp,attack:spec.attack,armor:spec.armor,hitChance:spec.hitChance,combo:[],...createEffects(spec.items)};
}
function damage(attacker, defender, multiplier=1) {
  return Math.max(1,Math.round(attacker.attack*multiplier*(1-armorReduction(defender))));
}

// Equipped armor reduces damage on every successful hit. Minimum damage is one HP.
function armorReduction(defender){return Math.min(.75,Math.max(0,defender.armor/100));}
function hitProbability(state,actor,direction){const a=state.fighters[actor];return a.power?1:a.hitChance;}
// Experimental cumulative experience curve; no enemy auto-scaling.
const MAX_LEVEL=60;
const WIN_XP=25;
function xpThreshold(level){
 if(!Number.isInteger(level)||level<1||level>MAX_LEVEL)throw new RangeError('Invalid level');
 return 25*(level-1)*level;
}
function levelForXP(xp){
 if(!Number.isSafeInteger(xp)||xp<0)throw new RangeError('Invalid XP');
 let level=1;while(level<MAX_LEVEL&&xp>=xpThreshold(level+1))level++;
 return level;
}
function baseStats(level){
 if(!Number.isInteger(level)||level<1||level>MAX_LEVEL)throw new RangeError('Invalid level');
 const n=level-1;
 return {hp:100+8*n,attack:22+6*n,armor:0,hitChance:.85};
}
function progressInfo(xp){const level=levelForXP(xp);return {level,current:xp-xpThreshold(level),required:level===MAX_LEVEL?0:xpThreshold(level+1)-xpThreshold(level),max:level===MAX_LEVEL};}

// Experimental rules; not final balance. Sequence spans the actor's own turns.
function advanceCombo(history,direction,patterns) {
  const max=Math.max(1,...patterns.map(p=>p.sequence.length));
  const next=[...history,direction].slice(-max);
  const match=patterns.filter(p=>p.sequence.length<=next.length&&p.sequence.every((d,i)=>d===next[next.length-p.sequence.length+i])).sort((a,b)=>b.sequence.length-a.sequence.length)[0];
  return {history:match?[]:next,match:match??null};
}





function startBattle({id,hero,enemy,now,turnMs=30000,patterns=[],enemyPolicy='random',rules={}}) {
  if(typeof id!=='string'||!id||!Number.isSafeInteger(now)||!Number.isSafeInteger(turnMs)||turnMs<=0) throw new TypeError('Invalid battle');
  if(!patterns.every(p=>typeof p.id==='string'&&Array.isArray(p.sequence)&&p.sequence.length>=2&&p.sequence.every(d=>DIRECTIONS.includes(d))&&Number.isFinite(p.multiplier)&&p.multiplier>=1)) throw new TypeError('Invalid combo');
  if(!['random','tactical',...modules.enemyai.policies].includes(enemyPolicy))throw new TypeError('Invalid policy');
  return {version:VERSION,id,enemyPolicy,phase:0,enemyMemory:{heroDirections:[],enemyDirections:[]},charged:false,effectRules:effectRules(rules),turn:1,actor:'hero',lastAt:now,deadline:now+turnMs,turnMs,patterns:cloneState(patterns),fighters:{hero:fighter(hero),enemy:fighter(enemy)},winner:null};
}
function applyAction(state,action,now,rng=Math.random) {
  const reject=reason=>({ok:false,reason,state,events:[]});
  if(state.winner) return reject('finished');
  if(!Number.isSafeInteger(now)||now<state.lastAt) return reject('invalid_time');
  if(action?.version!==VERSION||action.battleId!==state.id||action.turn!==state.turn||action.actor!==state.actor||!SIDES.includes(action.actor)) return reject('invalid_command');
  if(!['attack','timeout','food','heal','power','guard','prepare'].includes(action.kind)||action.kind==='attack'&&!DIRECTIONS.includes(action.direction)) return reject('invalid_action');
  if(action.kind==='timeout'&&now<state.deadline) return reject('too_early');
  if(action.kind!=='timeout'&&now>=state.deadline) return reject('expired');
  if(action.kind==='prepare')return reject('invalid_prepare');
  if(!['attack','timeout','prepare'].includes(action.kind)&&!canUse(state.fighters[state.actor],action.kind))return reject('unavailable_item');
  const next=cloneState(state), actor=next.actor, target=other(actor), a=next.fighters[actor], d=next.fighters[target];
  const event={version:VERSION,battleId:state.id,turn:state.turn,actor,target,kind:action.kind,damage:0,combo:null,hit:false};
  if(action.kind==='attack'){
    const roll=rng();
    if(!Number.isFinite(roll)||roll<0||roll>=1) return reject('invalid_rng');
    const charged=actor==='enemy'&&next.charged;
    event.chargedAttack=charged;
    const probability=hitProbability(state,actor,action.direction);
    const factor=attackFactor(a,d,next.effectRules);
    if(actor==='enemy')next.charged=false;
    event.direction=action.direction;
    event.weakness=false;
    event.blocked=false;
    event.hit=roll<probability;
    if(event.hit){
      const combo=advanceCombo(a.combo,action.direction,next.patterns);
      a.combo=combo.history;
      event.combo=combo.match?.id??null;
      const multiplier=(combo.match?.multiplier??1)*factor;
      event.armorReduction=Math.max(0,damage(a,{armor:0},multiplier)-damage(a,d,multiplier));
      event.damage=Math.min(d.hp,damage(a,d,multiplier));
      d.hp-=event.damage;
    } else a.combo=[];
  } else if(action.kind==='prepare'){next.charged=true;}
  else if(action.kind==='timeout'){a.combo=[];if(actor==='enemy')next.charged=false;}
  else {event.healing=useEffect(a,action.kind,next.effectRules);a.combo=[];}
  event.effects={hero:{power:next.fighters.hero.power,guard:next.fighters.hero.guard,guardLeft:next.fighters.hero.guardLeft},enemy:{power:next.fighters.enemy.power,guard:next.fighters.enemy.guard,guardLeft:next.fighters.enemy.guardLeft}};
  if(actor==='hero'&&action.kind==='attack')next.enemyMemory.heroDirections=[...next.enemyMemory.heroDirections,action.direction].slice(-6);
  if(actor==='enemy'&&action.kind==='attack')next.enemyMemory.enemyDirections=[...(next.enemyMemory.enemyDirections??[]),action.direction].slice(-6);
  next.lastAt=now;
  if(d.hp===0) next.winner=actor;
  else {next.turn++;next.actor=target;next.deadline=now+next.turnMs;}
  event.hp={hero:next.fighters.hero.hp,enemy:next.fighters.enemy.hp};
  return {ok:true,state:next,events:[event]};
}




function chooseEnemyAction(state,rng=Math.random) {
 if(state.winner||state.actor!=='enemy') return null;
 const roll=rng();
 if(!Number.isFinite(roll)||roll<0||roll>=1) throw new RangeError('Invalid RNG');
 const cmd=(kind,dir)=>command(state.id,state.turn,'enemy',kind,dir);
 const a=state.fighters.enemy,d=state.fighters.hero,rules=state.effectRules;
 if(modules.enemyai.policies.includes(state.enemyPolicy))return modules.enemyai.choose(state,roll);

 if(state.enemyPolicy==='tactical'){
  // Prefer a finishing attempt over spending a turn on a buff.
  if(d.hp>damage(a,d,(d.guard?rules.guardMultiplier:1))){
   if(a.hp<=a.maxHp*.45&&canUse(a,'heal'))return cmd('heal');
   if(a.hp<=damage(d,a)&&canUse(a,'guard'))return cmd('guard');
   if(a.hp>a.maxHp*.65&&d.hp>d.maxHp*.55&&canUse(a,'power')&&roll<.35)return cmd('power');
  }
  // Choose the next step of an available combo, or start it.
  let best=null;
  for(const p of state.patterns)for(let n=0;n<p.sequence.length&&n<=a.combo.length;n++)if(p.sequence.slice(0,n).every((v,i)=>v===a.combo[a.combo.length-n+i])&&(!best||n>best.n))best={p,n};
  if(best&&roll<.8)return cmd('attack',best.p.sequence[best.n]);
 }
 return cmd('attack',DIRECTIONS[Math.floor(roll*DIRECTIONS.length)]);
}

// Test-only fixtures, not production progression or lore.
const hero={id:'outlaw',hp:100,attack:22,armor:0,hitChance:0.85};
const enemy={id:'sentinel',hp:100,attack:20,armor:15,hitChance:0.80};
const patterns=[{id:'crush',sequence:['up','up','down'],multiplier:1.5},{id:'break',sequence:['down','center','up','center'],multiplier:1.75},{id:'storm',sequence:['center','down','down','up','center'],multiplier:2}];
function patternsForEnemy(id){const index=BESTIARY.findIndex(e=>e.id===id);return patterns.slice(0,index<4?1:index<8?2:3);}

// Experimental loadouts for interactive lab; baseline fixtures above stay unchanged.
const labHero={...hero,items:{heal:2,power:1,guard:1}};
const labEnemy={...enemy,items:{heal:1,power:1,guard:1}};

// Candidate only: stronger effects compensate for spending a full turn.
const labRules={healAmount:30,powerMultiplier:1,guardMultiplier:.35,guardAttempts:2};


// Fixed encounter data; never scale a monster with the player.
const entry=(id,name,level,description,stats,policy,skin,reward)=>Object.freeze({id,name,level,description,stats:Object.freeze({...stats,id,items:Object.freeze({...stats.items})}),policy,skin,reward:Object.freeze(reward)});
const BESTIARY=Object.freeze([
 entry('sentinel','Искажённый',1,'Бывший человек. Беспорядочные удары.',{hp:100,attack:12,armor:5,hitChance:.75,items:{}},'instinct','sentinel',{credits:20,xp:25}),
 entry('raider','Хищник',3,'Быстрые серии коротких комбо.',{hp:170,attack:24,armor:15,hitChance:.90,items:{}},'hunter','raider',{credits:32,xp:45}),
 entry('bulwark','Колосс',5,'Медленные нисходящие удары, редко собирает комбо.',{hp:280,attack:27,armor:45,hitChance:.70,items:{}},'siege','bulwark',{credits:48,xp:75}),
 entry('reaper','Фантом',8,'Запоминает направления атак героя и подстраивает свой ритм.',{hp:365,attack:33,armor:35,hitChance:.85,items:{}},'adaptive','reaper',{credits:70,xp:120}),
 entry('scavenger','Падальщик',9,'Часто меняет направление, редко завершает серии.',{hp:400,attack:37,armor:24,hitChance:.83,items:{}},'wild','raider',{credits:80,xp:135}),
 entry('stalker','Преследователь',10,'Быстро атакует, предпочитает четырёхударные серии.',{hp:435,attack:39,armor:30,hitChance:.88,items:{}},'pursuit','reaper',{credits:90,xp:150}),
 entry('carapace','Панцирник',11,'Плотная броня, размеренные удары в центр.',{hp:480,attack:36,armor:48,hitChance:.74,items:{}},'fortress','bulwark',{credits:100,xp:165}),
 entry('ravager','Потрошитель',12,'Быстрые серии верхних и нижних ударов.',{hp:490,attack:40,armor:32,hitChance:.90,items:{}},'fury','raider',{credits:115,xp:180}),
 entry('hollow','Заражённый',13,'Циклические атаки и длинные комбинации.',{hp:550,attack:40,armor:35,hitChance:.86,items:{}},'rhythm','sentinel',{credits:130,xp:200}),
 entry('abomination','Разносчик',14,'Медленные повторяющиеся нисходящие удары.',{hp:590,attack:40,armor:42,hitChance:.80,items:{}},'brute','bulwark',{credits:145,xp:220}),
 entry('nightmare','Кошмар',15,'Подстраивает ритм и предпочитает пятиударные серии.',{hp:630,attack:42,armor:40,hitChance:.90,items:{}},'night','reaper',{credits:160,xp:240}),
 entry('herald','Предвестник',16,'Владеет всеми тремя комбо; при низком здоровье настойчивее завершает серии.',{hp:680,attack:41,armor:46,hitChance:.92,items:{}},'herald','reaper',{credits:190,xp:300}),
 entry('starved','Истощённый',20,'Бывший человек, лишённый воли. Нервные серии ударов.',{hp:720,attack:48,armor:34,hitChance:.83,items:{}},'wild','sentinel',{credits:215,xp:390}),
 entry('grainhound','Пожиратель',22,'Подземный червь. Атакует быстрыми сериями.',{hp:800,attack:54,armor:36,hitChance:.88,items:{}},'fury','raider',{credits:245,xp:440}),
 entry('huskwalker','Раздувшийся',24,'Тяжёлое порождение Голода. Мощные удары.',{hp:920,attack:58,armor:43,hitChance:.80,items:{}},'fortress','bulwark',{credits:280,xp:500}),
 entry('soulleech','Кровопийца',26,'Крылатый демон. Меняет ритм ударов.',{hp:1010,attack:55,armor:40,hitChance:.89,items:{}},'adaptive','reaper',{credits:320,xp:560}),
 entry('faminekeeper','Хранитель жатвы',28,'Страж последнего зернохранилища. Длинные серии атак.',{hp:1090,attack:58,armor:46,hitChance:.88,items:{}},'night','bulwark',{credits:365,xp:640}),
 entry("dustwalker","Пыльник",20,"Бродит в пыльных бурях.",{hp:750,attack:49,armor:32,hitChance:0.85,items:{}},"wild","sentinel",{credits:320,xp:540}),
 entry("carrionmaw","Костегрыз",21,"Хищник мёртвых полей. Быстрые атаки с земли.",{hp:775,attack:52,armor:34,hitChance:0.86,items:{}},"hunter","raider",{credits:353,xp:595}),
 entry("withered","Сборщик",23,"Истощённый жнец с крюком. Чередует длинные серии.",{hp:850,attack:55,armor:39,hitChance:0.84,items:{}},"rhythm","sentinel",{credits:423,xp:714}),
 entry("locust","Паразит",25,"Хитиновая тварь. Непредсказуемые выпады.",{hp:960,attack:57,armor:38,hitChance:0.89,items:{}},"fury","raider",{credits:500,xp:844}),
 entry("emptypriest","Жрец пустоты",27,"Меняет ритм ударов.",{hp:1050,attack:57,armor:43,hitChance:0.88,items:{}},"adaptive","reaper",{credits:583,xp:984}),
 entry("hungerknight","Рыцарь голода",28,"Тяжёлые серии ударов.",{hp:1130,attack:60,armor:47,hitChance:0.87,items:{}},"night","bulwark",{credits:627,xp:1058}),
 entry('famine','Голод',29,'Первый всадник. Меняет ритм и завершает сложные комбинации.',{hp:1180,attack:61,armor:46,hitChance:.92,items:{}},'herald','reaper',{credits:480,xp:850}),
 entry('mourner','Безмолвный',30,'Силуэт, оставшийся среди опустевших домов.',{hp:1250,attack:68,armor:43,hitChance:0.86,items:{}},'wild','sentinel',{credits:550,xp:950}),
 entry('gravehound','Могильный гончий',32,'Преследует живых в тумане, атакует сериями.',{hp:1390,attack:75,armor:45,hitChance:0.9,items:{}},'fury','raider',{credits:620,xp:1100}),
 entry('ossuary','Костяной страж',34,'Бронированная оболочка у входа в некрополь.',{hp:1530,attack:78,armor:50,hitChance:0.8,items:{}},'fortress','bulwark',{credits:710,xp:1250}),
 entry('veil','Плакальщик',36,'Парящий демон, меняющий ритм ударов.',{hp:1640,attack:80,armor:46,hitChance:0.9,items:{}},'adaptive','reaper',{credits:820,xp:1450}),
 entry('gravekeeper','Хранитель праха',38,'Страж последнего рубежа, владеет длинными комбо.',{hp:1780,attack:82,armor:52,hitChance:0.89,items:{}},'night','bulwark',{credits:950,xp:1650}),
 entry("mistwalker","Туманный странник",30,"Возникает из тумана.",{hp:1300,attack:69,armor:42,hitChance:0.86,items:{}},"wild","sentinel",{credits:720,xp:1215}),
 entry("bonegnawer","Костегрыз",31,"Короткие стремительные серии.",{hp:1350,attack:73,armor:43,hitChance:0.88,items:{}},"hunter","raider",{credits:769,xp:1297}),
 entry("cryptguard","Страж склепа",33,"Тяжёлая костяная броня.",{hp:1460,attack:76,armor:48,hitChance:0.81,items:{}},"fortress","bulwark",{credits:871,xp:1470}),
 entry("ashenveil","Пепельная тень",35,"Смена направления атак.",{hp:1580,attack:79,armor:45,hitChance:0.9,items:{}},"adaptive","reaper",{credits:980,xp:1654}),
 entry("bellkeeper","Звонарь",37,"Медленный боевой ритм.",{hp:1710,attack:81,armor:49,hitChance:0.86,items:{}},"rhythm","bulwark",{credits:1095,xp:1848}),
 entry("deathknight","Рыцарь праха",38,"Длинные боевые серии.",{hp:1840,attack:83,armor:53,hitChance:0.9,items:{}},"night","bulwark",{credits:1155,xp:1949}),
 entry('death','Смерть',39,'Второй всадник. Меняет тактику, завершает длинные серии.',{hp:1950,attack:84,armor:52,hitChance:0.93,items:{}},'herald','reaper',{credits:1250,xp:2200}),
 entry("deserter","Дезертир",40,"Непредсказуемые атаки.",{hp:1960,attack:85,armor:49,hitChance:0.85,items:{}},"wild","sentinel",{credits:1280,xp:2160}),
 entry("warhound","Огненный зверь",40,"Быстрые серии ударов.",{hp:1660,attack:86,armor:51,hitChance:0.89,items:{}},"hunter","raider",{credits:1280,xp:2160}),
 entry("ironrecruit","Железный рекрут",41,"Бронированный противник.",{hp:2030,attack:82,armor:53,hitChance:0.82,items:{}},"fortress","bulwark",{credits:1345,xp:2269}),
 entry("firebrand","Адская гончая",42,"Агрессивные выпады.",{hp:1980,attack:88,armor:49,hitChance:0.9,items:{}},"fury","reaper",{credits:1411,xp:2381}),
 entry("trenchstalker","Окопный охотник",43,"Длинные серии атак.",{hp:2010,attack:89,armor:51,hitChance:0.85,items:{}},"pursuit","raider",{credits:1479,xp:2496}),
 entry("shrapnel","Осколочник",44,"Циклические атаки.",{hp:2040,attack:90,armor:53,hitChance:0.89,items:{}},"rhythm","sentinel",{credits:1549,xp:2614}),
 entry("siegebeast","Разрушитель",44,"Тяжёлые нисходящие удары.",{hp:2760,attack:85,armor:49,hitChance:0.82,items:{}},"siege","bulwark",{credits:1549,xp:2614}),
 entry("bloodmarshal","Палач",45,"Меняет тактику по ходу боя.",{hp:2300,attack:91,armor:51,hitChance:0.9,items:{}},"adaptive","reaper",{credits:1620,xp:2734}),
 entry("ironlegion","Легионер",46,"Бронированный противник.",{hp:2760,attack:87,armor:53,hitChance:0.85,items:{}},"fortress","bulwark",{credits:1693,xp:2857}),
 entry("warbrute","Берсерк",47,"Массивные удары.",{hp:2920,attack:93,armor:49,hitChance:0.89,items:{}},"brute","bulwark",{credits:1767,xp:2982}),
 entry("warstandard","Знаменосец",48,"Предпочитает длинные комбинации.",{hp:3080,attack:94,armor:51,hitChance:0.82,items:{}},"night","reaper",{credits:1843,xp:3110}),
 entry("war","Война",49,"Всадник Апокалипсиса. Владеет всеми комбинациями.",{hp:2680,attack:95,armor:57,hitChance:0.93,items:{}},"herald","reaper",{credits:1921,xp:3241}),
 entry("thrall","Подчинённый",50,"Непредсказуемые атаки.",{hp:2800,attack:98,armor:54,hitChance:0.85,items:{}},"wild","sentinel",{credits:2000,xp:3375}),
 entry("crownfang","Гончий короны",50,"Быстрые серии ударов.",{hp:2460,attack:99,armor:56,hitChance:0.89,items:{}},"hunter","raider",{credits:2000,xp:3375}),
 entry("oathkeeper","Хранитель клятвы",51,"Бронированный противник.",{hp:2830,attack:95,armor:58,hitChance:0.82,items:{}},"fortress","bulwark",{credits:2081,xp:3511}),
 entry("echo","Покорительница",52,"Меняет тактику по ходу боя.",{hp:3020,attack:101,armor:54,hitChance:0.9,items:{}},"adaptive","reaper",{credits:2163,xp:3650}),
 entry("chainwalker","Цепник",53,"Циклические атаки.",{hp:3090,attack:102,armor:56,hitChance:0.85,items:{}},"rhythm","sentinel",{credits:2247,xp:3792}),
 entry("dominion","Контролёр",54,"Тяжёлые нисходящие удары.",{hp:3300,attack:98,armor:58,hitChance:0.89,items:{}},"siege","bulwark",{credits:2333,xp:3937}),
 entry("crownshade","Культист воли",54,"Длинные серии атак.",{hp:3520,attack:103,armor:54,hitChance:0.82,items:{}},"pursuit","reaper",{credits:2333,xp:3937}),
 entry("voidhound","Гончая бездны",55,"Агрессивные выпады.",{hp:3020,attack:104,armor:56,hitChance:0.9,items:{}},"fury","raider",{credits:2420,xp:4084}),
 entry("whiteguard","Архонт",56,"Бронированный противник.",{hp:3830,attack:100,armor:58,hitChance:0.85,items:{}},"fortress","bulwark",{credits:2509,xp:4234}),
 entry("judicator","Инквизитор",57,"Меняет тактику по ходу боя.",{hp:3760,attack:106,armor:54,hitChance:0.89,items:{}},"adaptive","reaper",{credits:2599,xp:4386}),
 entry("regent","Наместник",58,"Предпочитает длинные комбинации.",{hp:4330,attack:107,armor:56,hitChance:0.82,items:{}},"night","bulwark",{credits:2691,xp:4541}),
 entry("conquest","Завоевание",59,"Всадник Апокалипсиса. Владеет всеми комбинациями.",{hp:3690,attack:108,armor:62,hitChance:0.93,items:{}},"herald","reaper",{credits:2785,xp:4699})
]);
const CHAPTER_PLAN=Object.freeze([{id:1,name:'Убежище',boss:'herald'},{id:2,name:'Голод',boss:'famine',status:'prototype'},{id:3,name:'Смерть',boss:'death',status:'prototype'},{id:4,name:'Война',boss:'war'},{id:5,name:'Завоевание',boss:'conquest'}]);
function checkedRoll(rng){
 if(typeof rng!=='function')throw new TypeError('RNG required');
 const value=rng();
 if(!Number.isFinite(value)||value<0||value>=1)throw new RangeError('RNG must return [0,1)');
 return value;
}

// Stable location catalog shared by UI, encounter validation and settlement.
const ZONES=Object.freeze([
 Object.freeze({id:'street',name:'Разбитая улица',risk:'Низкая опасность',hint:'Знакомые руины. Обычная награда за победу.',enemies:Object.freeze(['sentinel','raider','bulwark','scavenger','stalker','ravager','hollow']),art:'city',medChance:0}),
 Object.freeze({id:'clinic',name:'Разрушенная клиника',risk:'Средняя опасность',hint:'В палатах остались припасы. 25% шанс найти аптечку после победы.',enemies:Object.freeze(['sentinel','bulwark','reaper','scavenger','carapace','abomination','nightmare']),art:'clinic',medChance:.25}),
 Object.freeze({id:'tunnel',name:'Подземный переход',risk:'Высокая опасность',hint:'В темноте слышны странные звуки. Опасные враги, повышенные базовые награды за их победу.',enemies:Object.freeze(['raider','reaper','stalker','carapace','ravager','hollow','abomination','nightmare','herald']),art:'tunnel',medChance:0}),
 Object.freeze({id:'deadfields',name:'Мёртвые поля',risk:'Высокая опасность',hint:'Земля больше не даёт урожая.',enemies:Object.freeze(['starved','grainhound','huskwalker','soulleech',"dustwalker","carrionmaw","withered"]),art:'city',medChance:0}),
 Object.freeze({id:'grainvault',name:'Последнее зернохранилище',risk:'Крайняя опасность',hint:'Здесь исчезают последние припасы.',enemies:Object.freeze(['huskwalker','soulleech','faminekeeper','famine',"locust","emptypriest","hungerknight"]),art:'city',medChance:0}),
 Object.freeze({id:'silentcity',name:'Безмолвный город',risk:'Высокая опасность',hint:'В тумане исчезают даже звуки.',enemies:Object.freeze(['mourner','gravehound','ossuary','veil',"mistwalker","bonegnawer","cryptguard"]),art:'city',medChance:0}),
 Object.freeze({id:'necropolis',name:'Некрополь',risk:'Крайняя опасность',hint:'Последний путь к всаднику.',enemies:Object.freeze(['ossuary','veil','gravekeeper','death',"ashenveil","bellkeeper","deathknight"]),art:'city',medChance:0}),
 Object.freeze({id:"frontline",name:"Выжженный фронт",risk:'Крайняя опасность',hint:'Владения всадника.',enemies:Object.freeze(["deserter","warhound","ironrecruit","firebrand","trenchstalker","shrapnel","siegebeast","bloodmarshal"]),art:'city',medChance:0}),
 Object.freeze({id:"arsenal",name:"Мёртвый арсенал",risk:'Крайняя опасность',hint:'Владения всадника.',enemies:Object.freeze(["shrapnel","siegebeast","bloodmarshal","ironlegion","warbrute","warstandard","war"]),art:'city',medChance:0}),
 Object.freeze({id:"occupied",name:"Захваченный город",risk:'Крайняя опасность',hint:'Владения всадника.',enemies:Object.freeze(["thrall","crownfang","oathkeeper","echo","chainwalker","dominion","crownshade","voidhound"]),art:'city',medChance:0}),
 Object.freeze({id:"citadel",name:"Белая цитадель",risk:'Крайняя опасность',hint:'Владения всадника.',enemies:Object.freeze(["dominion","crownshade","voidhound","whiteguard","judicator","regent","conquest"]),art:'city',medChance:0})
]);
function zoneById(id){return ZONES.find(z=>z.id===id)??null;}
// Arena opponents have no level gate. Only the scenery is randomly chosen.
function zonesForEnemy(enemy){return ZONES.filter(z=>z.enemies.includes(enemy));}
function zoneAllows(_p,id,enemy){return !!zoneById(id)?.enemies.includes(enemy);}
function randomArenaZone(enemy,rng=Math.random){const pool=zonesForEnemy(enemy);if(!pool.length)return null;return pool[Math.floor(checkedRoll(rng)*pool.length)];}
// New tactical rules, independent of rendering and persistent economy.
function weakDirection(_state){return null;}
function directionFactor(_state,_direction){return 1;}
function enemyById(id){return BESTIARY.find(e=>e.id===id)??null;}
function emptyKills(){return Object.fromEntries(BESTIARY.map(e=>[e.id,0]));}
// All opponents are available from the beginning. Levels are guidance, not gates.
const CHAPTER_IDS=Object.freeze(Array.from({length:5},(_,i)=>Object.freeze(BESTIARY.slice(i*12,(i+1)*12).map(e=>e.id))));
function enemyChapter(id){return CHAPTER_IDS.findIndex(ids=>ids.includes(id))+1;}
function chapterComplete(p,id){const ids=CHAPTER_IDS[id-1]||[];return ids.length>0&&ids.every(k=>(p.kills?.[k]||0)>0);}
function enemyUnlocked(p,id){const chapter=enemyChapter(id);return chapter>0&&(DEVELOPER_BUILD||chapter===1||(p.level>=10*chapter&&Array.from({length:chapter-1},(_,i)=>i+1).every(n=>chapterComplete(p,n))));}

// Translate a gesture to one direction, without calculating damage.
function swipeDirection(dx,dy,minimum=24){
 if(Math.max(Math.abs(dx),Math.abs(dy))<minimum)return null;
 return Math.abs(dx)>=Math.abs(dy)?'center':dy<0?'up':'down';
}

return { VERSION, cloneState, hasOwn, DIRECTIONS, SIDES, other, command, EFFECTS, DEFAULT_EFFECT_RULES, effectRules, createEffects, canUse, useEffect, attackFactor, fighter, damage, armorReduction, hitProbability, MAX_LEVEL, WIN_XP, xpThreshold, levelForXP, baseStats, progressInfo, advanceCombo, startBattle, applyAction, chooseEnemyAction, hero, enemy, patterns, patternsForEnemy, labHero, labEnemy, labRules, entry, BESTIARY, checkedRoll, ZONES, zoneById, zonesForEnemy, zoneAllows, randomArenaZone, weakDirection, directionFactor, enemyById, emptyKills, enemyUnlocked, enemyChapter, chapterComplete, swipeDirection };

})();
// Battle-local tactical policy. No access to profile, input events, future rolls or renderer.
modules.enemyai=(()=>{
 // B04: battle-local finite-history attack selection. No hidden stat modifiers.
 const dirs=modules.combat.DIRECTIONS;
 const profiles=Object.freeze({
  instinct:{weights:[3,3,3],follow:.04,starts:.08,prefer:[1,0,0],repeat:1,delay:480},
  hunter:{weights:[4,3,2],follow:.75,starts:.62,prefer:[1,0,0],repeat:1.15,delay:220},
  siege:{weights:[1,2,7],follow:.46,starts:.24,prefer:[1,0,0],repeat:1.6,delay:720},
  adaptive:{weights:[3,3,3],follow:.78,starts:.62,prefer:[1,0,0],repeat:.65,delay:390,mirror:true},
  wild:{weights:[3,4,3],follow:.32,starts:.28,prefer:[1,1,0],repeat:.55,delay:260},
  pursuit:{weights:[2,5,3],follow:.83,starts:.65,prefer:[.15,2.4,0],repeat:.8,delay:180},
  fortress:{weights:[1,6,3],follow:.55,starts:.38,prefer:[.45,1,0],repeat:1.4,delay:800},
  fury:{weights:[5,2,5],follow:.85,starts:.71,prefer:[1,.5,0],repeat:1.25,delay:140},
  rhythm:{weights:[3,3,3],follow:.76,starts:.62,prefer:[.12,.35,2.8],repeat:.22,delay:510,cycle:true},
  brute:{weights:[1,2,8],follow:.42,starts:.26,prefer:[1,.4,.15],repeat:1.75,delay:850},
  night:{weights:[2,5,3],follow:.88,starts:.76,prefer:[.10,.25,4],repeat:.8,delay:310,mirror:true},
  herald:{weights:[3,4,3],follow:.94,starts:.88,prefer:[.65,.85,1],repeat:.85,delay:450,boss:true}
 });
 const policies=Object.freeze(Object.keys(profiles));
 function prefix(history,p){for(let n=Math.min(history.length,p.sequence.length-1);n>0;n--)if(p.sequence.slice(0,n).every((v,i)=>v===history[history.length-n+i]))return n;return 0;}
 function pick(weights,roll){let r=roll*weights.reduce((a,b)=>a+b,0);for(let i=0;i<weights.length;i++){r-=weights[i];if(r<0)return i;}return weights.length-1;}
 function comboCandidate(history,patterns,preferred){
  const options=patterns.map(p=>{const n=prefix(history,p);return {dir:p.sequence[n],n,complete:n===p.sequence.length-1,multiplier:n===p.sequence.length-1?p.multiplier:1,score:n*10+(p.id===preferred?2:0)+(n===p.sequence.length-1?100:0)};});
  return options.sort((a,b)=>b.score-a.score)[0]??null;
 }
 function choose(state,roll){
  const C=modules.combat,a=state.fighters.enemy,d=state.fighters.hero,r=state.effectRules,p=profiles[state.enemyPolicy];
  const cmd=dir=>C.command(state.id,state.turn,'enemy','attack',dir);
  const history=state.enemyMemory.enemyDirections??[],last=history.at(-1),factor=d.guard?r.guardMultiplier:1;
  const options=state.patterns.map((pattern,i)=>({pattern,n:prefix(a.combo,pattern),weight:p.prefer[i]??0}));
  const damageFor=dir=>C.damage(a,d,(C.advanceCombo(a.combo,dir,state.patterns).match?.multiplier??1)*factor);
  const weights=p.weights.slice();
  if(last)weights[dirs.indexOf(last)]*=p.repeat;
  if(p.cycle&&last)weights[(dirs.indexOf(last)+1)%3]*=3;
  if(p.mirror){const recent=state.enemyMemory.heroDirections.slice(-3);if(recent.length)for(const dir of recent)weights[dirs.indexOf(dir)]*=1.35;}
  // Every direction has the same ordinary hit chance and ordinary damage.
  const finish=dirs.filter(dir=>damageFor(dir)>=d.hp);
  if(finish.length===dirs.length)return cmd(dirs[pick(weights,roll)]);
  if(finish.length)return cmd(finish[pick(finish.map(dir=>weights[dirs.indexOf(dir)]),roll)]);
  const complete=options.filter(o=>o.n===o.pattern.sequence.length-1).sort((a,b)=>b.pattern.multiplier-a.pattern.multiplier)[0];
  // Prefer finishing a built combo, with less disciplined enemies sometimes breaking it.
  const follow=options.filter(o=>o.n>0&&o.weight>0);
  let chance=follow.length?p.follow:p.starts;
  if(p.boss&&a.hp/a.maxHp<=.35)chance=Math.min(.98,chance+.04);
  if(complete&&roll<chance)return cmd(complete.pattern.sequence[complete.n]);
  const candidates=follow.length?follow:options.filter(o=>o.weight>0);
  if(candidates.length&&roll<chance){
   // Choose the preferred available chain; longer existing prefixes are cheaper to complete.
   const scores=candidates.map(o=>o.weight*(1+o.n*o.n*3)/(1+o.pattern.sequence.length-o.n));
   const o=candidates[pick(scores,roll/chance)];return cmd(o.pattern.sequence[o.n]);
  }
  return cmd(dirs[pick(weights,(roll>=chance&&chance<1)?(roll-chance)/(1-chance):roll)]);
 }
 function delay(state){return profiles[state.enemyPolicy]?.delay??400;}
 return Object.freeze({policies,profiles,comboCandidate,choose,delay});
})();

modules.art=(()=>{
const { ZONES, zoneById } = modules.combat;
// Original vector test rigs; replaceable artwork, shared joints and visual slots.
const ns='http://www.w3.org/2000/svg';
function svg(tag,attrs={},parent){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(parent)parent.append(e);return e;}
const path=(p,d,fill,stroke='#0c131d',width=2)=>svg('path',{d,fill,stroke,'stroke-width':width,'stroke-linejoin':'round','stroke-linecap':'round'},p);
const rect=(p,x,y,w,h,fill,rx=2)=>svg('rect',{x,y,width:w,height:h,fill,rx},p);
const circle=(p,cx,cy,r,fill)=>svg('circle',{cx,cy,r,fill},p);
// Visual identity 0.5: original illustrated surfaces on the existing animation joints.
const VISUAL_ASSETS={city:"assets/legacy/01883ea9dde56629ea71.webp",shelter:"assets/legacy/00df3019854c61280931.webp"};
let artSerial=0;
;
VISUAL_ASSETS.clinic="assets/legacy/f61fca558849a4d762e8.svg";
VISUAL_ASSETS.tunnel="assets/legacy/916082cafead5fc7a13d.svg";
function artImage(host,key,w,h){return svg('image',{href:VISUAL_ASSETS[key],width:w,height:h,preserveAspectRatio:'xMidYMid slice'},host);}
function paintIdentity(root,joints,slots,kind,skinName,sex){
 const hero=kind!=='sentinel',female=hero&&sex==='female',id='art'+(++artSerial);
 // Remove previous visual layers but never the nested animation joints.
 for(const [name,j] of Object.entries(joints)){
  if(!['backLeg','frontLeg','backLegShin','frontLegShin','backArm','frontArm','backFore','frontFore'].includes(name))continue;
  for(const child of [...j.g.children])if(!Object.values(joints).some(v=>v.g===child))child.remove();
 }
 for(const slot of Object.values(slots))slot.replaceChildren();
 const old=root.querySelector(':scope > defs[data-art]');if(old)old.remove();
 const defs=svg('defs',{'data-art':1});root.prepend(defs);
 const palette=hero?{base:'#827966',dark:'#393b32',light:'#b3a68a',skin:female?'#b49a7e':'#a98e72',edge:'#b1a184'}:({sentinel:{base:'#726f55',dark:'#292e25',light:'#a39c77',skin:'#9b9279',edge:'#ac9475'},raider:{base:'#716559',dark:'#302c29',light:'#ac9a7d',skin:'#9b8270',edge:'#d0b694'},bulwark:{base:'#6b6656',dark:'#292b27',light:'#b2aa90',skin:'#766b58',edge:'#c1b6a0'},reaper:{base:'#535d5b',dark:'#1d2728',light:'#81928c',skin:'#a4ada2',edge:'#a8b7b0'}}[skinName]||{base:'#726f55',dark:'#292e25',light:'#a39c77',skin:'#9b9279',edge:'#ac9475'});
 const grad=(key,colors)=>{let g=svg('linearGradient',{id:id+key,x1:'0%',y1:'0%',x2:'100%',y2:'60%'},defs);colors.forEach((c,i)=>svg('stop',{offset:(i/(colors.length-1)*100)+'%','stop-color':c},g));return 'url(#'+id+key+')';};
 const cloth=grad('cloth',[palette.light,palette.base,palette.dark]),skin=grad('skin',['#d2b99b',palette.skin,palette.dark]),bone=grad('bone',[palette.edge,palette.base,palette.dark]),metal=grad('metal',['#d0c8ab','#77796e','#343a36']);
 const ink='#20231f';const P=(g,d,f,st=ink,w=1.5)=>path(g,d,f,st,w);const line=(g,d,c,w=1)=>P(g,d,'none',c,w);
 const surface=n=>{const g=svg('g');joints[n].g.prepend(g);return g;};
 for(const side of ['back','front']){
  const leg=surface(side+'Leg'),shin=surface(side+'LegShin'),arm=surface(side+'Arm'),fore=surface(side+'Fore');
  if(hero){
   P(leg,'M-13 -6Q0 -11 14 -5L12 16 8 38 0 46 -12 40 -16 17Z',cloth);P(leg,'M-12 8L1 4 5 21 -10 26Z',palette.dark);line(leg,'M-11 5L-9 24M7 8L8 30 -1 40',palette.light,1.3);P(leg,'M-12 27L9 25 10 39 -10 40Z','#46483e');line(leg,'M-9 31L8 30','#9c957d');
   P(shin,'M-11 -5L11 -5 10 27 16 34 27 40 27 47 -14 47 -15 34Z',cloth);P(shin,'M-13 25L10 24 16 34 27 40 26 47 -14 47Z','#343a35');line(shin,'M-12 42H25M-8 29L9 30M-9 34L14 35','#8a8775',1.8);P(shin,'M-9 1L8 0 6 22 -6 24Z',metal);line(shin,'M-5 5L-4 17','#c2b9a2');
   P(arm,'M-12 -7Q3 -12 14 -5L16 10 8 29 -10 34 -15 16Z',cloth);P(arm,'M-13 -3L13 -4 15 9 -9 14Z',bone);line(arm,'M-9 16L7 12M-8 24L5 20',palette.dark,1.8);
   P(fore,'M-11 -5L11 -4 13 13 7 28 -9 29 -12 11Z',skin);P(fore,'M-11 2L10 1 11 15 -9 19Z',cloth);for(let y of [5,10,15])line(fore,`M-8 ${y+3}L9 ${y}`,'#b1a28a',1.3);P(fore,'M-8 20L8 19 10 29 4 35 -7 33 -11 27Z','#383a30');line(fore,'M-3 23L-2 30M3 22L5 30','#928772');
  }else if(skinName==='bulwark'){
   P(leg,'M-20 -9L19 -11 27 16 14 42 -15 45 -24 19Z',bone);P(leg,'M-17 -2L8 -8 19 10 4 31 -15 25Z',metal);line(leg,'M-13 6L5 9 -1 22','#302e28',2);
   P(shin,'M-17 -7L16 -9 22 17 13 33 32 41 29 49 -20 48 -22 27Z',bone);P(shin,'M-13 2L11 -1 17 15 0 34 -12 19Z',metal);
   P(arm,'M-22 -10L6 -16 25 -2 23 19 10 33 -17 32 -26 9Z',bone);P(arm,'M-17 -4L3 -11 17 3 10 18 -15 22Z',metal);
   P(fore,'M-17 -8L17 -10 23 15 17 31 7 42 -12 39 -22 24Z',bone);P(fore,'M-15 17L18 15 19 28 9 40 -13 38Z',metal);line(fore,'M-6 28L-7 37M4 26L4 38M12 24L12 34','#37372f',2);
  }else if(skinName==='reaper'){
   P(leg,'M-10 -8L12 -7 9 19 1 43 -5 35 -13 12Z',cloth);P(shin,'M-8 -7L9 -7 3 22 17 51 -2 38 -9 23Z',cloth);P(arm,'M-10 -9L12 -10 9 17 0 34 -9 23Z',cloth);P(fore,'M-7 -7L9 -9 4 19 13 36 7 51 3 32 -3 48 -5 30 -13 40 -9 16Z',bone);line(fore,'M0 -3L0 23',palette.edge,1.3);
  }else{
   const hunt=skinName==='raider',w=hunt?10:13;
   P(leg,`M${-w} -7L${w} -9 ${w+5} 12 4 43 -10 40 ${-w-4} 14Z`,skin);line(leg,'M-8 2L1 13 -4 32',palette.dark,3);P(shin,`M-10 -6L11 -7 7 21 21 38 26 45 14 43 9 49 1 44 -12 45 -15 26Z`,skin);line(shin,'M-5 4L-1 24 10 38',palette.dark,2);P(arm,`M-12 -7L14 -9 18 12 7 32 -12 33 -15 11Z`,skin);line(arm,'M-8 0L6 10 -3 27',palette.dark,2.4);P(fore,`M-11 -7L13 -6 9 17 14 25 18 42 8 33 4 48 -1 34 -7 44 -9 30 -16 38 -12 17Z`,skin);line(fore,'M-6 -1L0 20 -4 28',palette.dark,2);
   if(!hunt){P(leg,'M-13 -6L13 -5 11 14 0 23 -4 12 -12 21Z',cloth);P(arm,'M-13 -5L15 -7 13 9 6 15 -4 10 -10 19Z',cloth);}
  }
 }
 const a=slots.armor,h=slots.head,b=slots.cape,w=slots.weapon;
 if(hero){
  P(b,'M-18 -9L8 -6 12 11 7 45 -17 48 -29 30 -28 6Z',cloth);P(b,'M-24 0L1 -3 7 11 1 24 -22 27Z',palette.dark);line(b,'M-20 1L-18 25M-8 -3L-6 24','#b7ab8e',2);P(b,'M-20 30L3 27 5 40 -16 44Z','#56584a');
  P(a,'M-28 -62L-12 -71 10 -72 29 -60 30 -42 20 -18 13 3 -14 3 -23 -17 -31 -43Z',cloth);P(a,'M-18 -66L-7 -56 -2 -32 -11 -10 -23 -16 -26 -45Z',palette.dark);P(a,'M10 -67L22 -59 26 -41 17 -16 4 -12 8 -35Z',bone);line(a,'M-6 -65L-2 -18M-23 -40L-18 -20M19 -49L14 -26',palette.light,1.5);P(a,'M-22 -61L-6 -67 17 -21 10 -15 -10 -50Z','#39392f');line(a,'M-18 -61L13 -20','#a49a80',1.1);P(a,'M-22 -17L21 -17 20 -7 -20 -6Z','#33362c');rect(a,-5,-19,10,12,'#b6ad91',1);P(a,'M-21 -31L-8 -30 -8 -18 -21 -19Z','#79765c');line(a,'M-18 -28H-11','#bcb398');P(a,'M15 -36L26 -34 22 -19 13 -21Z','#4a4b3b');
  if(skinName==='heavy'){P(a,'M-34 -66L-19 -76 -7 -56 -20 -42 -37 -46Z',bone);P(a,'M18 -75L36 -64 39 -44 20 -43 8 -56Z',bone);P(a,'M-21 -56L21 -56 23 -31 10 -23 -11 -23 -23 -33Z','#5a5a43');for(let i=0;i<3;i++){line(a,`M-17 ${-49+i*7}H17`,'#b3a78a',1.5);line(a,`M-15 ${-46+i*7}H15`,'#33382f',1.3);}}
   if(skinName==='aegis'){P(a,'M-40 -69L-21 -81 -5 -64 -10 -43 -35 -39 -43 -53Z',metal);P(a,'M21 -81L40 -69 43 -53 35 -39 10 -43 5 -64Z',metal);P(a,'M-24 -60L-13 -69 13 -69 24 -60 25 -31 13 -19 -13 -19 -25 -31Z','#3c4640');P(a,'M-19 -58L-3 -65 -3 -28 -18 -34Z',metal);P(a,'M3 -65L19 -58 18 -34 3 -28Z',metal);P(a,'M-17 -23L17 -23 15 -8 -15 -8Z','#676e60');line(a,'M-12 -19H12M-12 -14H12','#babda8',1.7);for(const x of [-19,19]){circle(a,x,-55,2,'#d4c8a9');circle(a,x,-35,2,'#d4c8a9');}}
  if(female)a.setAttribute('transform','scale(.91 1)');else a.removeAttribute('transform');
  // Human faces, not masks. Hair, jaw and scarf are separate shapes.
  if(female){P(h,'M-16 -23Q-26 -34 -13 -39L4 -39 18 -29 22 -13 17 4 9 17 -10 20 -20 7Z','#332e28');P(h,'M-16 -17Q-14 -29 3 -30L15 -23 20 -7 15 -2 17 3 11 4 9 14 0 18 -10 10 -16 -2Z',skin);P(h,'M-19 -21L-15 -34 -1 -39 13 -31 19 -21 7 -26 -5 -22 -12 -12 -16 5 -23 -4Z','#4d3e31');P(h,'M-20 -24L-30 -21 -34 -6 -29 7 -21 1 -18 -8Z','#3c342b');line(h,'M-14 -30L-6 -34 7 -31M-26 -17L-29 -6','#8c7557',1.4);line(h,'M1 -10L12 -13','#372d25',2.2);P(h,'M2 -8L12 -9 8 -5Z','#dad4b5','#4a392f',.7);circle(h,8,-7,1.3,'#333b32');line(h,'M13 -7L18 -2 12 0M5 8L12 7','#735445',1.3);line(h,'M-5 -3L0 4','#8d5748',1.5);P(h,'M-17 8L-5 17 12 11 15 18 2 24 -15 22Z','#77634f');}
  else{P(h,'M-19 -20L-13 -32 1 -35 15 -28 21 -11 17 -5 23 0 15 3 13 12 4 18 -10 14 -18 3Z',skin);P(h,'M-20 -18L-21 -28 -12 -36 -3 -34 5 -39 15 -31 21 -20 12 -24 5 -26 -7 -22 -14 -11 -18 -4Z','#3e352c');line(h,'M-14 -30L-8 -32 2 -29M2 -34L13 -29','#8a7358',1.6);P(h,'M-16 0L-8 8 3 9 13 3 13 12 4 19 -10 14 -17 6Z','#504538');line(h,'M2 -10L14 -13','#342c25',2.7);P(h,'M2 -8L13 -9 9 -5Z','#e0d9b8','#4b3b2e',.7);circle(h,9,-7,1.6,'#3b463c');line(h,'M13 -7L20 -1 13 1M5 7L13 6','#684d3f',1.5);line(h,'M-7 -10L-2 2 -4 5','#9d6653',1.4);P(h,'M-17 10L0 18 15 11 15 19 1 24 -18 21Z','#5d5e49');}
  P(w,'M-6 -12L7 -12 8 17 -7 18Z','#55483a');for(let y=-6;y<15;y+=5)line(w,`M-5 ${y}L5 ${y-3}`,'#b4a07e');P(w,'M-6 -12L-11 -72 -5 -93 7 -99 12 -84 7 -12Z',metal);line(w,'M-5 -88L-4 -21','#ddd7bf',1.8);rect(w,-13,-13,26,5,'#746b51');
 }else if(skinName==='bulwark'){
  P(a,'M-46 -60L-36 -76 -17 -78 -10 -69 12 -70 30 -81 48 -65 51 -39 33 -17 15 4 -16 5 -35 -16 -50 -38Z',cloth);for(const k of [-1,1]){P(a,`M${k*14} -67L${k*32} -87 ${k*49} -78 ${k*55} -49 ${k*38} -24 ${k*13} -35Z`,bone);line(a,`M${k*30} -75L${k*40} -58 ${k*23} -40`,palette.dark,2.2);}
  P(a,'M-28 -52L-8 -64 0 -49 10 -63 29 -52 24 -28 12 -13 0 -7 -13 -15 -24 -30Z',bone);P(a,'M-12 -44L1 -52 13 -43 8 -22 -8 -22Z','#49453a');line(a,'M-4 -45L3 -31 -1 -23','#a98c65',2);P(h,'M-17 -21L-8 -32 13 -31 23 -13 16 7 0 18 -18 8 -24 -10Z',bone);P(h,'M-17 -7L-3 -10 2 -4 13 -11 19 -5 10 2 -11 2Z','#231f1b');circle(h,-6,-5,2.2,'#d7ad64');circle(h,12,-5,2.2,'#d7ad64');P(h,'M-12 7L0 4 14 7 10 15 -7 16Z','#49443a');
 }else if(skinName==='reaper'){
  P(b,'M-25 -18L9 -13 27 8 30 55 18 40 17 100 1 65 -9 107 -17 64 -33 90 -40 35Z',cloth);P(a,'M-20 -65L-6 -79 8 -76 24 -61 19 -32 8 -15 1 4 -13 -3 -22 -37Z',cloth);P(a,'M-17 -56L0 -47 16 -59 11 -26 0 -12 -11 -30Z',bone);line(a,'M-13 -54L0 -32 12 -55M-9 -24L0 -14 8 -25',palette.edge,1.5);P(h,'M-15 -21L-4 -39 7 -38 17 -21 14 -5 6 17 -5 22 -16 2Z',bone);P(h,'M-13 -8L-2 -12 1 -3 12 -10 10 0 -11 2Z','#141c1c');circle(h,-5,-6,2.1,'#d1e1ce');circle(h,8,-6,2.1,'#d1e1ce');line(h,'M0 -30L-3 -17 2 1 -1 14',palette.dark,2.3);for(let i=0;i<6;i++){const x=Math.cos(i*1.1)*39,y=-12+Math.sin(i*1.1)*35;P(h,`M${x} ${y}l5 -9 7 8 -7 8Z`,bone,palette.dark,1);}
 }else if(skinName==='raider'){
  P(a,'M-27 -61L-15 -81 -5 -66 1 -82 11 -65 25 -76 33 -57 28 -29 13 -10 -9 1 -27 -16 -34 -42Z',skin);for(let i=0;i<5;i++)line(a,`M-20 ${-56+i*8}Q0 ${-42+i*7} 23 ${-57+i*8}`,palette.dark,2.6);P(a,'M-29 -57L-42 -82 -34 -48 -22 -32Z',bone);P(a,'M22 -61L40 -83 37 -48 25 -33Z',bone);P(h,'M-19 -18L-9 -32 11 -29 20 -18 31 -6 27 7 14 12 5 22 -12 14 -21 1Z',skin);P(h,'M-12 -12L3 -15 12 -7 23 -10 27 -3 13 0 -3 -2Z','#292522');circle(h,5,-8,2.3,'#e3c88e');P(h,'M3 5L29 3 23 14 9 20 -5 14Z','#302822');for(let i=0;i<5;i++)P(h,`M${6+i*4} 6l2 6 2 -6`,palette.edge,palette.dark,.6);line(h,'M-9 -24L-4 -14 -9 -5',palette.edge,2);
 }else{
  P(a,'M-25 -63L-11 -74 12 -68 28 -57 29 -31 17 -13 13 2 -14 4 -25 -19 -33 -46Z',cloth);P(a,'M-12 -63L1 -53 16 -62 20 -42 10 -16 -4 -21 -14 -43Z',skin);for(let i=0;i<4;i++)line(a,`M-9 ${-48+i*7}Q4 ${-40+i*7} 15 ${-48+i*7}`,palette.dark,2);P(a,'M-26 -61L-35 -45 -23 -30 -25 -9 -13 -18 -19 -52Z',bone);P(a,'M12 -65L30 -58 28 -42 17 -49 15 -31 9 -40Z',bone);P(h,'M-17 -20L-8 -30 12 -27 19 -17 20 -4 13 13 -1 18 -17 8 -21 -5Z',skin);P(h,'M-19 -18L-14 -29 1 -32 13 -27 -4 -21 -9 -10Z','#49483c');line(h,'M-8 -10L0 -9M6 -11L17 -9',palette.dark,3);circle(h,10,-7,2.3,'#e8c994');P(h,'M-8 5L0 8 13 3 11 14 -1 16 -10 10Z','#3a362d');for(let i=0;i<4;i++)P(h,`M${-4+i*4} 7l1 5 2 -5`,palette.edge,palette.dark,.6);for(let i=0;i<4;i++){let x=-13+i*5;line(h,`M${x} -21Q${x-13} -38 ${x-21} -32Q${x-31} -26 ${x-28} -15`,palette.dark,3);line(h,`M${x} -21Q${x-13} -38 ${x-21} -32`,palette.edge,1.2);}
 }
}

const SKINS=Object.freeze({
 outlaw:{shell:'#6c6d51',dark:'#383d30',edge:'#9c9275',light:'#a39568',visor:'#302c24',blade:'#c7c0a3'},
 sentinel:{shell:'#756a67',dark:'#37383d',edge:'#9a8b7b',light:'#ff735e',visor:'#291a20',blade:'#ff9275'},
 raider:{shell:'#5b7972',dark:'#213a35',edge:'#8eb7a8',light:'#b8ff6d',visor:'#122921',blade:'#c6ff8c'},
 bulwark:{shell:'#8c7854',dark:'#3a3529',edge:'#c5aa70',light:'#ffc45c',visor:'#211f16',blade:'#ffd57c'},
 reaper:{shell:'#6c455f',dark:'#302237',edge:'#ba819b',light:'#ff62a5',visor:'#281321',blade:'#ff8bc1'},
 warden:{shell:'#5d647e',dark:'#232b44',edge:'#a8b7e0',light:'#af9dff',visor:'#171e33',blade:'#cfbdff'},
 aegis:{shell:'#48577e',dark:'#1f293f',edge:'#a0b6d2',light:'#a8a0ff',visor:'#172039',blade:'#c3b8ff'},
 heavy:{shell:'#9a8c68',dark:'#30393e',edge:'#d0c49d',light:'#92f2e8',visor:'#14252d',blade:'#f2e6a3'}
});
function createRig(parent,kind='outlaw'){
 const root=svg('g',{},parent), facing=svg('g',{},root), body=svg('g',{},facing);
 const joints={},slots={};let visualScale=1,visualLean=0,heroSex='male',currentSkin=kind;
 function joint(name,p,x,y){const g=svg('g',{},p);joints[name]={g,x,y};return g;}
 const hip=joint('hip',body,0,-87);
 function leg(name,x){const a=joint(name,hip,x,0);const b=joint(name+'Shin',a,0,42);
 path(a,'M-12 -3 L14 -3 13 32 6 45 -12 39 -16 13Z','#5f6250');
 path(b,'M-11 -3 L12 -2 10 34 22 40 22 46 -13 46 -16 35Z','#383c32');rect(b,-8,3,14,24,'#696956');
 if(kind==='sentinel'){
  path(a,'M-14 3 L14 3 19 24 6 36 -13 29Z','#706967');circle(a,0,35,7,'#24262b');circle(a,0,35,3,'#ff735e');
  path(b,'M-13 9 L11 4 15 31 26 40 26 46 -14 46Z','#625c57');rect(b,-5,9,5,21,'#b56b58');
 }else{
  path(a,'M-10 2 L11 5 8 21 -9 24Z','#7b7961');path(b,'M-9 4 L8 4 6 25 -6 28Z','#5b5e4d');rect(b,-3,10,3,15,'#93876a',1);
 }
 return a;}
 leg('backLeg',-16);leg('frontLeg',16);
 const torso=joint('torso',hip,0,-4);
 const cape=joint('cape',torso,-14,-56);slots.cape=svg('g',{},cape);
 const heroWeaponArm=kind!=='sentinel'?'front':'front';
 const back=joint('backArm',torso,kind==='sentinel'?-25:24,-57),bf=joint('backFore',back,0,30);
 path(back,'M-10 -5 L12 -5 12 23 5 34 -11 29Z','#5a5d4c');path(bf,'M-9 -4 L10 -4 12 23 3 30 -9 24Z','#3e4235');
 const armor=svg('g',{},torso);slots.armor=armor;
 const head=joint('head',torso,0,-73);slots.head=svg('g',{},head);
 const arm=joint('frontArm',torso,kind==='sentinel'?27:-27,-55),fore=joint('frontFore',arm,0,31);
 path(arm,'M-12 -5 L13 -5 15 11 8 29 -12 31 -15 12Z','#6d6c57');path(fore,'M-12 -4 L13 -4 12 21 5 29 -10 23Z','#45483b');rect(fore,-6,3,12,16,'#88816a');circle(fore,0,27,6,'#2e2f26');
 const weaponHost=kind!=='sentinel'?fore:fore;
 const weapon=joint('weapon',weaponHost,0,27);slots.weapon=svg('g',{},weapon);
 function equip(skinName,sex=heroSex){if(skinName.startsWith('b214_'))skinName='aegis';const bare=kind!=='sentinel'&&skinName==='unarmored';if(bare)skinName='outlaw';currentSkin=skinName;root.setAttribute('data-armor-visual',bare?'unarmored':skinName);heroSex=kind==='sentinel'?'male':(sex==='female'?'female':'male');root.setAttribute('data-model',kind==='sentinel'?'enemy':heroSex);visualScale=kind==='sentinel'?(skinName==='bulwark'?1.16:skinName==='raider'?.92:skinName==='reaper'?1.08:1):1;visualLean=kind==='sentinel'&&skinName==='raider'?12:0;const s=SKINS[skinName];if(!s)throw Error('Unknown skin');
 for(const g of Object.values(slots))g.replaceChildren();
 if(kind!=='sentinel'){
 path(slots.cape,'M-12 -4 L12 0 3 34 -13 70 -42 93 -33 46 -28 13Z',skinName==='heavy'?'#514c37':'#263c4b');
 path(slots.cape,'M-12 5 L-22 49 -35 80 -19 65 0 18Z',skinName==='heavy'?'#827451':'#406071');
 }
 path(armor,'M-24 -66 L-11 -72 13 -72 27 -61 33 -39 21 -10 14 2 -17 2 -25 -15 -33 -43Z',s.dark);
 path(armor,'M-26 -61 L-8 -66 0 -55 10 -66 27 -58 22 -33 10 -23 -12 -23 -25 -35Z',s.shell);
 path(armor,'M-18 -20 L18 -20 16 -8 -16 -8Z',s.edge);rect(armor,-10,-49,20,4,s.light,1);
 path(armor,'M-22 -35 L-7 -26 -9 -12 -20 -17Z',s.edge);path(armor,'M22 -35 L7 -26 9 -12 20 -17Z',s.edge);
 path(armor,'M-16 -57 L0 -49 16 -57 12 -52 0 -43 -12 -52Z',s.dark);
 rect(armor,-3,-40,6,12,s.light,1);rect(armor,-4,-11,8,7,s.dark);
 if(skinName==='heavy'||skinName==='aegis'){path(armor,'M-37 -65 L-22 -77 -10 -54 -29 -41 -41 -49Z',s.shell);path(armor,'M23 -77 L40 -64 42 -45 25 -40 12 -55Z',s.shell);}
 if(kind==='sentinel'){if(skinName==='bulwark'||skinName==='warden'){path(armor,'M-49 -62 L-25 -78 -10 -46 -38 -28 -52 -41Z',s.edge);path(armor,'M25 -78 L49 -62 52 -41 38 -28 10 -46Z',s.edge);}if(skinName==='reaper'){path(armor,'M-28 -63 L-44 -81 -42 -45 -22 -36Z',s.edge);path(armor,'M28 -63 L44 -81 42 -45 22 -36Z',s.edge);}path(armor,'M-43 -59 L-25 -70 -15 -47 -32 -37Z',s.shell);path(armor,'M23 -67 L43 -57 37 -35 19 -44Z',s.shell);circle(armor,0,-39,11,s.dark);circle(armor,0,-39,8,s.edge);circle(armor,0,-39,5,s.light);rect(armor,-33,-56,8,4,s.light);rect(armor,27,-56,8,4,s.light);}
 else {path(armor,'M-24 -62 L-35 -49 -29 -35 -16 -47Z',s.edge);path(armor,'M19 -64 L34 -54 30 -39 16 -49Z',s.shell);}
 path(slots.head,kind==='sentinel'?'M-17 -23 L12 -25 23 -12 18 7 0 15 -18 6 -23 -11Z':'M-16 -23 L12 -23 20 -13 18 6 7 15 -9 13 -19 0 -21 -12Z',s.shell);
 path(slots.head,'M-16 -11 L19 -11 16 -1 -14 0Z',s.visor);
 rect(slots.head,-12,-8,27,3,s.light,1);
 if(kind==='sentinel'){
 path(slots.head,'M-19 -15 L-22 -32 -12 -30 -5 -21Z',s.dark);path(slots.head,'M11 -24 L16 -34 22 -32 23 -15Z',s.shell);
 path(slots.head,'M-15 3 L0 7 15 1 11 13 -4 17 -16 8Z',s.dark);rect(slots.head,0,-10,5,7,s.light,1);
 }else{
 path(slots.head,'M-17 -12 L-12 -24 7 -25 17 -17 9 -15 -10 -16Z',s.edge);
 path(slots.head,'M-15 1 L-3 5 15 0 10 12 -6 15Z',s.dark);rect(slots.head,-15,-1,3,8,s.light,1);
 }
 path(slots.weapon,'M-8 -12 L8 -12 8 12 -8 12Z',s.dark);
 if(kind==='sentinel'){
 path(slots.weapon,'M-10 -16 L-12 -69 -22 -80 -19 -96 0 -88 19 -96 22 -80 12 -69 10 -16Z',s.shell);
 path(slots.weapon,'M-5 -16 L-6 -73 0 -83 6 -73 5 -16Z',s.light,s.edge,1);
 }else{
 path(slots.weapon,'M-7 -14 L-8 -82 1 -105 12 -84 6 -14Z',s.edge);
 path(slots.weapon,'M-3 -18 L-3 -83 1 -98 6 -83 3 -18Z',s.blade,'#d7f4eb',1);
 }
 rect(slots.weapon,-14,-13,28,5,s.edge);
 // Replace visual surfaces only: the original motion/pose rig stays intact.
 if(kind!=='sentinel'){
  slots.head.replaceChildren();path(slots.head,'M-17 -17 Q-13 -31 2 -29 L17 -20 20 -4 12 13 -2 17 -16 7 -20 -4Z','#ac9279');path(slots.head,'M-19 -12L-17 -27 -4 -34 11 -30 20 -17 11 -19 3 -23 -9 -18Z','#342e27');path(slots.head,'M-15 1L-5 8 13 1 11 12 -2 17 -14 10Z','#4a4134');path(slots.head,'M-12 -7L-3 -8M5 -8L14 -10','none','#322822',3);path(slots.head,'M-6 -4L-1 0 -4 3M5 -12L10 3','none','#6d5443',1.8);circle(slots.head,9,-7,1.8,'#e1c59f');slots.cape.replaceChildren();path(slots.cape,'M-12 -5L10 2 9 44 -16 49 -28 22 -26 1Z','#4c4a36');rect(slots.cape,-18,5,21,32,'#69644a',5);
  path(armor,'M-25 -60L-10 -67 -5 -40 -18 -25 -26 -35Z','#88836a');path(armor,'M-8 -66L-1 -63 23 -20 17 -15 -10 -54Z','#302d24');rect(armor,-22,-18,44,7,'#3b3429');rect(armor,-4,-20,9,10,'#b3a17b');
  slots.weapon.replaceChildren();path(slots.weapon,'M-6 -10L6 -10 6 16 -6 16Z','#493b2c');path(slots.weapon,'M-6 -10L-12 -77 -3 -100 12 -89 8 -13Z','#aaa99b');path(slots.weapon,'M-3 -96L-7 -75 -1 -18 3 -20 7 -84Z','#65675c');rect(slots.weapon,-12,-12,24,5,'#4c493b');
  if(heroSex==='female'){
   // Separate head art and silhouette; same joints, weapon anchor and combat poses.
   slots.head.replaceChildren();
   path(slots.head,'M-17 -18Q-19 -35 -3 -36Q14 -37 20 -22L23 -4 17 10 15 24 4 18 -14 24 -19 6Z','#302c27');
   path(slots.head,'M-13 -19Q-8 -28 6 -28L16 -17 17 -4 10 10 1 16 -9 10 -16 -2Z','#b39b81');
   path(slots.head,'M-16 -17L-17 -29 -5 -36 9 -34 18 -25 19 -11 11 -19 2 -25 -7 -19 -15 -10Z','#40382e');
   path(slots.head,'M-14 -27L-20 -17 -19 8 -14 19 -10 14 -14 -5Z','#514438');
   path(slots.head,'M14 -21L21 -13 21 5 15 20 11 15 16 -5Z','#3c3028');
   path(slots.head,'M-11 -7L-3 -9M5 -9L13 -10','none','#382e26',2.4);
   circle(slots.head,-6,-5,1.6,'#ddc9a5');circle(slots.head,10,-6,1.6,'#ddc9a5');
   path(slots.head,'M2 -6L0 0 3 2M-4 7L5 6M-12 -2L-7 5','none','#73594b',1.4);
   path(slots.head,'M-12 9L0 15 12 7 11 12 1 18 -10 14Z','#89725c');
   path(slots.head,'M-12 18L-5 24 9 23 14 15 11 12 1 18 -10 13Z','#5a5945');
   // Narrower torso and shoulders; heavy armour remains visible with the same gear IDs.
   armor.setAttribute('transform','scale(.91 1)');
  }else armor.removeAttribute('transform');
 }else{
  const style={sentinel:{skin:'#8e8067',shadow:'#504c3d',bone:'#b8a689',eye:'#ebc58a',wide:1},raider:{skin:'#686c51',shadow:'#353c2f',bone:'#b0ad83',eye:'#e0d594',wide:.88},bulwark:{skin:'#676052',shadow:'#38362e',bone:'#a39b7e',eye:'#efac69',wide:1.35},reaper:{skin:'#555a58',shadow:'#2a3030',bone:'#898e88',eye:'#d6e2d7',wide:.82}}[skinName]||{skin:'#8e8067',shadow:'#504c3d',bone:'#b8a689',eye:'#ebc58a',wide:1};
  const z=style;for(const [n,j] of Object.entries(joints)){if(!['backLeg','frontLeg','backLegShin','frontLegShin','backArm','frontArm','backFore','frontFore'].includes(n))continue;for(const child of [...j.g.children])if(!Object.values(joints).some(v=>v.g===child))child.remove();const isShin=n.endsWith('Shin'),isFore=n.endsWith('Fore'),isLeg=n.endsWith('Leg');const length=isShin?44:isLeg?43:isFore?30:31;const w=(isLeg?13:isShin?10:12)*z.wide;path(j.g,`M${-w} -4Q${w} -9 ${w} 6L${w*.65} ${length*.72} ${w*.85} ${length} ${-w*.7} ${length} ${-w} ${length*.3}Z`,z.skin);path(j.g,`M${-w*.7} 1L${w*.1} 4 ${-w*.1} ${length*.7} ${-w*.7} ${length*.8}Z`,z.shadow);if(isShin)path(j.g,`M${-w} 34L${w} 31 ${w+14} 43 ${w+10} 48 ${-w} 46Z`,z.shadow);if(isFore){path(j.g,'M-8 22L-12 44 -3 32 1 48 6 30 14 42 10 20Z',z.bone);}}
  armor.replaceChildren();slots.head.replaceChildren();slots.weapon.replaceChildren();slots.cape.replaceChildren();
  path(armor,`M${-28*z.wide} -61L-12 -77 12 -74 ${31*z.wide} -60 ${35*z.wide} -35 15 -7 8 4 -14 2 ${-29*z.wide} -20Z`,z.shadow);path(armor,`M${-25*z.wide} -57L-11 -64 1 -52 14 -66 ${27*z.wide} -53 19 -32 11 -12 -13 -10 -21 -34Z`,z.skin);
  for(let i=0;i<4;i++){path(armor,`M-18 ${-48+i*9}L-3 ${-43+i*9} 18 ${-48+i*9}`,'none',z.bone,2);}
  if(skinName==='bulwark'){for(const k of [-1,1])path(armor,`M${k*14} -73L${k*44} -84 ${k*51} -53 ${k*36} -23 ${k*13} -30Z`,z.bone);path(armor,'M-25 -49L0 -64 26 -49 22 -20 0 -8 -22 -21Z',z.bone);path(armor,'M-17 -42L0 -49 17 -41 10 -21 -8 -20Z',z.shadow);}
  if(skinName==='raider'){path(armor,'M-20 -66L-39 -84 -32 -49 -19 -35Z',z.bone);path(armor,'M21 -65L40 -83 33 -43 21 -34Z',z.bone);}
  if(skinName==='reaper'){path(slots.cape,'M-19 -9L19 -7 25 46 8 29 -6 88 -14 42 -35 85 -26 9Z','#303632');}
  path(slots.head,skinName==='raider'?'M-15 -19L4 -28 20 -12 28 -3 13 6 5 17 -17 7 -20 -9Z':skinName==='reaper'?'M-12 -23L3 -32 15 -23 18 -6 8 19 -6 18 -17 -7Z':'M-18 -21L-6 -29 14 -22 22 -6 12 13 -3 18 -18 7 -23 -6Z',z.skin);
  path(slots.head,'M-14 -7L-4 -9 0 -3 5 -10 17 -8 13 -1 4 0 -3 1 -12 0Z',z.shadow);circle(slots.head,-7,-5,2.6,z.eye);circle(slots.head,11,-5,2.6,z.eye);path(slots.head,'M-10 6L0 11 14 5 10 13 -3 16Z',z.shadow);for(let i=0;i<4;i++)path(slots.head,`M${-7+i*5} 8l2 5 2 -5`,z.bone,z.shadow,.6);
  if(skinName==='raider'){path(slots.head,'M-17 -18L-21 -38 -7 -28Z',z.bone);path(slots.head,'M13 -20L23 -36 21 -13Z',z.bone);}
  if(skinName==='reaper'){path(slots.head,'M-12 -22L-3 -46 2 -28 10 -43 16 -20Z',z.shadow);path(slots.head,'M-8 4L-1 17 10 4','none',z.bone,2);}
 }
 paintIdentity(root,joints,slots,kind,skinName,heroSex);
 if(bare){armor.replaceChildren();slots.cape.replaceChildren();path(armor,'M-27 -62L-12 -70 12 -70 29 -59 24 -13 14 2 -17 2 -25 -15Z','#696b59','#34382e',2);path(armor,'M-12 -70L0 -56 12 -70M0 -55L0 -8','none','#a6a18b',2);rect(armor,-21,-9,42,7,'#42443a');}

 }
 function equipWeapon(visual){
 if(kind==='sentinel')return;
 if(!['basic','pulse','arc','none'].includes(visual))throw Error('Unknown weapon visual');
 root.setAttribute('data-weapon-visual',visual);slots.weapon.replaceChildren();if(visual==='none')return;const w=slots.weapon;
 path(w,'M-6 -12L7 -12 8 17 -7 18Z','#55483a');for(let y=-6;y<15;y+=5)path(w,`M-5 ${y}L5 ${y-3}`,'none','#a39272',1.6);
 if(visual==='basic'){path(w,'M-6 -12L-11 -72 -5 -93 7 -99 12 -84 7 -12Z','#93958b','#292f29',1.5);path(w,'M-5 -88L-4 -21','none','#ddd7bf',1.8);rect(w,-13,-13,26,5,'#746b51');}
 if(visual==='pulse'){path(w,'M-8 -13L-14 -88 -8 -108 12 -112 16 -96 9 -13Z','#909d99','#313932',1.8);path(w,'M-8 -101L-4 -89 2 -19 8 -21 12 -96 10 -106Z','#c6cbc0','#616a62',.8);path(w,'M-8 -94L-4 -21','none','#59635a',1.8);rect(w,-15,-15,30,6,'#7c7b66');}
 if(visual==='arc'){path(w,'M-12 -14L-20 -97 -6 -123 16 -118 22 -99 12 -14Z','#7b827a','#292f29',2);path(w,'M-13 -98L-2 -116 12 -113 15 -98 7 -22 -7 -22Z','#b7bfb1','#636d62',1.4);path(w,'M-7 -94L0 -107 7 -95 3 -33 -4 -28Z','#59675e');for(let y=-90;y<-25;y+=17)path(w,`M-5 ${y}L7 ${y-3}`,'none','#a8b2a1',1.5);rect(w,-20,-16,40,7,'#aaa38b');rect(w,-9,14,18,6,'#717364');}
 }

 equip(kind);
 function pose(p,ground=null){
 const sx=p.facing*visualScale*(kind!=='sentinel'&&heroSex==='female'?.91:1),sy=visualScale;
 // Same hierarchical transforms as SVG: shin -> leg -> hip -> body. Sole endpoints anchor to floor.
 const rot=(x,y,a)=>{const t=(a??0)*Math.PI/180;return [x*Math.cos(t)-y*Math.sin(t),x*Math.sin(t)+y*Math.cos(t)];};
 let y=p.y;const feet=[];
 for(const side of ['back','front']){const leg=joints[side+'Leg'],shin=joints[side+'LegShin'];const sole=kind!=='sentinel'?[-14,27,47]:currentSkin==='bulwark'?[-20,29,49]:currentSkin==='reaper'?[-2,17,51]:[-12,26,49];for(const end of sole.slice(0,2)){let [x0,y0]=rot(end,sole[2],p[side+'LegShin']);[x0,y0]=rot(x0+shin.x,y0+shin.y,p[side+'Leg']);[x0,y0]=rot(x0+leg.x,y0+leg.y,p.lean);feet.push({x:p.x+x0*sx,y:y0*sy-87*sy});}}
 if(ground!==null)y=ground-Math.max(...feet.map(f=>f.y));
 root.setAttribute('transform','translate('+p.x+' '+y+')');facing.setAttribute('transform','scale('+sx+' '+sy+')');for(const [name,j] of Object.entries(joints))j.g.setAttribute('transform','translate('+j.x+' '+j.y+') rotate('+(p[name]??0)+')');body.setAttribute('transform','rotate('+(p.lean??0)+' 0 -87)');
 return {x:feet.reduce((sum,f)=>sum+f.x,0)/feet.length,y:y+Math.max(...feet.map(f=>f.y)),scale:sy};
 }
 return {root,pose,equip,equipWeapon,joints,slots};
}

// Pure animation poses. Animation consumes events and never decides the battle.
const DURATION=760;
const CONTACT=.37;
const FOE_TIMING=Object.freeze({"scavenger":[510,0.3,0],"stalker":[620,0.35,0],"carapace":[1110,0.62,70],"ravager":[570,0.31,0],"hollow":[850,0.47,0],"abomination":[1190,0.57,95],"nightmare":[930,0.44,0],"herald":[1050,0.53,85],"famine":[1180,0.57,70],"death":[960,0.44,45],"war":[1350,0.62,95],"conquest":[1050,0.51,55]});
// Presentation timings only: the pure combat resolver is unchanged.
function motionTiming(event){
 const heavy=event.kind==='attack'&&event.hit&&!!event.combo,weak=event.kind==='attack'&&event.hit&&event.weakness;
 const enemy=event.actor==='enemy',id=event.enemyId;
 const custom=enemy&&event.kind==='attack'?FOE_TIMING[id]:null;if(custom){const [duration,contact,extra]=custom,hold=heavy?115:event.hit?extra:0;return {duration,contact,hold,total:duration+hold};}
 const duration=!enemy&&event.kind==='attack'?(heavy?940:780):event.kind==='prepare'?840:enemy&&id==='raider'?520:enemy&&id==='bulwark'?1080:enemy&&id==='reaper'?790:heavy?890:DURATION;
 const contact=!enemy&&event.kind==='attack'?.46:event.kind==='prepare'?.44:enemy&&id==='bulwark'?.60:enemy&&id==='raider'?.28:CONTACT;
 const hold=heavy?115:weak?55:enemy&&id==='bulwark'&&event.hit&&event.kind==='attack'?85:0;
 return {duration,contact,hold,total:duration+hold};
}
function motionProgress(elapsed,timing){const impact=timing.duration*timing.contact;return clamp((elapsed<=impact?elapsed:Math.max(impact,elapsed-timing.hold))/timing.duration);}
// Tactile feedback is presentation-only; never alters combat state.
// Telegram uses its native HapticFeedback API when the Mini App SDK is present.
function createCombatHaptics(){let enabled=true;try{enabled=localStorage.getItem('distortion.haptics')!=='off';}catch{}
 function play(e){if(!enabled||e.kind!=='attack'||!e.hit||!(e.damage>0))return;
 const heavy=!!e.combo||(e.actor==='enemy'&&e.enemyId==='bulwark'),weak=!!e.weakness;
 const style=heavy?'heavy':weak?'medium':'light';
 try{const native=window.Telegram?.WebApp?.HapticFeedback;if(typeof native?.impactOccurred==='function'){native.impactOccurred(style);return;}}catch{}
 try{if(typeof navigator.vibrate==='function')navigator.vibrate(heavy?45:weak?28:15);}catch{}
 }
 function toggle(){enabled=!enabled;try{localStorage.setItem('distortion.haptics',enabled?'on':'off');}catch{}return enabled;}
 return {play,toggle,get enabled(){return enabled;}};
}
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const keys=(t,frames)=>{for(let i=1;i<frames.length;i++)if(t<=frames[i][0])return mix(frames[i-1][1],frames[i][1],ease((t-frames[i-1][0])/(frames[i][0]-frames[i-1][0])));return frames.at(-1)[1];};
function idlePose(side,t=0){const hero=side==='hero', sway=Math.sin(t/(hero?250:330)), sway2=Math.cos(t/(hero?170:230)), step=Math.sin(t/(hero?190:260));if(hero){const breath=Math.sin(t/490),shift=Math.sin(t/790),wrist=Math.sin(t/570+.8);return {x:220,y:270+2.7*breath,facing:1,lean:2.2*shift,hip:0,torso:2*breath,head:2.2*Math.sin(t/680),backArm:24+6*shift,backFore:-32+5*breath,frontArm:-35+17*breath+5*shift,frontFore:-65+22*wrist,weapon:96,backLeg:12,backLegShin:-12,frontLeg:-13,frontLegShin:15,cape:4*shift};}return {x:side==='hero'?220:580,y:270+(hero?Math.sin(t/210)*2.2:Math.sin(t/370)*1.4),facing:side==='hero'?1:-1,lean:(hero?2.8:1.4)*sway,hip:(hero?1.8:1.1)*sway2,torso:(hero?1.4:.7)*Math.sin(t/290),head:(hero?2.6:1.1)*Math.sin(t/320),backArm:24+(hero?7:3)*Math.sin(t/240),backFore:-32+(hero?6:3)*Math.cos(t/210),frontArm:-35+(hero?6:3)*Math.cos(t/230),frontFore:-65+(hero?7:3)*Math.sin(t/220),weapon:(hero?96:100)+(hero?8:4)*Math.sin(t/215),backLeg:12+(hero?4:2)*step,backLegShin:-12-(hero?4:2)*Math.sin(t/205),frontLeg:-13-(hero?4:2)*step,frontLegShin:15+(hero?5:2)*Math.sin(t/205),cape:(hero?5:3)*Math.sin(t/430)};}
const moves={
 up:{arm:-162,fore:-34,weapon:24,lean:-7,head:-10},
 center:{arm:-102,fore:-16,weapon:46,lean:10,head:2},
 down:{arm:-42,fore:18,weapon:118,lean:16,head:10}
};
function eventMotion(event,elapsed,clock=elapsed*2.3){
 const timing=motionTiming(event),t=motionProgress(elapsed,timing),actor=idlePose(event.actor,event.actor==='hero'?clock:elapsed*2.3),target=idlePose(event.target,event.target==='hero'?clock:elapsed*1.5),CONTACT=timing.contact;
 const contact=t>=CONTACT,flash=contact&&t<.88?1-(t-CONTACT)/(.88-CONTACT):0;
 const heroAttack=event.actor==='hero';
 if(event.kind==='timeout')return {actor,target,contact:false,flash:0,done:t===1};
 if(event.kind==='prepare'){
  const p=keys(t,[[0,0],[.18,.28],[.42,1],[.82,1],[1,.72]]);
  if(heroAttack){
   actor.frontArm=mix(actor.frontArm,-174,p);actor.frontFore=mix(actor.frontFore,-124,p);actor.weapon=mix(actor.weapon,18,p);
   actor.backArm=mix(actor.backArm,30,p*.55);actor.backFore=mix(actor.backFore,-40,p*.45);
   actor.torso=-5*p;actor.head=-8*p;
  }else{
   actor.frontArm=mix(actor.frontArm,-135,p);actor.frontFore=mix(actor.frontFore,-26,p);actor.weapon=mix(actor.weapon,62,p);
  }
  actor.lean=-6*p;actor.frontLeg=-13;actor.backLeg=12;
  return {actor,target,contact,flash,done:t===1};
 }
 if(event.kind!=='attack'){
  const p=keys(t,[[0,0],[.2,1],[.58,1],[1,0]]);
  if(heroAttack){
   actor.frontArm=mix(actor.frontArm,-82,p);actor.frontFore=mix(actor.frontFore,-92,p);actor.weapon=mix(actor.weapon,76,p);
   actor.backArm=mix(actor.backArm,20,p*.35);actor.backFore=mix(actor.backFore,-34,p*.25);
  }else{
   actor.frontArm-=45*p;actor.frontFore-=20*p;actor.weapon-=12*p;
  }
  actor.lean=3*p;actor.head=2*p;
  return {actor,target,contact,flash,done:t===1};
 }
 const originalEnemyMoves={up:{arm:-148,fore:-18,weapon:38,lean:-9,head:-9},center:{arm:-88,fore:-4,weapon:52,lean:14,head:3},down:{arm:-28,fore:-2,weapon:140,lean:23,head:12}};
 const moveSet=heroAttack?moves:originalEnemyMoves;const m=moveSet[event.direction]??moveSet.center,heavy=Boolean(event.combo);
 const windup=keys(t,[[0,0],[CONTACT*.36,1],[CONTACT*.62,.84],[CONTACT,0],[1,0]]);
 const strike=keys(t,[[0,0],[CONTACT*.46,0],[CONTACT,1],[CONTACT+(1-CONTACT)*.24,.62],[1,0]]);
 const follow=keys(t,[[0,0],[CONTACT,0],[CONTACT+(1-CONTACT)*.26,1],[1,0]]);
 const approach=keys(t,[[0,0],[CONTACT*.45,-.10],[CONTACT,1],[CONTACT+(1-CONTACT)*.24,.91],[1,0]]);
 const swing=Math.max(windup,strike);
 const stride=Math.abs(approach);
 actor.x+=actor.facing*(heavy?220:203)*approach;
 actor.lean=(heroAttack?.38:1)*m.lean*strike + (heroAttack?-5:0)*windup;
 actor.head=(heroAttack?.55:1)*m.head*strike - (heroAttack?6:0)*windup;
 actor.torso=(heroAttack?2.8:6)*strike - (heroAttack?4.4:0)*windup;
 if(heroAttack){
  actor.frontArm = actor.frontArm + (-176-actor.frontArm)*windup + ((m.arm)-(-176))*strike + (actor.frontArm-(m.arm))*0*0;
  actor.frontArm = mix(actor.frontArm,m.arm,follow);
  actor.frontFore = actor.frontFore + (-128-actor.frontFore)*windup + ((m.fore)-(-128))*strike;
  actor.frontFore = mix(actor.frontFore,m.fore,follow);
  actor.weapon = actor.weapon + (14-actor.weapon)*windup + ((m.weapon)-14)*strike;
  actor.weapon = mix(actor.weapon,m.weapon,follow);
  actor.backArm=mix(actor.backArm,34,windup*.65);actor.backFore=mix(actor.backFore,-42,windup*.55);
  actor.backArm=mix(actor.backArm,12,follow*.6);actor.backFore=mix(actor.backFore,-28,follow*.5);
  actor.frontLeg=-13-24*stride;actor.frontLegShin=15+20*stride;actor.backLeg=12+28*stride;actor.backLegShin=-12-12*stride;
  actor.cape=-10*strike;
 }else{
  actor.frontArm=mix(actor.frontArm,m.arm,swing);actor.frontFore=mix(actor.frontFore,m.fore,swing);actor.weapon=mix(actor.weapon,m.weapon,swing);
  actor.frontLeg=-13-24*stride;actor.frontLegShin=15+20*stride;actor.backLeg=12+28*stride;actor.backLegShin=-12-12*stride;actor.backArm=24+30*swing;actor.cape=-30*approach;
 }
 const recoil=keys(t,[[0,0],[CONTACT,0],[CONTACT+(1-CONTACT)*.24,1],[1,0]]);
 if(event.hit){target.x-=target.facing*(heavy?58:event.weakness?39:event.enemyId==='bulwark'&&event.actor==='enemy'?48:24)*recoil;target.lean=-24*recoil;target.head=-13*recoil;target.frontArm-=8*recoil;target.backArm+=6*recoil;}
 else {const dodge=keys(t,[[0,0],[CONTACT*.65,0],[CONTACT,1],[CONTACT+(1-CONTACT)*.44,.7],[1,0]]);target.x-=target.facing*39*dodge;target.lean=-28*dodge;target.frontLegShin=15+12*dodge;target.backFore-=7*dodge;}
 return {actor,target,contact,flash,done:t===1};
}


// Original vector scenery, independent of character rigs.
function drawArena(scene,zoneId='street'){
 const z=zoneById(zoneId)||ZONES[0];svg('rect',{width:800,height:320,fill:'#454940'},scene);artImage(scene,z.art,800,320);
 svg('rect',{width:800,height:320,fill:'#19201b',opacity:.14},scene);
 // Shadows are attached to the live poses, not fixed background coordinates.
 svg('text',{x:400,y:16,'text-anchor':'middle','font-size':9,'letter-spacing':3,fill:'#e5e0c8'},scene).textContent=z.name.toUpperCase();
}

let sceneCounter=0;

function createVfx(scene){
 const group=svg('g',{'pointer-events':'none','data-contact-fx':''},scene);
 const arc=svg('path',{fill:'none','stroke-width':6,'stroke-linecap':'round',opacity:0},group);
 const sparks=Array.from({length:8},()=>svg('path',{fill:'none','stroke-width':2,'stroke-linecap':'round',opacity:0},group));
 const ring=svg('ellipse',{rx:58,ry:84,fill:'none','stroke-width':3,opacity:0},group);
 const label=svg('text',{'font-family':'system-ui','font-size':24,'font-weight':800,'text-anchor':'middle',fill:'#fff',opacity:0},group);
 const hide=()=>{for(const e of [arc,...sparks,ring,label])e.setAttribute('opacity',0);};
 function draw(event,m){
  hide();if(!m.contact||m.flash<=0)return;
  const opacity=m.flash;
  if(['food','heal','power','guard'].includes(event.kind)){
   const color=(event.kind==='heal'||event.kind==='food')?'#86e5a5':event.kind==='power'?'#f4d28a':'#82b9ff';
   ring.setAttribute('cx',m.actor.x);ring.setAttribute('cy',182);ring.setAttribute('stroke',color);ring.setAttribute('opacity',opacity*.85);
   label.setAttribute('x',m.actor.x);label.setAttribute('y',85-15*(1-opacity));label.setAttribute('fill',color);label.setAttribute('opacity',opacity);
   if(event.kind==='heal'||event.kind==='food')label.setAttribute('opacity',0);else label.textContent=event.kind==='power'?'УСИЛЕНИЕ':'ЩИТ';return;
  }
  if(event.kind!=='attack')return;
  const y={up:152,center:194,down:244}[event.direction]??194;
  const x=m.actor.x+m.actor.facing*38,tx=m.target.x,dir=m.actor.facing,heavy=Boolean(event.combo);
  const hue={p01_axe:"#ffa94e",p01_laser:"#ffda7c",p01_katana:"#ff7b32",p01_spear:"#bd76ff",p01_scythe:"#b3dc41",p01_hammer:"#b58cff",b19_graveBlade:'#5bf5ce',b19_ghostSaber:'#63dcff',b19_silenceBlade:'#85e5ac',b19_warBlade:'#ff8d29',b19_moltenGreatsword:'#ff5e1b',b19_marshalBlade:'#ff9c36',b19_crownBlade:'#c283ff',b19_conquestSpear:'#b58aff',b19_sovereignBlade:'#d273ff'}[event.visualWeapon];const color=hue||(heavy?'#ffb16b':event.weakness?'#e6c46e':event.actor==='hero'?'#86f5eb':'#ff9679');
  if(event.hit){
   if(heavy||event.weakness){ring.setAttribute('cx',tx);ring.setAttribute('cy',y);ring.setAttribute('rx',18+55*(1-opacity));ring.setAttribute('ry',12+30*(1-opacity));ring.setAttribute('stroke',color);ring.setAttribute('stroke-width',heavy?5:3);ring.setAttribute('opacity',opacity*.85);}
   const experimental=modules.b21.specs[event.visualWeapon];
   const mode=experimental?.effect??(event.visualWeapon===undefined?'cut':modules.weaponmotion.sample(event.visualWeapon,event.direction,0,.4).effect);
   const bend=mode==='pierce'||mode==='burst'?0:({up:-53,center:-12,down:37}[event.direction]??0);
   arc.setAttribute('d','M'+x+' '+(y-bend/2)+' Q'+((x+tx)/2)+' '+(y+bend)+' '+tx+' '+y);
   arc.setAttribute('stroke',event.actor==='hero'?'#86f5eb':color);arc.setAttribute('stroke-width',mode==='pierce'||mode==='burst'?3:heavy?13:event.weakness?8:5);arc.setAttribute('opacity',event.actor==='hero'?opacity:mode==='impact'||mode==='heavy'||mode==='burst'?0:opacity);
   if(mode==='burst')return; // preserve the rifle muzzle flash and tracers separately.
   if(mode==='impact'||mode==='heavy'){ring.setAttribute('cx',tx);ring.setAttribute('cy',y);ring.setAttribute('rx',10+(mode==='heavy'?44:30)*(1-opacity));ring.setAttribute('ry',7+20*(1-opacity));ring.setAttribute('stroke','#e8c995');ring.setAttribute('stroke-width',mode==='heavy'?5:3);ring.setAttribute('opacity',opacity*.9);}
   for(let i=0;i<sparks.length;i++){
    const a=i*Math.PI/4+.2,rad=(heavy?78:event.weakness?53:32)*(1-opacity)+8;
    const dx=Math.cos(a)*rad,dy=Math.sin(a)*rad;
    sparks[i].setAttribute('d','M'+(tx+dx*.5)+' '+(y+dy*.5)+' L'+(tx+dx)+' '+(y+dy));
    sparks[i].setAttribute('stroke',color);sparks[i].setAttribute('opacity',opacity*.9);
   }
  }
  // Damage feedback is drawn independently of the short contact flash.
 }
 return {draw,hide};
}





const FEEDBACK_LIFE=1100;
function createFloatingFeedback(scene){
 const group=svg('g',{'pointer-events':'none','aria-hidden':'true','data-feedback-layer':''},scene),entries=[];
 function spawn(event,now){
  const attack=event.kind==='attack',healing=event.kind==='heal'||event.kind==='food';
  if(!attack&&!healing||attack&&event.hit&&event.damage===0)return;
  const side=healing?event.actor:event.target,combo=attack&&event.hit&&!!event.combo,weak=attack&&event.hit&&event.weakness;
  const text=healing?'+'+event.healing:event.hit?'−'+event.damage:event.blocked?'БЛОК':'ПРОМАХ',color=healing?'#a3eb9c':!event.hit?'#d2dbe1':combo?'#ff9b60':weak?'#f4cb67':side==='hero'?'#ff9b8b':'#f1f0e8';
  const label=svg('g',{'data-feedback':text},group),n=svg('text',{class:'floating-feedback','text-anchor':'middle','font-size':combo?54:weak?47:attack&&!event.hit?28:40,fill:color},label);
  n.textContent=text;
  if(combo||weak){const tag=svg('text',{class:'floating-feedback floating-feedback-tag','text-anchor':'middle',y:32,fill:color},label);tag.textContent=combo?(event.combo==='break'?'СВЕРХКОМБО':'КОМБО'):'УЯЗВИМОСТЬ';}
  const offset=entries.some(e=>e.side===side)?(side==='hero'?42:-42):0;
  entries.push({label,side,start:now,x:(side==='hero'?220:580)+offset});
 }
 function draw(now){for(let i=entries.length-1;i>=0;i--){const e=entries[i],t=(now-e.start)/FEEDBACK_LIFE;if(t>=1){e.label.remove();entries.splice(i,1);continue;}e.label.setAttribute('transform',`translate(${e.x} ${112-42*t})`);e.label.setAttribute('opacity',String(t<.5?1:Math.max(0,2*(1-t))));}}
 function reset(){entries.length=0;group.replaceChildren();}
 return {spawn,draw,reset};
}
function createScene(host,{onImpact=()=>{}}={}){
 const scene=svg('svg',{viewBox:'70 24 660 296',role:'img','aria-label':'Руины города: выживший слева, существо справа'},host);
 const backdrop=svg('g',{'data-zone-background':'street'},scene);drawArena(backdrop);
 const GROUND=294,shadowLayer=svg('g',{'pointer-events':'none','data-contact-shadows':''},scene),shadows={};
 for(const side of ['hero','enemy']){const g=svg('g',{'data-shadow':side},shadowLayer);svg('ellipse',{rx:54,ry:9,fill:'#121710',opacity:.29},g);svg('ellipse',{rx:38,ry:5,fill:'#131710',opacity:.58},g);svg('ellipse',{rx:24,ry:2.5,fill:'#0d100c',opacity:.52},g);shadows[side]=g;}
 const rigs={hero:createRig(scene,'outlaw'),enemy:createRig(scene,'sentinel')};
 function groundPose(side,p){const foot=rigs[side].pose(p,GROUND);shadows[side].setAttribute('transform',`translate(${foot.x} ${GROUND+.5}) scale(${foot.scale} 1)`);rigs[side].root.setAttribute('data-ground',String(foot.y));}
 const mark=svg('g',{'pointer-events':'none'},scene);const ring=svg('ellipse',{cx:580,cy:130,rx:39,ry:16,fill:'none',stroke:'#e8c67e','stroke-width':2,'stroke-dasharray':'5 5',opacity:0},mark);const fx=createVfx(scene),feedback=createFloatingFeedback(scene);
 let playing=null,raf=0,disposed=false,fallen=null;const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 function frame(now){
 if(disposed)return;
 if(playing){
 const {event,start}=playing,m=eventMotion(event,now-start);
 groundPose(event.actor,m.actor);groundPose(event.target,m.target);fx.draw(event,m);
 if(m.contact&&!playing.feedbackShown){playing.feedbackShown=true;feedback.spawn(event,now);onImpact(event);}
 if(!reduced&&m.contact&&event.kind==='attack'&&event.hit&&(event.combo||event.weakness||event.actor==='enemy'&&event.enemyId==='bulwark')){const strength=event.combo?4:2;scene.style.transform=`translate(${Math.sin((now-start)*.11)*m.flash*strength}px,${Math.cos((now-start)*.15)*m.flash*strength*.5}px)`;}else scene.style.transform='';
 if(m.done){if(event.kind==='attack'&&event.hp?.[event.target]===0)fallen=event.target;playing=null;fx.hide();scene.style.transform='';}
 }else for(const side of ['hero','enemy']){const p=idlePose(side,now);if(side===fallen){p.lean=-72;p.y=290;}groundPose(side,p);}
 feedback.draw(now);
 raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
 return {setZone(id){if(!zoneById(id))id='street';backdrop.replaceChildren();backdrop.setAttribute('data-zone-background',id);drawArena(backdrop,id);},hint(direction,charged){ring.setAttribute('cy',({up:108,center:173,down:255}[direction]??177));ring.setAttribute('opacity',direction&&!playing?.event?'.85':'0');ring.setAttribute('stroke',charged?'#d27460':'#e8c67e');},play(event){playing={event,start:performance.now()};return motionTiming(event).total;},reset(){playing=null;fallen=null;scene.style.transform='';fx.hide();feedback.reset();},equip(side,skin,weapon='basic',sex='male'){rigs[side].equip(skin,sex);rigs[side].equipWeapon(weapon);},dispose(){disposed=true;cancelAnimationFrame(raf);scene.remove();},duration:DURATION};
}

return { ns, svg, path, rect, circle, VISUAL_ASSETS, artSerial, artImage, paintIdentity, SKINS, createRig, DURATION, CONTACT, motionTiming, motionProgress, createCombatHaptics, clamp, ease, mix, keys, idlePose, moves, eventMotion, drawArena, sceneCounter, createVfx, FEEDBACK_LIFE, createFloatingFeedback, createScene };

})();
modules.economy=(()=>{
const { baseStats } = modules.combat;
// Temporary local prototype prices and names, not a production economy.
const CATALOG=Object.freeze({
 food:Object.freeze({name:'Сухой паёк',price:5,description:'До 15 HP, в бою и вне боя'}),
 heal:Object.freeze({name:'Аптечка',price:15,description:'До 30 HP, в бою и в убежище'}),
 power:Object.freeze({name:'Стимулятор',price:20,description:'Следующая попытка атаки гарантированно попадает'}),
 guard:Object.freeze({name:'Энергетический щит',price:18,description:'−65% урона на две попытки'})
});


// Provisional items: visual IDs are presentation only.
const EQUIP_SLOTS=Object.freeze(["weapon","armor","head","hands","legs","feet","backpack","accessory"]);
const GEAR=Object.freeze({
 r10_helmet:Object.freeze({name:"Тактический шлем",slot:'head',level:2,price:20,attack:0,armor:1,visual:'none',description:'R10.5.1 · опытный технологический образец; стартовые характеристики для проверки.'}),
 r10_resp:Object.freeze({name:"Респиратор",slot:'head',level:2,price:20,attack:0,armor:1,visual:'none',description:'R10.5.1 · опытный технологический образец; стартовые характеристики для проверки.'}),
 r10_mask:Object.freeze({name:"Техномаска",slot:'head',level:2,price:20,attack:0,armor:1,visual:'none',description:'R10.5.1 · опытный технологический образец; стартовые характеристики для проверки.'}),
 r10_visor:Object.freeze({name:"Защитный визор",slot:'head',level:2,price:20,attack:0,armor:1,visual:'none',description:'R10.5.1 · опытный технологический образец; стартовые характеристики для проверки.'}),
 r10_headset:Object.freeze({name:"Шлем с респиратором и визором",slot:'head',level:2,price:20,attack:0,armor:1,visual:'none',description:'R10.5.1 · опытный технологический образец; стартовые характеристики для проверки.'}),

 b214_vest:Object.freeze({name:'Бронежилет «Рубеж»',slot:'armor',level:5,price:160,attack:0,armor:38,visual:'b214_hunter',description:'B21.4 · экспериментальная технодемоническая броня.'}),
 b214_optic:Object.freeze({name:'Оптический имплант «Зрачок»',slot:'accessory',level:5,price:85,attack:0,armor:0,visual:'none',description:'Визуальный прототип глазного импланта. Боевые свойства пока не назначены.'}),
 b214_pack:Object.freeze({name:'Энергомодуль «Контур»',slot:'backpack',level:5,price:110,attack:0,armor:0,visual:'none',description:'Визуальный прототип спинного энергоблока. Боевые свойства пока не назначены.'}),
p01_axe:Object.freeze({"name":"Дварфская боевая секира","slot":"weapon","level":46,"price":6600,"attack":118,"armor":0,"visual":"p01_axe","description":"Новая реликвия. Боевой спрайт из концепта; индивидуальные покадровые позы хвата ещё не подготовлены."}),p01_laser:Object.freeze({"name":"Паладинский лазерный меч","slot":"weapon","level":56,"price":11000,"attack":165,"armor":0,"visual":"p01_laser","description":"Новая реликвия. Боевой спрайт из концепта; индивидуальные покадровые позы хвата ещё не подготовлены."}),p01_katana:Object.freeze({"name":"Огненная катана Этериона","slot":"weapon","level":40,"price":4800,"attack":96,"armor":0,"visual":"p01_katana","description":"Новая реликвия. Боевой спрайт из концепта; индивидуальные покадровые позы хвата ещё не подготовлены."}),p01_spear:Object.freeze({"name":"Копьё Пустоты","slot":"weapon","level":53,"price":9750,"attack":152,"armor":0,"visual":"p01_spear","description":"Новая реликвия. Боевой спрайт из концепта; индивидуальные покадровые позы хвата ещё не подготовлены."}),p01_scythe:Object.freeze({"name":"Чумная коса","slot":"weapon","level":36,"price":3400,"attack":78,"armor":0,"visual":"p01_scythe","description":"Новая реликвия. Боевой спрайт из концепта; индивидуальные покадровые позы хвата ещё не подготовлены."}),p01_hammer:Object.freeze({"name":"Арканный боевой молот","slot":"weapon","level":43,"price":5650,"attack":107,"armor":0,"visual":"p01_hammer","description":"Новая реликвия. Боевой спрайт из концепта; индивидуальные покадровые позы хвата ещё не подготовлены."}),p01_head:Object.freeze({"name":"Шлем Звёздного стража","slot":"head","level":52,"price":1600,"attack":0,"armor":3,"visual":"none","description":"Комплект Небесного паладина P01. Цельный анимированный облик доступен с полным набором и паладинским мечом; отдельные части пока не имеют согласованных кадров."}),p01_armor:Object.freeze({"name":"Кираса Этериона","slot":"armor","level":58,"price":12500,"attack":0,"armor":70,"visual":"b19_conquest","description":"Комплект Небесного паладина P01. Цельный анимированный облик доступен с полным набором и паладинским мечом; отдельные части пока не имеют согласованных кадров."}),p01_hands:Object.freeze({"name":"Перчатки Созвездий","slot":"hands","level":52,"price":1800,"attack":0,"armor":3,"visual":"none","description":"Комплект Небесного паладина P01. Цельный анимированный облик доступен с полным набором и паладинским мечом; отдельные части пока не имеют согласованных кадров."}),p01_legs:Object.freeze({"name":"Поножи Небесного ордена","slot":"legs","level":53,"price":2000,"attack":0,"armor":3,"visual":"none","description":"Комплект Небесного паладина P01. Цельный анимированный облик доступен с полным набором и паладинским мечом; отдельные части пока не имеют согласованных кадров."}),p01_feet:Object.freeze({"name":"Сапоги Астрального шага","slot":"feet","level":53,"price":2200,"attack":0,"armor":3,"visual":"none","description":"Комплект Небесного паладина P01. Цельный анимированный облик доступен с полным набором и паладинским мечом; отдельные части пока не имеют согласованных кадров."}),p01_cape:Object.freeze({"name":"Плащ Космического завета","slot":"backpack","level":54,"price":2400,"attack":0,"armor":0,"visual":"none","description":"Комплект Небесного паладина P01. Цельный анимированный облик доступен с полным набором и паладинским мечом; отдельные части пока не имеют согласованных кадров."}),p01_ring:Object.freeze({"name":"Перстень Сферы бесконечности","slot":"accessory","level":56,"price":2650,"attack":11,"armor":0,"visual":"none","description":"Комплект Небесного паладина P01. Цельный анимированный облик доступен с полным набором и паладинским мечом; отдельные части пока не имеют согласованных кадров."}),p01_amulet:Object.freeze({"name":"Амулет Звёздного истока","slot":"accessory","level":56,"price":2650,"attack":11,"armor":0,"visual":"none","description":"Комплект Небесного паладина P01. Цельный анимированный облик доступен с полным набором и паладинским мечом; отдельные части пока не имеют согласованных кадров."}),

survivor_head:Object.freeze({"name":"Тактический шлем выжившего","slot":"head","level":2,"price":20,"attack":0,"armor":1,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),survivor_hands:Object.freeze({"name":"Простые перчатки","slot":"hands","level":2,"price":25,"attack":0,"armor":1,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),survivor_legs:Object.freeze({"name":"Походные штаны","slot":"legs","level":3,"price":30,"attack":0,"armor":1,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),survivor_feet:Object.freeze({"name":"Походные ботинки","slot":"feet","level":3,"price":35,"attack":0,"armor":1,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),survivor_backpack:Object.freeze({"name":"Рюкзак выжившего","slot":"backpack","level":4,"price":40,"attack":0,"armor":0,"visual":"none","description":"Предмет для слота спины. Пока не увеличивает вместимость рюкзака."}),survivor_accessory:Object.freeze({"name":"Полевой подсумок","slot":"accessory","level":4,"price":45,"attack":1,"armor":0,"visual":"none","description":"Постоянный бонус к атаке, без случайного усиления."}),hunger_head:Object.freeze({"name":"Пылевая маска","slot":"head","level":20,"price":240,"attack":0,"armor":2,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),hunger_hands:Object.freeze({"name":"Наручи сборщика","slot":"hands","level":20,"price":275,"attack":0,"armor":2,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),hunger_legs:Object.freeze({"name":"Кожаные поножи сборщика","slot":"legs","level":21,"price":310,"attack":0,"armor":2,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),hunger_feet:Object.freeze({"name":"Ботинки сборщика","slot":"feet","level":21,"price":345,"attack":0,"armor":2,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),hunger_backpack:Object.freeze({"name":"Походная фляга","slot":"backpack","level":22,"price":380,"attack":0,"armor":0,"visual":"none","description":"Предмет для слота спины. Пока не увеличивает вместимость рюкзака."}),hunger_accessory:Object.freeze({"name":"Костяной оберег","slot":"accessory","level":22,"price":415,"attack":3,"armor":0,"visual":"none","description":"Постоянный бонус к атаке, без случайного усиления."}),death_head:Object.freeze({"name":"Маска хранителя","slot":"head","level":30,"price":600,"attack":0,"armor":2,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),death_hands:Object.freeze({"name":"Костяные наручи","slot":"hands","level":30,"price":680,"attack":0,"armor":2,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),death_legs:Object.freeze({"name":"Поножи некрополя","slot":"legs","level":31,"price":760,"attack":0,"armor":2,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),death_feet:Object.freeze({"name":"Сапоги хранителя","slot":"feet","level":31,"price":840,"attack":0,"armor":2,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),death_backpack:Object.freeze({"name":"Погребальный плащ","slot":"backpack","level":32,"price":920,"attack":0,"armor":0,"visual":"none","description":"Предмет для слота спины. Пока не увеличивает вместимость рюкзака."}),death_accessory:Object.freeze({"name":"Кольцо усопших","slot":"accessory","level":32,"price":1000,"attack":5,"armor":0,"visual":"none","description":"Постоянный бонус к атаке, без случайного усиления."}),war_head:Object.freeze({"name":"Боевая маска","slot":"head","level":40,"price":1150,"attack":0,"armor":3,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),war_hands:Object.freeze({"name":"Пластинчатые перчатки","slot":"hands","level":40,"price":1280,"attack":0,"armor":3,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),war_legs:Object.freeze({"name":"Латные поножи воителя","slot":"legs","level":41,"price":1410,"attack":0,"armor":3,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),war_feet:Object.freeze({"name":"Усиленные сапоги","slot":"feet","level":41,"price":1540,"attack":0,"armor":3,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),war_backpack:Object.freeze({"name":"Боевой плащ","slot":"backpack","level":42,"price":1670,"attack":0,"armor":0,"visual":"none","description":"Предмет для слота спины. Пока не увеличивает вместимость рюкзака."}),war_accessory:Object.freeze({"name":"Знак полководца","slot":"accessory","level":42,"price":1800,"attack":7,"armor":0,"visual":"none","description":"Постоянный бонус к атаке, без случайного усиления."}),conquest_head:Object.freeze({"name":"Корона владыки","slot":"head","level":50,"price":1900,"attack":0,"armor":3,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),conquest_hands:Object.freeze({"name":"Перчатки завоевателя","slot":"hands","level":50,"price":2100,"attack":0,"armor":3,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),conquest_legs:Object.freeze({"name":"Поножи завоевателя","slot":"legs","level":51,"price":2300,"attack":0,"armor":3,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),conquest_feet:Object.freeze({"name":"Сапоги владыки","slot":"feet","level":51,"price":2500,"attack":0,"armor":3,"visual":"none","description":"Дополнительная защита. Значение суммируется с бронёй; общий предел защиты 75%."}),conquest_backpack:Object.freeze({"name":"Командирская мантия","slot":"backpack","level":52,"price":2700,"attack":0,"armor":0,"visual":"none","description":"Предмет для слота спины. Пока не увеличивает вместимость рюкзака."}),conquest_accessory:Object.freeze({"name":"Амулет покорения","slot":"accessory","level":52,"price":2900,"attack":9,"armor":0,"visual":"none","description":"Постоянный бонус к атаке, без случайного усиления."}),death_lantern:Object.freeze({"name":"Духовный фонарь","slot":"accessory","level":34,"price":980,"attack":6,"armor":0,"visual":"none","description":"Постоянный бонус к атаке. Не даёт скрытых эффектов."}),conquest_ring:Object.freeze({"name":"Перстень господства","slot":"accessory","level":56,"price":2650,"attack":11,"armor":0,"visual":"none","description":"Постоянный бонус к атаке. Не даёт скрытых эффектов."}),
conquestSpear:Object.freeze({"name":"Завоевательное копьё","slot":"weapon","level":53,"price":9750,"attack":152,"armor":0,"visual":"b19_conquestSpear"}),
moltenGreatsword:Object.freeze({"name":"Расплавленный двуручник","slot":"weapon","level":43,"price":5650,"attack":107,"armor":0,"visual":"b19_moltenGreatsword"}),
ghostSaber:Object.freeze({"name":"Призрачная сабля","slot":"weapon","level":33,"price":2850,"attack":70,"armor":0,"visual":"b19_ghostSaber"}),
famineHook:Object.freeze({"name":"Крюковой нож","slot":"weapon","level":23,"price":1150,"attack":42,"armor":0,"visual":"b19_famineHook"}),
nailBat:Object.freeze({"name":"Бита с гвоздями","slot":"weapon","level":3,"price":65,"attack":15,"armor":0,"visual":"b19_nailBat"}),
 basicBlade:Object.freeze({name:'Самодельный тесак',slot:'weapon',level:1,price:0,attack:0,armor:0,visual:'basic'}),
 lightArmor:Object.freeze({name:'Полевая футболка',slot:'armor',level:1,price:0,attack:0,armor:0,visual:'outlaw'}),
 pulseBlade:Object.freeze({name:"Самодельное мачете",slot:'weapon',level:2,price:40,attack:9,armor:0,visual:"b19_pulseBlade"}),
 tacticalArmor:Object.freeze({name:"Лёгкий бронежилет выжившего",slot:'armor',level:2,price:45,attack:0,armor:15,visual:"b19_survivor"}),
 arcBlade:Object.freeze({name:"Походный тесак",slot:'weapon',level:5,price:100,attack:24,armor:0,visual:"b19_arcBlade"}),
 aegisArmor:Object.freeze({name:"Комплект выжившего",slot:'armor',level:5,price:120,attack:0,armor:38,visual:"b19_survivor"}),
 harvestBlade:Object.freeze({name:"Костяной серп",slot:'weapon',level:20,price:850,attack:36,armor:0,visual:"b19_harvestBlade"}),
 vaultArmor:Object.freeze({name:"Кожаная броня сборщика",slot:'armor',level:22,price:1050,attack:0,armor:43,visual:"b19_hunger"}),
 ashBlade:Object.freeze({name:"Жатвенный клинок",slot:'weapon',level:26,price:1450,attack:48,armor:0,visual:"b19_ashBlade"}),
 reaperArmor:Object.freeze({name:"Костяной доспех жатвы",slot:'armor',level:28,price:1700,attack:0,armor:48,visual:"b19_hunger"}),
 graveBlade:Object.freeze({name:"Надгробный клинок",slot:'weapon',level:30,price:2300,attack:62,armor:0,visual:"b19_graveBlade"}), mistArmor:Object.freeze({name:"Комплект хранителя могил",slot:'armor',level:32,price:2700,attack:0,armor:53,visual:"b19_death"}), silenceBlade:Object.freeze({name:"Проклятая коса",slot:'weapon',level:36,price:3400,attack:78,armor:0,visual:"b19_silenceBlade"}), deathArmor:Object.freeze({name:"Доспех некрополя",slot:'armor',level:38,price:3900,attack:0,armor:58,visual:"b19_death"}),
 warBlade:Object.freeze({name:"Огненная катана",slot:'weapon',level:40,price:4800,attack:96,armor:0,visual:"b19_warBlade"}),
 warArmor:Object.freeze({name:"Броня легиона",slot:'armor',level:42,price:5500,attack:0,armor:61,visual:"b19_war"}),
 marshalBlade:Object.freeze({name:"Цепной топор",slot:'weapon',level:46,price:6600,attack:118,armor:0,visual:"b19_marshalBlade"}),
 marshalArmor:Object.freeze({name:"Доспех воителя",slot:'armor',level:48,price:7500,attack:0,armor:64,visual:"b19_war"}),
 crownBlade:Object.freeze({name:"Командирский клинок",slot:'weapon',level:50,price:8500,attack:140,armor:0,visual:"b19_crownBlade"}),
 crownArmor:Object.freeze({name:"Комплект завоевателя",slot:'armor',level:52,price:9500,attack:0,armor:67,visual:"b19_conquest"}),
 sovereignBlade:Object.freeze({name:"Тронный меч",slot:'weapon',level:56,price:11000,attack:165,armor:0,visual:"b19_sovereignBlade"}),
 sovereignArmor:Object.freeze({name:"Доспех владыки",slot:'armor',level:58,price:12500,attack:0,armor:70,visual:"b19_conquest"})
});
function equippedStats(p){
 const base=baseStats(p.level);let attack=base.attack,armor=base.armor;
 for(const slot of EQUIP_SLOTS){const id=p.equipment?.[slot];if(id==null)continue;const g=GEAR[id];if(!g||g.slot!==slot)throw Error('Invalid equipment');attack+=g.attack;armor+=g.armor;}
 return {...base,attack,armor};
}
const P01_SET=Object.freeze({weapon:'p01_laser',armor:'p01_armor',head:'p01_head',hands:'p01_hands',legs:'p01_legs',feet:'p01_feet',backpack:'p01_cape',accessory:'p01_ring'});
function gearVisuals(p){let armor=GEAR[p.equipment.armor]?.visual??'unarmored';if(armor==='b214_hunter')armor+='_'+((p.equipment.accessory==='b214_optic'?1:0)+(p.equipment.backpack==='b214_pack'?2:0));if(p.sex==='female'&&armor.startsWith('b19_'))armor=armor==='b19_survivor'?'heavy':'aegis';const full=Object.entries(P01_SET).every(([slot,id])=>p.equipment[slot]===id||(slot==='accessory'&&p.equipment[slot]==='p01_amulet'));const partial=Object.entries(p.equipment).some(([slot,id])=>slot!=='weapon'&&typeof id==='string'&&id.startsWith('p01_'));return {armor:full?'b19_p01_full':armor,weapon:GEAR[p.equipment.weapon]?.visual??'none',sex:p.sex==='female'?'female':'male',extras:{...p.equipment},equipment:{...p.equipment},p01Partial:partial&&!full};}

const ACTIVE_GEAR=Object.freeze(["basicBlade", "pulseBlade", "arcBlade", "nailBat", "lightArmor", "tacticalArmor", "aegisArmor", "b214_vest", "survivor_hands", "survivor_legs", "survivor_feet", "survivor_head", "hunger_head", "r10_helmet", "r10_resp", "r10_mask", "r10_visor", "r10_headset"]);
const activeGear=id=>ACTIVE_GEAR.includes(id);
const R10_SET=Object.freeze({"weapon": "basicBlade", "armor": "aegisArmor", "head": "r10_helmet", "hands": "survivor_hands", "legs": "survivor_legs", "feet": "survivor_feet"});
function migrateR10Gear(p){const equipment={...p.equipment},owned=new Set(p.owned);let changed=false;for(const slot of EQUIP_SLOTS){const id=equipment[slot];if(!id||activeGear(id))continue;changed=true;let next=R10_SET[slot]||null;if(next&&!DEVELOPER_BUILD&&GEAR[next].level>p.level)next=null;equipment[slot]=next;if(next)owned.add(next);}return {profile:changed?{...p,equipment,owned:[...owned]}:p,changed};}
// Only items already sold in 0.8 are listed. Reserved items remain reserved.
const SHOP_CATEGORIES=Object.freeze({
 gear:Object.freeze({kind:'gear',ids:ACTIVE_GEAR}),
 food:Object.freeze({kind:'item',ids:Object.freeze(['food'])}),
 medical:Object.freeze({kind:'item',ids:Object.freeze(['heal','power'])})
});
return { CATALOG, GEAR, EQUIP_SLOTS, SHOP_CATEGORIES, equippedStats, gearVisuals, P01_SET, ACTIVE_GEAR, activeGear, migrateR10Gear, R10_SET };

})();
modules.activity=(()=>{

// Local prototype. Trusted wall-clock and RNG must come from the server in online play.
const ENERGY_MAX=100,ENERGY_COST=5,ENERGY_INTERVAL=180000;
const OVERDRIVE_MS=7200000,OVERDRIVE_COOLDOWN=86400000,OVERDRIVE_ATTACK_BONUS=20,OVERDRIVE_HP_BONUS=50;
const TRAINING_LIMIT=600000,TRAINING_INTERVAL=760,TRAINING_CHANCE=.01;
// DEVELOPMENT BUILD ONLY: set false for the player lottery and cooldown.
const OVERDRIVE_DEV=DEVELOPER_BUILD;
function newActivity(now=0){return {energy:ENERGY_MAX,energyAt:now,clock:now,bonusUntil:0,lastGrant:null,trainingMs:0,lastStrike:null};}
function validActivity(a){return !!a&&Number.isInteger(a.energy)&&a.energy>=0&&a.energy<=ENERGY_MAX&&['energyAt','clock','bonusUntil','trainingMs'].every(k=>Number.isSafeInteger(a[k])&&a[k]>=0)&&a.energyAt<=a.clock&&a.trainingMs<=TRAINING_LIMIT&&['lastGrant','lastStrike'].every(k=>a[k]===null||Number.isSafeInteger(a[k])&&a[k]>=0&&a[k]<=a.clock)&&(a.lastGrant===null?a.bonusUntil===0:a.bonusUntil===a.lastGrant+OVERDRIVE_MS);}
function activityTime(a,now){if(!Number.isSafeInteger(now)||now<0)throw new RangeError('Invalid clock');return Math.max(a.clock,now);}
function refreshActivity(a,now){
 const clock=activityTime(a,now),gain=Math.floor((clock-a.energyAt)/ENERGY_INTERVAL),energy=Math.min(ENERGY_MAX,a.energy+gain),energyAt=energy===ENERGY_MAX?clock:a.energyAt+gain*ENERGY_INTERVAL;
 return {...a,clock,energy,energyAt};
}
function bonusActive(a,now){return activityTime(a,now)<a.bonusUntil;}
function grantAvailable(a,now){return a.lastGrant===null||activityTime(a,now)>=a.lastGrant+OVERDRIVE_COOLDOWN;}
function consumeEnergy(a,now){const next=refreshActivity(a,now),boost=bonusActive(next,now);if(next.energy<ENERGY_COST)return {ok:false,activity:next};return {ok:true,activity:{...next,energy:next.energy-ENERGY_COST},boost,cost:ENERGY_COST};}
function trainingStrike(a,now,rng=Math.random){
 const next=refreshActivity(a,now),clock=next.clock;
 if(next.lastStrike!==null&&clock-next.lastStrike<TRAINING_INTERVAL)return {ok:false,activity:next,granted:false};
 // Only accepted strikes count. Long idle gaps do not count as active training.
 const credit=next.lastStrike===null||clock-next.lastStrike>2500?TRAINING_INTERVAL:Math.min(1000,clock-next.lastStrike);
 next.lastStrike=clock;
 if(!OVERDRIVE_DEV&&!grantAvailable(next,clock))return {ok:true,activity:next,granted:false};
 next.trainingMs=Math.min(TRAINING_LIMIT,next.trainingMs+credit);
 const roll=OVERDRIVE_DEV?0:rng();if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Invalid RNG');
 const granted=OVERDRIVE_DEV||roll<TRAINING_CHANCE;
 if(granted){next.lastGrant=clock;next.bonusUntil=clock+OVERDRIVE_MS;next.trainingMs=0;}
 return {ok:true,activity:next,granted,roll};
}
function scaledHP(hp,max,boost){return boost?hp+OVERDRIVE_HP_BONUS:hp;}
function baseHP(hp,max,boost){return boost?Math.max(0,hp-OVERDRIVE_HP_BONUS):hp;}

return { OVERDRIVE_DEV, ENERGY_MAX, ENERGY_COST, ENERGY_INTERVAL, OVERDRIVE_MS, OVERDRIVE_COOLDOWN, OVERDRIVE_ATTACK_BONUS, OVERDRIVE_HP_BONUS, TRAINING_LIMIT, TRAINING_INTERVAL, TRAINING_CHANCE, newActivity, validActivity, activityTime, refreshActivity, bonusActive, grantAvailable, consumeEnergy, trainingStrike, scaledHP, baseHP };

})();
modules.expedition=(()=>{
const { hasOwn, checkedRoll, enemyById } = modules.combat;
const { CATALOG } = modules.economy;
/*
MIT License

Copyright (c) 2026 Arif Enes Aydin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// Weighted selection adapted from Medieval Quest, system.js Util.weightedPick.
// Copyright (c) 2026 Arif Enes Aydin, MIT; see third-party/medieval-quest-MIT.txt.
// OUTLAW changes: explicit RNG, validation, zero-weight exclusion, empty result.
function weightedPick(entries,weightOf,rng){
 if(!Array.isArray(entries)||typeof weightOf!=='function')throw new TypeError('Invalid event pool');
 const pool=entries.map(entry=>{const weight=weightOf(entry);if(!Number.isFinite(weight)||weight<0)throw new RangeError('Invalid weight');return {entry,weight};}).filter(e=>e.weight>0);
 const total=pool.reduce((sum,e)=>sum+e.weight,0);
 if(!Number.isFinite(total))throw new RangeError('Weight overflow');
 if(!pool.length)return null;
 let roll=checkedRoll(rng)*total;
 for(const {entry,weight} of pool){if(roll<weight)return entry;roll-=weight;}
 return pool.at(-1).entry;
}
// Pure selector: caller commits a resolved event only once. No game state mutation.
function selectWorldEvent(events,counts,rng){
 if(!Array.isArray(events)||!counts||typeof counts!=='object')throw new TypeError('Invalid exploration state');
 const ids=new Set();
 const pool=events.filter(e=>{
  if(!e||typeof e.id!=='string'||!e.id||ids.has(e.id)||!Number.isFinite(e.weight)||e.weight<0)throw new RangeError('Invalid event');
  ids.add(e.id);
  if(e.maxVisits!==undefined&&(!Number.isSafeInteger(e.maxVisits)||e.maxVisits<0))throw new RangeError('Invalid visit limit');
  const visits=hasOwn(counts,e.id)?counts[e.id]:0;
  if(!Number.isSafeInteger(visits)||visits<0)throw new RangeError('Invalid visit count');
  return e.maxVisits===undefined||visits<e.maxVisits;
 });
 return weightedPick(pool,e=>e.weight,rng);
}

// Independent item rolls inspired by JS-Dungeon entity drop tables and Medieval Quest combat rewards.
// This is an original OUTLAW implementation. No React, inventory mutation or client authority.

function rollLoot(table,rng){
 if(!Array.isArray(table))throw new TypeError('Invalid loot table');
 const ids=new Set();
 for(const entry of table){
  if(!entry||typeof entry.id!=='string'||!entry.id||ids.has(entry.id)||!['currency','consumable','cosmetic'].includes(entry.kind)||!Number.isFinite(entry.chance)||entry.chance<0||entry.chance>1||!Number.isSafeInteger(entry.quantity)||entry.quantity<1)throw new RangeError('Invalid loot entry');
  if(entry.kind==='cosmetic'&&entry.quantity!==1)throw new RangeError('Cosmetics must be unique per roll');
  ids.add(entry.id);
 }
 const drops=[];
 for(const entry of table){
  if(entry.chance===1||(entry.chance>0&&checkedRoll(rng)<entry.chance))drops.push({id:entry.id,kind:entry.kind,quantity:entry.quantity});
 }
 return drops;
}





// Prototype content only; the engine is independent of names and artwork.
const COSMETICS=Object.freeze({streetMask:'Маска разведчика',dustCape:'Плащ пустошей',neonBadge:'Неоновая эмблема'});
const lootEntry=(id,kind,chance,quantity)=>Object.freeze({id,kind,chance,quantity});
const cache=Object.freeze([lootEntry('credits','currency',1,12),lootEntry('food','consumable',.5,1),lootEntry('streetMask','cosmetic',.03,1)]);
const battleLoot=Object.freeze([lootEntry('food','consumable',.25,1),lootEntry('dustCape','cosmetic',.02,1),lootEntry('neonBadge','cosmetic',.01,1)]);
const site=(id,name,description,enemy,weights)=>Object.freeze({id,name,description,enemy,events:Object.freeze([{id:'fight',weight:weights[0]},{id:'cache',weight:weights[1]},{id:'quiet',weight:weights[2]}].map(Object.freeze))});
const GHETTO_SITES=Object.freeze([
 site('alley','Переулок','Заброшенные торговые ряды','sentinel',[45,40,15]),
 site('warehouse','Склад','Остатки припасов и патруль','raider',[55,35,10]),
 site('checkpoint','Блокпост','Тяжёлый охранный механизм','bulwark',[70,20,10])
]);
function expeditionDefaults(){return {expedition:null,expeditionSeq:0,cosmetics:[]};}
function validExpeditionFields(p){
 if(!Number.isSafeInteger(p.expeditionSeq)||p.expeditionSeq<0||!Array.isArray(p.cosmetics)||new Set(p.cosmetics).size!==p.cosmetics.length||!p.cosmetics.every(x=>hasOwn(COSMETICS,x)))return false;
 const e=p.expedition;if(e===null)return true;
 if(!e||e.id!=='exp-'+p.expeditionSeq||p.expeditionSeq===0||!Array.isArray(e.visited)||new Set(e.visited).size!==e.visited.length||!e.visited.every(id=>GHETTO_SITES.some(s=>s.id===id))||typeof e.message!=='string')return false;
 return e.pending===null?!p.active:!!GHETTO_SITES.find(s=>s.id===e.pending?.site&&s.enemy===e.pending?.enemy&&e.visited.includes(s.id))&&(!p.active||p.activeEnemy===e.pending.enemy);
}
function expeditionLoot(p,table,rng){
 const items={...p.items},cosmetics=[...p.cosmetics],received=[];let credits=p.credits;
 for(const d of rollLoot(table,rng)){
  if(d.kind==='currency'&&d.id==='credits'){credits+=d.quantity;received.push('+'+d.quantity+' CR');}
  else if(d.kind==='consumable'&&hasOwn(CATALOG,d.id)){items[d.id]+=d.quantity;received.push(CATALOG[d.id].name+' ×'+d.quantity);}
  else if(d.kind==='cosmetic'&&hasOwn(COSMETICS,d.id)&&!cosmetics.includes(d.id)){cosmetics.push(d.id);received.push(COSMETICS[d.id]);}
 }
 return {profile:{...p,credits,items,cosmetics},received};
}
function newExpedition(p){const expeditionSeq=p.expeditionSeq+1;return {...p,expeditionSeq,expedition:{id:'exp-'+expeditionSeq,visited:[],pending:null,message:'Выбери участок для разведки.'}};}
function investigateSite(p,id,rng){
 const e=p.expedition,s=GHETTO_SITES.find(x=>x.id===id);
 if(!e||p.active||e.pending||!s||e.visited.includes(id)||p.hp<=0)return {ok:false,profile:p,reason:'Разведка недоступна.'};
 const event=selectWorldEvent(s.events,{},rng);
 let q={...p,expedition:{...e,visited:[...e.visited,id]}};
 if(event.id==='fight')q.expedition={...q.expedition,pending:{site:id,enemy:s.enemy},message:'Обнаружен противник: '+enemyById(s.enemy).name};
 else if(event.id==='cache'){const r=expeditionLoot(q,cache,rng);q={...r.profile,expedition:{...q.expedition,message:'Тайник: '+r.received.join(', ')}};}
 else q.expedition={...q.expedition,message:'Участок исследован. Ничего не найдено.'};
 return {ok:true,profile:q};
}
function finishExpeditionFight(p,winner,rng){
 if(!p.expedition?.pending)return p;
 if(winner==='enemy')return {...p,expedition:null};
 const r=expeditionLoot(p,battleLoot,rng);
 return {...r.profile,expedition:{...p.expedition,pending:null,message:'Победа. '+(r.received.length?'Дополнительная добыча: '+r.received.join(', '):'Дополнительной добычи нет.')}};
}

return { weightedPick, selectWorldEvent, rollLoot, COSMETICS, lootEntry, cache, battleLoot, site, GHETTO_SITES, expeditionDefaults, validExpeditionFields, expeditionLoot, newExpedition, investigateSite, finishExpeditionFight };

})();
modules.mastery=(()=>{
 const {patterns}=modules.combat, required=3;
 const ids=patterns.map(p=>p.id);
 const empty=()=>Object.fromEntries(ids.map(id=>[id,0]));
 function normalize(raw){const result=empty();let unlocked=true;for(const id of ids){const n=raw?.[id];result[id]=unlocked&&Number.isSafeInteger(n)?Math.max(0,Math.min(required,n)):0;unlocked=result[id]===required;}return result;}
 function available(progress,id){const i=ids.indexOf(id);return i>=0&&(i===0||ids.slice(0,i).every(k=>progress[k]===required));}
 function record(progress,id){const next=normalize(progress);if(available(next,id))next[id]=Math.min(required,next[id]+1);return next;}
 function step(id,cursor,direction){const pattern=patterns.find(p=>p.id===id);if(!pattern)return {cursor:0,match:null,wrong:false};const seq=pattern.sequence;cursor=Number.isInteger(cursor)&&cursor>=0&&cursor<seq.length?cursor:0;if(direction!==seq[cursor])return {cursor:direction===seq[0]?1:0,match:null,wrong:true};return cursor+1===seq.length?{cursor:0,match:id,wrong:false}:{cursor:cursor+1,match:null,wrong:false};}
 return {required,ids,empty,normalize,available,record,step};
})();
modules.profile=(()=>{
const { hasOwn, WIN_XP, levelForXP, baseStats, BESTIARY, checkedRoll, zoneById, zonesForEnemy, zoneAllows, randomArenaZone, enemyById, emptyKills, enemyUnlocked } = modules.combat;
const { CATALOG, GEAR, equippedStats } = modules.economy;
const { ENERGY_MAX, ENERGY_COST, OVERDRIVE_ATTACK_BONUS, OVERDRIVE_HP_BONUS, newActivity, validActivity, refreshActivity, bonusActive, consumeEnergy, trainingStrike, scaledHP, baseHP } = modules.activity;
const { expeditionDefaults, validExpeditionFields, newExpedition, investigateSite, finishExpeditionFight } = modules.expedition;
// Keep the storage key so the 0.6 profile can be migrated in place.
const PROFILE_KEY='distortion.mvp.profile.v1';
function newProfile(now=0){return {version:4,mastery:modules.mastery.empty(),...expeditionDefaults(),location:'street',activeLocation:null,activity:newActivity(now),activeBoost:false,kills:emptyKills(),enemyLosses:emptyKills(),unassignedLosses:0,activeEnemy:null,name:'Выживший',sex:'male',characterCreated:false,level:1,xp:0,credits:100,hp:100,maxHp:100,items:{food:0,heal:2,power:1,guard:0},owned:[],equipment:Object.fromEntries(modules.economy.EQUIP_SLOTS.map(slot=>[slot,null])),wins:0,losses:0,sequence:0,active:null};}
function commonValid(p){return !!p&&typeof p.name==='string'&&['credits','hp','wins','losses','sequence'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)&&Number.isSafeInteger(p.maxHp)&&p.hp<=p.maxHp&&Object.keys(CATALOG).every(k=>Number.isSafeInteger(p.items?.[k])&&p.items[k]>=0)&&(p.active===null||(typeof p.active==='string'&&p.active==='local-'+p.sequence));}
function validCharacterName(name){return typeof name==='string'&&name===name.trim()&&name.length>=2&&name.length<=24&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(name);}
function validProfile(p){
 if(!['male','female'].includes(p?.sex)||typeof p.characterCreated!=='boolean'||(p.characterCreated&&!validCharacterName(p.name)))return false;
 if(!commonValid(p)||!validActivity(p.activity)||!validExpeditionFields(p)||typeof p.activeBoost!=='boolean'||(p.active===null&&p.activeBoost)||p.version!==4||!Number.isSafeInteger(p.xp)||p.xp<0||p.level!==levelForXP(p.xp)||p.maxHp!==baseStats(p.level).hp)return false;
 if(!p.kills||!BESTIARY.every(e=>Number.isSafeInteger(p.kills[e.id])&&p.kills[e.id]>=0)||BESTIARY.reduce((sum,e)=>sum+p.kills[e.id],0)!==p.wins||!(p.active===null?p.activeEnemy===null:enemyUnlocked(p,p.activeEnemy)))return false;
 if(!zoneById(p.location)||!(p.active===null?p.activeLocation===null:zoneAllows(p,p.activeLocation,p.activeEnemy)))return false;
 if(!p.enemyLosses||!BESTIARY.every(e=>Number.isSafeInteger(p.enemyLosses[e.id])&&p.enemyLosses[e.id]>=0)||!Number.isSafeInteger(p.unassignedLosses)||p.unassignedLosses<0||BESTIARY.reduce((sum,e)=>sum+p.enemyLosses[e.id],p.unassignedLosses)!==p.losses)return false;
 return Array.isArray(p.owned)&&new Set(p.owned).size===p.owned.length&&p.owned.every(id=>hasOwn(GEAR,id)&&(DEVELOPER_BUILD||GEAR[id].level<=p.level))&&p.equipment&&typeof p.equipment==='object'&&Object.keys(p.equipment).every(slot=>modules.economy.EQUIP_SLOTS.includes(slot))&&modules.economy.EQUIP_SLOTS.every(slot=>(slot!=='weapon'&&slot!=='armor'&&p.equipment[slot]===undefined)||p.equipment[slot]===null||(p.owned.includes(p.equipment[slot])&&GEAR[p.equipment[slot]].slot===slot));
}
function migrateProfile(p){
 if(p?.version===3)return {...p,version:4};
 if(p?.version===2)return {...p,version:4,kills:{...emptyKills(),sentinel:p.wins},activeEnemy:p.active===null?null:'sentinel'};
 if(p?.version!==1)return p;
 if(!commonValid(p)||p.level!==1||p.maxHp!==100||!Number.isSafeInteger(p.wins*WIN_XP))throw Error('invalid legacy save');
 const xp=p.wins*WIN_XP,level=levelForXP(xp),maxHp=baseStats(level).hp;
 return {...p,version:4,kills:{...emptyKills(),sentinel:p.wins},activeEnemy:p.active===null?null:'sentinel',xp,level,maxHp,hp:p.hp===0?0:p.hp+maxHp-p.maxHp,owned:['basicBlade','lightArmor'],equipment:{weapon:'basicBlade',armor:'lightArmor'}};
}
function loadProfile(store,now=Date.now()){try{const raw=store.getItem(PROFILE_KEY);if(raw===null)return {profile:newProfile(now),warning:''};const original=JSON.parse(raw),migrated=migrateProfile(original),activityProfile=migrated&&migrated.activity===undefined?{...migrated,activity:newActivity(now),activeBoost:false}:migrated,legacy=activityProfile&&activityProfile.expeditionSeq===undefined?{...activityProfile,...expeditionDefaults()}:activityProfile,historyProfile=legacy&&legacy.enemyLosses===undefined&&legacy.unassignedLosses===undefined?{...legacy,enemyLosses:emptyKills(),unassignedLosses:legacy.losses}:legacy,characterProfile=historyProfile&&historyProfile.characterCreated===undefined?{...historyProfile,sex:'male',characterCreated:false}:historyProfile,p=characterProfile&&characterProfile.location===undefined?{...characterProfile,location:'street',activeLocation:null,active:null,activeEnemy:null,activeBoost:false,expedition:null}:characterProfile;if(p&&p.kills&&p.enemyLosses){for(const e of BESTIARY.slice(4)){if(p.kills[e.id]===undefined)p.kills[e.id]=0;if(p.enemyLosses[e.id]===undefined)p.enemyLosses[e.id]=0;}}if(p&&[20,30,40,50].includes(p.level)&&p.maxHp===baseStats(p.level).hp&&Number.isSafeInteger(p.xp)&&levelForXP(p.xp)>p.level){const oldMax=p.maxHp;p.level=levelForXP(p.xp);p.maxHp=baseStats(p.level).hp;p.hp=p.hp===0?0:p.hp+p.maxHp-oldMax;}if(!validProfile(p))throw Error('invalid save');const migratedGear=modules.economy.migrateR10Gear(p);const interrupted=original.active!==null;return {profile:{...migratedGear.profile,mastery:modules.mastery.normalize(p.mastery),activity:refreshActivity(p.activity,now),expedition:interrupted?null:p.expedition,active:null,activeEnemy:null,activeLocation:null,activeBoost:false},warning:[migratedGear.changed?'Старое снаряжение сохранено в архиве профиля; надетые предметы заменены доступными аналогами R10. Характеристики могли измениться.':'',original.version===1?'Профиль обновлён. Опыт начислен за прежние победы.':original.version===2?'Профиль обновлён. Победы над Sentinel сохранены.':'',interrupted?'Незавершённый бой закрыт. Потраченные предметы и полученный урон сохранены.':''].filter(Boolean).join(' ')};}catch{return {profile:newProfile(now),warning:'Сохранение недоступно или повреждено. Запущен новый локальный профиль.'};}}
function saveProfile(store,p){try{store.setItem(PROFILE_KEY,JSON.stringify(p));return true;}catch{return false;}}
const reject=(p,reason)=>({ok:false,profile:p,reason});
const accept=p=>({ok:true,profile:p});
function buy(p,id){
 if(p.active)return reject(p,'Сначала завершите бой.');
 if(!hasOwn(CATALOG,id))return reject(p,'Неизвестный предмет.');
 const price=CATALOG[id].price;if(!DEVELOPER_BUILD&&p.credits<price)return reject(p,'Недостаточно кредитов.');
 return accept({...p,credits:p.credits-(DEVELOPER_BUILD?0:price),items:{...p.items,[id]:p.items[id]+1}});
}
function buyGear(p,id){
 if(p.active)return reject(p,'Сначала завершите бой.');
 if(!hasOwn(GEAR,id)||!modules.economy.activeGear(id))return reject(p,'Предмет находится в архиве.');
 const g=GEAR[id];if(p.owned.includes(id))return reject(p,'Предмет уже куплен.');
 if(!DEVELOPER_BUILD&&p.level<g.level)return reject(p,'Требуется уровень '+g.level+'.');
 if(!DEVELOPER_BUILD&&p.credits<g.price)return reject(p,'Недостаточно кредитов.');
 return accept({...p,credits:p.credits-(DEVELOPER_BUILD?0:g.price),owned:[...p.owned,id]});
}
function equipGear(p,id){
 if(p.active)return reject(p,'Сначала завершите бой.');
 if(!hasOwn(GEAR,id)||!modules.economy.activeGear(id)||!p.owned.includes(id)||(!DEVELOPER_BUILD&&p.level<GEAR[id].level))return reject(p,'Предмет недоступен.');
 return accept({...p,equipment:{...p.equipment,[GEAR[id].slot]:id}});
}
function resalePrice(kind,id){const g=kind==='gear'?GEAR[id]:kind==='supply'?CATALOG[id]:null;return kind==='cosmetic'&&hasOwn(modules.expedition.COSMETICS,id)?10:g?Math.floor(g.price/2):0;}
function disposeItem(p,kind,id,sell){
 if(p.active)return reject(p,'Сначала завершите бой.');
 const price=sell?resalePrice(kind,id):0;
 if(sell&&(!price||!Number.isSafeInteger(p.credits+price)))return reject(p,'Этот предмет нельзя продать.');
 let next;
 if(kind==='gear'){
  if(!hasOwn(GEAR,id)||!p.owned.includes(id)||p.equipment[GEAR[id].slot]===id||['basicBlade','lightArmor'].includes(id))return reject(p,'Этот предмет нельзя удалить.');
  next={...p,owned:p.owned.filter(x=>x!==id)};
 }else if(kind==='supply'){
  if(!hasOwn(CATALOG,id)||p.items[id]<1)return reject(p,'Предмета нет в рюкзаке.');
  next={...p,items:{...p.items,[id]:p.items[id]-1}};
 }else if(kind==='cosmetic'){
  if(!p.cosmetics.includes(id))return reject(p,'Предмета нет в рюкзаке.');
  next={...p,cosmetics:p.cosmetics.filter(x=>x!==id)};
 }else return reject(p,'Неизвестный предмет.');
 return accept({...next,credits:p.credits+price});
}
function unequipGear(p,slot){if(p.active||!modules.economy.EQUIP_SLOTS.includes(slot)||p.equipment[slot]==null)return reject(p,'Снять предмет сейчас нельзя.');return accept({...p,equipment:{...p.equipment,[slot]:null}});}
function changeIdentity(p,name,sex){if(p.active||!validCharacterName(name)||!['male','female'].includes(sex))return reject(p,'Имя: от 2 до 24 символов. Выбери внешность.');return accept({...p,name,sex});}
// Provisional recovery prices, separate from the battle economy.
const RECOVERY=Object.freeze({hpAmount:30,hpCost:10,energyAmount:20,energyCost:100});
function recoverHP(p){if(p.active||p.hp===0||p.hp>=p.maxHp||p.credits<RECOVERY.hpCost)return reject(p,'Лечение сейчас недоступно.');return accept({...p,hp:Math.min(p.maxHp,p.hp+RECOVERY.hpAmount),credits:p.credits-RECOVERY.hpCost});}
function recoverEnergy(p,now=Date.now()){const a=refreshActivity(p.activity,now);if(p.active||a.energy===ENERGY_MAX||p.credits<RECOVERY.energyCost)return reject(p,'Восстановление энергии сейчас недоступно.');const energy=Math.min(ENERGY_MAX,a.energy+RECOVERY.energyAmount);return accept({...p,credits:p.credits-RECOVERY.energyCost,activity:{...a,energy,energyAt:energy===ENERGY_MAX?a.clock:a.energyAt}});}
function eat(p){
 if(p.active||p.items.food<1||p.hp>=p.maxHp)return reject(p,'Паёк недоступен или здоровье полное.');
 return accept({...p,hp:Math.min(p.maxHp,p.hp+15),items:{...p.items,food:p.items.food-1}});
}
function healOutside(p){if(p.active||p.items.heal<1||p.hp>=p.maxHp)return reject(p,'Лечение недоступно.');return accept({...p,hp:Math.min(p.maxHp,p.hp+30),items:{...p.items,heal:p.items.heal-1}});}
function rest(p){return p.active||p.hp!==0?reject(p,'Экстренное восстановление доступно только после поражения.'):accept({...p,hp:p.maxHp});}
function beginExpedition(p,now=Date.now()){
 if(p.active||p.expedition||p.hp<=0)return reject(p,'Вылазка недоступна.');
 if(DEVELOPER_BUILD&&p.hp===0)p={...p,hp:p.maxHp};const charge=DEVELOPER_BUILD?{ok:true,activity:refreshActivity(p.activity,now),boost:bonusActive(p.activity,now)}:consumeEnergy(p.activity,now);if(!charge.ok)return reject(p,'Недостаточно энергии.');
 return accept(newExpedition({...p,activity:charge.activity}));
}
function exploreExpedition(p,id,rng=Math.random){return investigateSite(p,id,rng);}
function leaveExpedition(p){return p.active||!p.expedition?reject(p,'Сейчас нельзя вернуться.'):accept({...p,expedition:null});}
function encounterBlockReason(p,enemyId='sentinel',now=Date.now()){
 if(p.active)return 'Сначала завершите текущий бой.';
 if(!DEVELOPER_BUILD&&p.hp<=0)return 'Здоровье 0 HP. Восстановите здоровье перед боем.';
 if(p.expedition&&p.expedition.pending?.enemy!==enemyId)return 'Завершите текущую вылазку.';
 if(!enemyById(enemyId))return 'Неизвестный противник.';if(!enemyUnlocked(p,enemyId))return 'Глава '+modules.combat.enemyChapter(enemyId)+' откроется с '+(modules.combat.enemyChapter(enemyId)*10)+' уровня после завершения предыдущих глав.';
 if(!zonesForEnemy(enemyId).length)return 'Нет подходящего места для боя.';
 const a=refreshActivity(p.activity,now);if(!DEVELOPER_BUILD&&!bonusActive(a,now)&&a.energy<ENERGY_COST)return 'Недостаточно энергии: '+a.energy+' / '+ENERGY_COST+'.';
 return '';
}
function beginEncounter(p,enemyId='sentinel',now=Date.now(),rng=Math.random){
 const reason=encounterBlockReason(p,enemyId,now);if(reason)return reject(p,reason);
 if(DEVELOPER_BUILD&&p.hp===0)p={...p,hp:p.maxHp};const charge=DEVELOPER_BUILD?{ok:true,activity:refreshActivity(p.activity,now),boost:bonusActive(p.activity,now)}:consumeEnergy(p.activity,now);if(!charge.ok)return reject(p,'Недостаточно энергии.');
 const zone=randomArenaZone(enemyId,rng);if(!zone)return reject(p,'Нет подходящего места для боя.');
 const sequence=p.sequence+1;return accept({...p,activity:charge.activity,activeBoost:charge.boost,sequence,active:'local-'+sequence,activeEnemy:enemyId,location:zone.id,activeLocation:zone.id});
}
function currentStats(p,now=Date.now()){
 const stats=equippedStats(p),boost=p.active?p.activeBoost:bonusActive(p.activity,now);
 return {...stats,hp:scaledHP(stats.hp,stats.hp,boost),attack:boost?stats.attack+OVERDRIVE_ATTACK_BONUS:stats.attack};
}
function currentHP(p,now=Date.now()){return scaledHP(p.hp,p.maxHp,p.active?p.activeBoost:bonusActive(p.activity,now));}
function practice(p,now,rng=Math.random,lessonMatch=null){if(p.active||p.expedition)return {...reject(p,'Сначала вернитесь в город.'),granted:false};const r=trainingStrike(p.activity,now,rng);return r.ok?{...accept({...p,activity:r.activity,mastery:modules.mastery.record(p.mastery,lessonMatch)}),granted:r.granted}:{...reject(p,'Слишком быстро.'),granted:false};}
function fighterFromProfile(p){
 return {id:'outlaw',...currentStats(p),items:{food:p.items.food,heal:p.items.heal,power:p.items.power,guard:p.items.guard}};
}
function syncEncounter(p,s,rng=Math.random){
 if(!p.active||p.active!==s.id)return reject(p,'Бой уже закрыт.');
 const encounter=enemyById(p.activeEnemy);
 if(!encounter||s.fighters.enemy.id!==encounter.id)return reject(p,'Противник не соответствует выбранному бою.');
 const f=s.fighters.hero,items={...p.items};
 if(!Number.isSafeInteger(f.hp)||f.hp<0||f.hp>scaledHP(p.maxHp,p.maxHp,p.activeBoost))return reject(p,'Некорректное здоровье.');
 for(const k of ['food','heal','power','guard']){if(!Number.isSafeInteger(f.items[k])||f.items[k]<0||f.items[k]>items[k])return reject(p,'Некорректный расход предметов.');items[k]=f.items[k];}
 const result={...p,hp:baseHP(f.hp,p.maxHp,p.activeBoost),items};
 if(s.winner==='hero'){
 const xp=p.xp+encounter.reward.xp,level=levelForXP(xp),maxHp=baseStats(level).hp;
 const chance=zoneById(p.activeLocation)?.medChance||0;if(chance&&checkedRoll(rng)<chance)items.heal++;
 return accept(finishExpeditionFight({...result,active:null,activeEnemy:null,activeLocation:null,activeBoost:false,kills:{...p.kills,[encounter.id]:p.kills[encounter.id]+1},wins:p.wins+1,credits:p.credits+encounter.reward.credits,xp,level,maxHp,hp:Math.min(maxHp,result.hp+maxHp-p.maxHp)},'hero',rng));
 }
 if(s.winner==='enemy')return accept(finishExpeditionFight({...result,active:null,activeEnemy:null,activeLocation:null,activeBoost:false,losses:p.losses+1,enemyLosses:{...p.enemyLosses,[encounter.id]:p.enemyLosses[encounter.id]+1}},'enemy',rng));
 return accept(result);
}

return { PROFILE_KEY, newProfile, commonValid, validCharacterName, validProfile, migrateProfile, loadProfile, saveProfile, reject, accept, buy, buyGear, equipGear, unequipGear, resalePrice, disposeItem, changeIdentity, RECOVERY, recoverHP, recoverEnergy, eat, healOutside, rest, beginExpedition, exploreExpedition, leaveExpedition, encounterBlockReason, beginEncounter, currentStats, currentHP, practice, fighterFromProfile, syncEncounter };

})();
modules.navigation=(()=>{

// Explicit screen graph. Combat results return to their source, not a new battle.
const edges=Object.freeze({create:['hub'],hub:['arena','chapters','shop','equipment','profile','training','recovery','settings'],chapters:['hub','arena','story','settings'],arena:['hub','chapters','battle','settings','story'],battle:['result'],result:['arena','hub','story'],story:['arena','hub','chapters'],shop:['hub','settings'],equipment:['hub','settings'],profile:['hub','history','settings'],history:['hub','profile','settings'],settings:['hub','profile','arena','chapters','shop','equipment','recovery','history'],training:['hub'],recovery:['hub','settings']});
function nextScreen(current,target){return edges[current]?.includes(target)?target:current;}

return { edges, nextScreen };

})();
modules.graphic=(()=>{
// G5 adapter. The existing profile is the sole authority for the wardrobe.
// G4's rig/renderer/composer are bundled in this module scope at build time.
// G3: hierarchical 2D skeleton, linear blend skinning, planted-foot IK.
// Rest-space coordinates are shared with G2 textures, not with gameplay stats.
const REST={
 male:{pelvis:[160,219],spine:[160,166],chest:[160,108],neck:[160,77],head:[160,40],Lshoulder:[104,106],Lelbow:[84,176],Lwrist:[75,233],Lhand:[76,253],Rshoulder:[216,106],Relbow:[236,176],Rwrist:[244,233],Rhand:[244,250],Lhip:[132,238],Lknee:[113,344],Lankle:[101,451],Ltoe:[91,482],Rhip:[188,238],Rknee:[207,344],Rankle:[219,451],Rtoe:[229,482]},
 female:{pelvis:[160,217],spine:[160,166],chest:[160,112],neck:[160,84],head:[160,46],Lshoulder:[116,112],Lelbow:[96,179],Lwrist:[83,230],Lhand:[83,249],Rshoulder:[204,112],Relbow:[224,179],Rwrist:[237,230],Rhand:[237,245],Lhip:[135,237],Lknee:[117,344],Lankle:[105,452],Ltoe:[94,482],Rhip:[185,237],Rknee:[203,344],Rankle:[215,452],Rtoe:[226,482]}
};
const BONES=[['root','pelvis','spine'],['spine','spine','chest'],['chest','chest','neck'],['head','neck','head'],...['L','R'].flatMap(s=>[[s+'upper',s+'shoulder',s+'elbow'],[s+'fore',s+'elbow',s+'wrist'],[s+'hand',s+'wrist',s+'hand'],[s+'thigh',s+'hip',s+'knee'],[s+'shin',s+'knee',s+'ankle'],[s+'foot',s+'ankle',s+'toe']])];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b)=>[a[0]+b[0],a[1]+b[1]],len=a=>Math.hypot(...a),angle=a=>Math.atan2(a[1],a[0]),rot=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function matrix(restA,restB,newA,newB){const d=angle(sub(newB,newA))-angle(sub(restB,restA)),c=Math.cos(d),s=Math.sin(d);return [c,s,-s,c,newA[0]-c*restA[0]+s*restA[1],newA[1]-s*restA[0]-c*restA[1]];}
function point(m,p){return [m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];}
function kneeIK(hip,ankle,restHip,restKnee,restAnkle){let a=len(sub(restKnee,restHip)),b=len(sub(restAnkle,restKnee)),v=sub(ankle,hip),d=len(v);const u=[v[0]/d,v[1]/d],n=[-u[1],u[0]],rd=sub(restAnkle,restHip),rk=sub(restKnee,restHip);const sign=Math.sign(rd[0]*rk[1]-rd[1]*rk[0])||1;d=clamp(d,Math.abs(a-b)+.0001,a+b-.0001);const x=(a*a-b*b+d*d)/(2*d),h=Math.sqrt(Math.max(0,a*a-x*x))*sign;return add(hip,[u[0]*x+n[0]*h,u[1]*x+n[1]*h]);}
function pose(t,amplitude=1,gender='male',mode='idle'){
 const r=REST[gender],p={},m={},a=clamp(amplitude,0,1.2),b=Math.sin(t*2*Math.PI/4.2),s=Math.sin(t*2*Math.PI/6.7);const demo=mode==='guard'?(1-Math.cos(t*2*Math.PI/3.6))/2:0;
 // A small bend/weight transfer lowers the pelvis; ankles stay on the original floor.
 p.pelvis=add(r.pelvis,[2.8*a*s,(.5+.5*b)*1.8*a]);
 const rootAngle=.009*a*s,spineAngle=-.014*a*s,chestAngle=.009*a*s,headAngle=.022*a*Math.sin(t*.85+.3);
 for(const side of ['L','R']){const hi=side+'hip',kn=side+'knee',an=side+'ankle';const off=rot(sub(r[hi],r.pelvis),rootAngle),hx=p.pelvis[0]+off[0],maxLen=len(sub(r[kn],r[hi]))+len(sub(r[an],r[kn]))-.001;const minY=r[an][1]-Math.sqrt(Math.max(0,maxLen*maxLen-(r[an][0]-hx)**2))-off[1];p.pelvis[1]=Math.max(p.pelvis[1],minY);}
 p.spine=add(p.pelvis,rot(sub(r.spine,r.pelvis),rootAngle));
 p.chest=add(p.spine,rot(sub(r.chest,r.spine),spineAngle));p.neck=add(p.chest,rot(sub(r.neck,r.chest),chestAngle));p.head=add(p.neck,rot(sub(r.head,r.neck),headAngle));
 for(const side of ['L','R']){const dir=side==='L'?-1:1,sh=side+'shoulder',el=side+'elbow',wr=side+'wrist',ha=side+'hand',hi=side+'hip',kn=side+'knee',an=side+'ankle',to=side+'toe';
  p[sh]=add(p.chest,rot(sub(r[sh],r.chest),chestAngle));const upper=dir*(.018*b+.012*s-.09*demo)*a,fore=upper+dir*(.022*Math.sin(t*1.3+dir*.4)-.22*demo)*a,hand=fore+.009*a*s;
  p[el]=add(p[sh],rot(sub(r[el],r[sh]),upper));p[wr]=add(p[el],rot(sub(r[wr],r[el]),fore));p[ha]=add(p[wr],rot(sub(r[ha],r[wr]),hand));
  p[hi]=add(p.pelvis,rot(sub(r[hi],r.pelvis),rootAngle));p[an]=r[an].slice();p[to]=r[to].slice();p[kn]=kneeIK(p[hi],p[an],r[hi],r[kn],r[an]);
 }
 if(a===0)for(const k of Object.keys(r))p[k]=r[k].slice();
 for(const [id,f,to] of BONES)m[id]=matrix(r[f],r[to],p[f],p[to]);return {joints:p,matrices:m,rest:r,gender};
}
function segmentDistance(p,a,b){let v=sub(b,a),w=sub(p,a),u=clamp((w[0]*v[0]+w[1]*v[1])/(v[0]*v[0]+v[1]*v[1]),0,1);return len(sub(w,[u*v[0],u*v[1]]));}
// Soft weights over anatomical regions; wrist/weapon and soles have rigid anchors.
function weightsAt(x,y,g){const r=REST[g],s=x<160?'L':'R',dx=Math.abs(x-160);let ids;
 if(y<r.neck[1]-8) return [['head',1]];
 if(dx>66&&y>=r[s+'wrist'][1]+5&&y<278) return [[s+'hand',1]];
 if(y>r[s+'ankle'][1]+5) return [[s+'foot',1]];
 if(y>280) ids=[s+'thigh',s+'shin',s+'foot'];
 else if(dx> (g==='male'?47:43) && y>100 && y<282) ids=[s+'upper',s+'fore',s+'hand','chest','spine','root',s+'thigh'];
 else ids=['root','spine','chest','head',s+'thigh',s+'upper'];
 const scored=BONES.filter(([id])=>ids.includes(id)).map(([id,f,t])=>[id,1/Math.pow(9+segmentDistance([x,y],r[f],r[t]),3.4)]).sort((a,b)=>b[1]-a[1]).slice(0,3);
 const sum=scored.reduce((a,b)=>a+b[1],0);return scored.map(([id,w])=>[id,w/sum]);
}
class SkinMesh {
 constructor(g,step=24){this.gender=g;this.vertices=[];this.uv=[];this.indices=[];this.weights=[];let xs=[],ys=[];for(let x=0;x<320;x+=step)xs.push(x);xs.push(320);for(let y=0;y<510;y+=step)ys.push(y);ys.push(510);for(const y of ys)for(const x of xs){this.vertices.push(x,y);this.uv.push(x/320,y/510);this.weights.push(weightsAt(x,y,g));}const n=xs.length;for(let y=0;y<ys.length-1;y++)for(let x=0;x<n-1;x++){let i=y*n+x;this.indices.push(i,i+1,i+n,i+1,i+n+1,i+n);}this.uv=new Float32Array(this.uv);this.indices=new Uint16Array(this.indices);this.deformed=new Float32Array(this.vertices.length);}
 skin(p){for(let i=0;i<this.weights.length;i++){const x=this.vertices[i*2],y=this.vertices[i*2+1];let xx=0,yy=0;for(const [id,w] of this.weights[i]){const m=p.matrices[id];xx+=w*(m[0]*x+m[2]*y+m[4]);yy+=w*(m[1]*x+m[3]*y+m[5]);}this.deformed[i*2]=xx;this.deformed[i*2+1]=yy;}return this.deformed;}
}

// Renderer adapter: WebGL textured mesh with Canvas 2D triangle fallback.
// Weapon textures use full 320x510 rest-space canvases. Align the actual
// handle midpoint to the palm in that same space before applying the hand bone.
const PROFILE_GRIPS={
 male:{basic:[239,234,244,255,15],pulse:[240,240,244,255,8],arc:[240,240,244,255,9]},
 female:{basic:[232,229,237,250,15],pulse:[233,235,237,250,8],arc:[233,235,237,250,9]}
};
function gripTransform(g,key){const v=PROFILE_GRIPS[g]?.[key];if(!v)return [1,0,0,1,0,0];const [sx,sy,dx,dy,degrees]=v,a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return [c,s,-s,c,dx-c*sx+s*sy,dy-s*sx-c*sy];}
class MeshGL {
 constructor(canvas){this.canvas=canvas;const gl=this.gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:true});if(!gl)throw Error('WebGL unavailable');
 const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};const p=this.program=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,`attribute vec2 aPos,aUV;uniform vec2 size,offset;uniform float scale;varying vec2 uv;void main(){vec2 v=(aPos*scale+offset)/size;gl_Position=vec4(v.x*2.-1.,1.-v.y*2.,0.,1.);uv=aUV;}`));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 uv;uniform sampler2D tex;void main(){gl_FragColor=texture2D(tex,uv);}`));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);this.aPos=gl.getAttribLocation(p,'aPos');this.aUV=gl.getAttribLocation(p,'aUV');this.size=gl.getUniformLocation(p,'size');this.offset=gl.getUniformLocation(p,'offset');this.scale=gl.getUniformLocation(p,'scale');gl.uniform1i(gl.getUniformLocation(p,'tex'),0);this.pos=gl.createBuffer();this.uv=gl.createBuffer();this.idx=gl.createBuffer();this.bodyTex=gl.createTexture();this.weaponTex=gl.createTexture();gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);}
 upload(tex,img){const g=this.gl;g.bindTexture(g.TEXTURE_2D,tex);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img);for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);}
 set(body,weapon,mesh,grip){this.grip=grip;this.upload(this.bodyTex,body);if(weapon)this.upload(this.weaponTex,weapon);this.mesh=mesh;this.weapon=!!weapon;}
 drawPart(pos,uv,indices,tex){const g=this.gl;g.bindTexture(g.TEXTURE_2D,tex);g.bindBuffer(g.ARRAY_BUFFER,this.pos);g.bufferData(g.ARRAY_BUFFER,pos,g.DYNAMIC_DRAW);g.enableVertexAttribArray(this.aPos);g.vertexAttribPointer(this.aPos,2,g.FLOAT,false,0,0);g.bindBuffer(g.ARRAY_BUFFER,this.uv);g.bufferData(g.ARRAY_BUFFER,uv,g.STATIC_DRAW);g.enableVertexAttribArray(this.aUV);g.vertexAttribPointer(this.aUV,2,g.FLOAT,false,0,0);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,this.idx);g.bufferData(g.ELEMENT_ARRAY_BUFFER,indices,g.STATIC_DRAW);g.drawElements(g.TRIANGLES,indices.length,g.UNSIGNED_SHORT,0);}
 draw(p,w,h,x,y,ratio){const g=this.gl;g.viewport(0,0,w,h);g.clear(g.COLOR_BUFFER_BIT);g.useProgram(this.program);g.uniform2f(this.size,w,h);g.uniform2f(this.offset,x,y);g.uniform1f(this.scale,ratio);this.drawPart(this.mesh.skin(p),this.mesh.uv,this.mesh.indices,this.bodyTex);if(this.weapon){const v=new Float32Array([[0,0],[320,0],[0,510],[320,510]].flatMap(q=>point(p.matrices.Lhand,point(this.grip,q))));this.drawPart(v,new Float32Array([0,0,1,0,0,1,1,1]),new Uint16Array([0,1,2,1,3,2]),this.weaponTex);}}
}
class CharacterRenderer {
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:true});this.debug=false;this.last=null;this.meshes={};this.mode='Canvas 2D';const glCanvas=document.createElement('canvas');glCanvas.id='meshGL';glCanvas.setAttribute('aria-hidden','true');canvas.before(glCanvas);try{this.gpu=new MeshGL(glCanvas);this.mode='WebGL';}catch(e){glCanvas.remove();this.gpu=null;}this.glCanvas=glCanvas;this.shadow=document.createElement('div');this.shadow.className='contactShadow';(this.gpu?glCanvas:canvas).before(this.shadow);glCanvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.gpu=null;glCanvas.style.display='none';this.mode='Canvas 2D (fallback)';if(this.body)this.mesh=new SkinMesh(this.gender,24);});}
 resize(){const rect=this.canvas.getBoundingClientRect();const dpr=Math.min(window.devicePixelRatio||1,this.gpu?2:1.5);this.w=Math.max(1,Math.round(rect.width*dpr));this.h=Math.max(1,Math.round(rect.height*dpr));this.dpr=dpr;for(const c of [this.canvas,this.glCanvas]){if(c.width!==this.w)c.width=this.w;if(c.height!==this.h)c.height=this.h;}}
 setModel(body,weapon,g,key){this.grip=[1,0,0,1,0,0];this.body=body;this.weapon=weapon;this.gender=g;this.mesh=this.meshes[g]||(this.meshes[g]=new SkinMesh(g,24));if(this.gpu)this.gpu.set(body,weapon,this.mesh,this.grip);}
 draw(p){if(!this.mesh||!this.w||!this.h)return;const c=this.ctx,w=this.w,h=this.h,portrait=this.canvas.parentElement?.dataset.camera==='portrait',ratio=portrait?Math.min(h*.94/254,w*.98/245):Math.min(h*.89/510,w*.98/320),base=h*.94,x=w/2-160*ratio,y=portrait?h*.045:base-500*ratio;c.clearRect(0,0,w,h);if(this.gpu)this.gpu.draw(p,w,h,x,y,ratio);else this.drawCPU(p,x,y,ratio);
 if(this.debug){c.save();c.translate(x,y);c.scale(ratio,ratio);c.strokeStyle='#e7cb83';c.fillStyle='#ffebae';c.lineWidth=1.6/ratio*this.dpr;c.beginPath();for(const [,f,t] of BONES){c.moveTo(...p.joints[f]);c.lineTo(...p.joints[t]);}for(const s of ['L','R']){c.moveTo(...p.joints.chest);c.lineTo(...p.joints[s+'shoulder']);c.moveTo(...p.joints.pelvis);c.lineTo(...p.joints[s+'hip']);}c.stroke();for(const v of Object.values(p.joints)){c.beginPath();c.arc(...v,2.8/ratio*this.dpr,0,2*Math.PI);c.fill();}c.restore();}this.last=p;}
 drawCPU(p,x,y,s){const c=this.ctx,m=this.mesh,vs=m.vertices,d=m.skin(p);c.save();c.translate(x,y);c.scale(s,s);for(let j=0;j<m.indices.length;j+=3){const i=m.indices[j]*2,k=m.indices[j+1]*2,l=m.indices[j+2]*2;const ax=vs[i],ay=vs[i+1],bx=vs[k],by=vs[k+1],cx=vs[l],cy=vs[l+1];const A=d[i],B=d[i+1],C=d[k],D=d[k+1],E=d[l],F=d[l+1];const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);const aa=((C-A)*(cy-ay)-(E-A)*(by-ay))/det,cc=((E-A)*(bx-ax)-(C-A)*(cx-ax))/det,bb=((D-B)*(cy-ay)-(F-B)*(by-ay))/det,dd=((F-B)*(bx-ax)-(D-B)*(cx-ax))/det;c.save();c.beginPath();c.moveTo(A,B);c.lineTo(C,D);c.lineTo(E,F);c.closePath();c.clip();c.transform(aa,bb,cc,dd,A-aa*ax-cc*ay,B-bb*ax-dd*ay);c.drawImage(this.body,0,0);c.restore();}if(this.weapon){c.save();c.transform(...p.matrices.Lhand);c.drawImage(this.weapon,0,0);c.restore();}c.restore();}
}

// Independent slots: no outfit image is ever selected at runtime.
const SLOTS={torso:['Без брони','Полевая куртка','Разгрузка «Сталкер»','Тяжёлый панцирь'],arms:['Без защиты','Наручи'],legs:['Без защиты','Наколенники','Бронезащита ног'],weapon:['Без оружия','Мачете','Тяжёлый клинок']};
const PRESETS=[{torso:0,arms:0,legs:0,weapon:0},{torso:1,arms:0,legs:0,weapon:1},{torso:2,arms:0,legs:1,weapon:1},{torso:3,arms:1,legs:2,weapon:2}];
const SLOT_NAMES={torso:'Корпус',arms:'Предплечья',legs:'Ноги',weapon:'Оружие'};
function validEquipment(e){return Object.keys(SLOTS).every(k=>Number.isInteger(e[k])&&e[k]>=0&&e[k]<SLOTS[k].length)}
class EquipmentComposer {
 constructor(images){this.images=images;this.canvas=document.createElement('canvas');this.canvas.width=320;this.canvas.height=510;this.ctx=this.canvas.getContext('2d');this.body=document.createElement('canvas');this.body.width=320;this.body.height=510;this.layers=[];}
 compose(g,e){if(!['male','female'].includes(g)||!validEquipment(e))throw Error('Неверная экипировка');const b=this.body.getContext('2d');const c=this.ctx;b.clearRect(0,0,320,510);b.globalCompositeOperation='source-over';b.drawImage(this.images[g+'_base'],0,0);this.layers=['base'];
 for(const k of ['torso','arms','legs']){if(!e[k])continue;const key=g+'_'+k+e[k];b.globalCompositeOperation='destination-out';b.drawImage(this.images[key+'_mask'],0,0);b.globalCompositeOperation='lighter';b.drawImage(this.images[key],0,0);b.globalCompositeOperation='source-over';this.layers.push(k+e[k]);}
 c.clearRect(0,0,320,510);if(e.weapon){c.drawImage(this.images[g+'_weapon'+e.weapon],0,0);this.layers.unshift('weapon'+e.weapon);}c.drawImage(this.body,0,0);return this.canvas;
 }
}

const ASSETS={"battle_bulwark":"assets/legacy/7abd4b109f5fe83b95ff.webp","battle_clinic":"assets/legacy/31d5d40c95571741c680.webp","battle_raider":"assets/legacy/005361c3033a2c847209.webp","battle_reaper":"assets/legacy/1b370b1e0a79a7798da1.webp","battle_sentinel":"assets/legacy/5fa6eb91cf94176cc2c7.webp","battle_tunnel":"assets/legacy/40d5b7be3745b34fc49f.webp","bulwark":"assets/legacy/f10bc89d8bf9f34ccb1b.webp","bunker":"assets/legacy/5dd602589e9b5fbddb61.jpeg","city":"assets/legacy/c1ff8cbffad755dd3502.webp","female_aegisArmor":"assets/legacy/29897789791171225442.webp","female_arcBlade":"assets/legacy/f2be06edb91f2a89a0c6.webp","female_arms1":"assets/legacy/47f548c7b402a16d4915.webp","female_arms1_mask":"assets/legacy/7d336b13384da7bbd1b4.png","female_base":"assets/legacy/9961ef16624a97b334b6.webp","female_basicBlade":"assets/legacy/349c74a1acb2d4d52ce9.webp","female_create":"assets/legacy/8b0bab27850ca53517d2.webp","female_legs1":"assets/legacy/e99f8e7842820bb44f15.webp","female_legs1_mask":"assets/legacy/f7758085924edb22cd1f.png","female_legs2":"assets/legacy/58e1523c1256e7cbb282.webp","female_legs2_mask":"assets/legacy/9aba97ea302310674d56.png","female_lightArmor":"assets/legacy/b4ce47b55b89906e1200.webp","female_pulseBlade":"assets/legacy/80ab17b5cdcfb50ecadc.webp","female_tacticalArmor":"assets/legacy/9ef62985ca6dcd84052a.webp","female_torso1":"assets/legacy/0f5f3868a716e60cb233.webp","female_torso1_mask":"assets/legacy/70db1ba057af343eb986.png","female_torso2":"assets/legacy/edeaba7ab622aa44cdd7.webp","female_torso3":"assets/legacy/98411d0bdc3889caf51b.webp","female_weapon1":"assets/legacy/1ac755964d426bd92969.webp","female_weapon2":"assets/legacy/582a356d864084e190c4.webp","female_weapon3":"assets/legacy/16231eb5ae1c43881e35.webp","grip_front":"assets/legacy/3e7de5cfb29ccd2350d2.png","grip_rear":"assets/legacy/e0a721a712dd7d850dd3.png","male_aegisArmor":"assets/legacy/80797feda48e3abbee3d.webp","male_arms1":"assets/legacy/8262fdb8ed4e089bedf1.webp","male_arms1_mask":"assets/legacy/0eb106e04494df7e9672.png","male_base":"assets/legacy/7f1397d6efd637b57260.webp","male_basicBlade":"assets/legacy/724bddbb5c9453709291.webp","male_create":"assets/legacy/93fac6d6263e1628a7d7.webp","male_legs1":"assets/legacy/c9577ca679ba8aef883e.webp","male_legs2":"assets/legacy/43edb2fe1fa6f05a2a53.webp","male_lightArmor":"assets/legacy/6f6b5786e83b686cbf1a.webp","male_pulseBlade":"assets/legacy/894a52f613ca9895a8fd.webp","male_tacticalArmor":"assets/legacy/e3e0a2904442349cb6c7.webp","male_torso1":"assets/legacy/38e89e558784c2ce8142.webp","male_torso1_mask":"assets/legacy/aaa8a835ee8c0a2703a1.png","male_torso2":"assets/legacy/bfe0348ecadd0e54db74.webp","male_torso3":"assets/legacy/2ad3223a0f794f8698c3.webp","male_weapon1":"assets/legacy/82623edefad103a95190.webp","male_weapon2":"assets/legacy/3aa8c77ced3c9729dc20.webp","male_weapon3":"assets/legacy/3829522742f992bf9257.webp","profile_bulwark_body":"assets/legacy/1397873e9bb3d940ca8e.webp","profile_bulwark_limb":"assets/legacy/8025eb1efd571cc7260f.webp","profile_female_aegis_body":"assets/legacy/ca34f7d25b38a549e65b.png","profile_female_aegis_fingers":"assets/legacy/e943245252330a23e710.png","profile_female_aegis_limb":"assets/legacy/77e400ca5859005994e5.png","profile_female_heavy_body":"assets/legacy/30da2991caaa87c42450.png","profile_female_heavy_fingers":"assets/legacy/fd39ac03a5abd88bf562.png","profile_female_heavy_limb":"assets/legacy/07b16d24e7d8b89a6431.png","profile_female_outlaw_body":"assets/legacy/e1c48e9092d1d1e202c8.png","profile_female_outlaw_fingers":"assets/legacy/739a0b0b45901a30cc62.png","profile_female_outlaw_limb":"assets/legacy/a41577b5c0a1a6b155b8.png","profile_female_unarmored_body":"assets/legacy/e99ed7e8883d1cc0cc93.png","profile_female_unarmored_fingers":"assets/legacy/2bdf6ce0979b05159612.png","profile_female_unarmored_limb":"assets/legacy/1e5a9d6b4a5a6a32b466.png","profile_male_aegis_body":"assets/legacy/1e78f083ab180a856df4.png","profile_male_aegis_fingers":"assets/legacy/321bc49bb6253decec89.png","profile_male_aegis_limb":"assets/legacy/935435ee710eacd15c3b.png","profile_male_heavy_body":"assets/legacy/ea1bb200934ae66b3fd0.png","profile_male_heavy_fingers":"assets/legacy/8a9718e070d6deb3de58.png","profile_male_heavy_limb":"assets/legacy/41c9bfd23aef2ea31ee9.png","profile_male_outlaw_body":"assets/legacy/ba112364db2fbdee9051.png","profile_male_outlaw_fingers":"assets/legacy/b0139d1de16c0659bf33.png","profile_male_outlaw_limb":"assets/legacy/d12065ea676e34504d8c.png","profile_male_unarmored_body":"assets/legacy/35342fc08391038b55e6.png","profile_male_unarmored_fingers":"assets/legacy/50098099f74bb5c3e508.png","profile_male_unarmored_limb":"assets/legacy/d3aa4e0c9b53264b14cb.png","profile_raider_body":"assets/legacy/50e00d10a78982a48e10.webp","profile_raider_limb":"assets/legacy/975f14956343ef391849.webp","profile_reaper_body":"assets/legacy/3ee6d1dce7bdf141d6e0.webp","profile_reaper_limb":"assets/legacy/be6bef1b2993b899afc6.webp","profile_sentinel_body":"assets/legacy/f9dd5d2260bd3ef87283.webp","profile_sentinel_limb":"assets/legacy/8f0d7fd55bb8d49ae8c6.webp","profile_weapon2":"assets/legacy/7e0fa9e19abaeef6993e.webp","raider":"assets/legacy/18657154edd24aa91c2d.webp","reaper":"assets/legacy/2c40480c7a61b395f4b4.webp","sentinel":"assets/legacy/e64ccf59d49a26dd1e17.webp","shelter":"assets/legacy/ca596f4ec6f2b89ddc35.webp","training_dummy":"assets/legacy/3e893b56cbbcaa511518.png"};
Object.assign(ASSETS,{"profile_scavenger_body":"assets/legacy/813a1b19ef996c5eb010.webp","profile_scavenger_limb":"assets/legacy/04bcb03aab1a1ed498d0.webp","scavenger":"assets/legacy/06c16b5d9d29c74960a1.webp","profile_stalker_body":"assets/legacy/d24b2122b3321f02d1a1.webp","profile_stalker_limb":"assets/legacy/6d7ee833dcf6fe064458.webp","stalker":"assets/legacy/8a422fe967714248f23c.webp","profile_carapace_body":"assets/legacy/f5a778a5620420e45521.webp","profile_carapace_limb":"assets/legacy/271c0e5162a713407388.webp","carapace":"assets/legacy/23e68bc7b9b46f6cbf8f.webp","profile_ravager_body":"assets/legacy/8a698756f219f0a64fd4.webp","profile_ravager_limb":"assets/legacy/7d37495bba9102d1758c.webp","ravager":"assets/legacy/953acb1585e69718277f.webp","profile_hollow_body":"assets/legacy/c22129fc01a611c927f9.webp","profile_hollow_limb":"assets/legacy/e6f82a197cd8a926fbbb.webp","hollow":"assets/legacy/152621885bd546e02858.webp","profile_abomination_body":"assets/legacy/5d5159ffde6c0396d1bb.webp","profile_abomination_limb":"assets/legacy/a2a1b9c5d4977afa14b3.webp","abomination":"assets/legacy/e7656b555e09350c1052.webp","profile_nightmare_body":"assets/legacy/b96d474c7905314a71d9.webp","profile_nightmare_limb":"assets/legacy/d43e6d3de5a5f4fecd37.webp","nightmare":"assets/legacy/e0d13be7251ef82d43ab.webp","profile_herald_body":"assets/legacy/3831b8eaa4ddeeaef976.webp","profile_herald_limb":"assets/legacy/93aee49fa855a72b281f.webp","herald":"assets/legacy/1a2be0810ad6cb5864ba.webp"});
ASSETS["female_torso2_mask"]=ASSETS["female_torso1_mask"];
ASSETS["female_torso3_mask"]=ASSETS["female_torso1_mask"];
ASSETS["header"]=document.querySelector(".sc-banner img").getAttribute("src");
ASSETS["male_arcBlade"]=ASSETS["female_arcBlade"];
ASSETS["male_legs1_mask"]=ASSETS["female_legs1_mask"];
ASSETS["male_legs2_mask"]=ASSETS["female_legs2_mask"];
ASSETS["male_torso2_mask"]=ASSETS["male_torso1_mask"];
ASSETS["male_torso3_mask"]=ASSETS["male_torso1_mask"];
ASSETS["profile_weapon1"]=ASSETS["male_pulseBlade"];
ASSETS["profile_weapon3"]=ASSETS["male_basicBlade"];

Object.assign(ASSETS,{"profile_starved_body":"assets/legacy/85cc3ac770dfb7d67c92.webp","profile_starved_limb":"assets/legacy/73334dd86d911b97e9ef.webp","starved":"assets/legacy/868460b7d65aa1f16008.webp","profile_grainhound_body":"assets/legacy/e1f2ddb1a6cf18516042.webp","profile_grainhound_limb":"assets/legacy/ff27c80768d57a73e138.webp","grainhound":"assets/legacy/98742144d9fac1a372c0.webp","profile_huskwalker_body":"assets/legacy/faa8e948e67031f2fd64.webp","profile_huskwalker_limb":"assets/legacy/46f8f8973475809d6a2e.webp","huskwalker":"assets/legacy/fb9d86de3fa5013b54ad.webp","profile_soulleech_body":"assets/legacy/b1ba543d4f70198fa462.webp","profile_soulleech_limb":"assets/legacy/f8ed4632a5d621ad3e5e.webp","soulleech":"assets/legacy/2242c0c03688bc6fa873.webp","profile_faminekeeper_body":"assets/legacy/026707001178671324ff.webp","profile_faminekeeper_limb":"assets/legacy/ab196e618a74a9309889.webp","faminekeeper":"assets/legacy/0bcdd1a53300ac0922de.webp","profile_famine_body":"assets/legacy/82083c861efb42afa6de.webp","profile_famine_limb":"assets/legacy/f63110e144d0663b3fa4.webp","famine":"assets/legacy/3e24f736bf414ed7720a.webp","male_harvestBlade":"assets/legacy/447c73eb8b9334c9be76.webp","female_harvestBlade":"assets/legacy/447c73eb8b9334c9be76.webp","male_ashBlade":"assets/legacy/5cbc40641a5e08e8585e.webp","female_ashBlade":"assets/legacy/5cbc40641a5e08e8585e.webp","male_vaultArmor":"assets/legacy/3d202b3a185435d80eee.webp","female_vaultArmor":"assets/legacy/a8a2ec936d2c7bbe2831.webp","male_reaperArmor":"assets/legacy/bfd077833e57249627ae.webp","female_reaperArmor":"assets/legacy/ee9e674cc085409ea621.webp","battle_deadfields":"assets/legacy/fd1d09493ab5add92ef6.webp","battle_grainvault":"assets/legacy/6347f06975e7f33acca3.webp"});
Object.assign(ASSETS,{"profile_mourner_body":"assets/legacy/43b05a1a8cda5b79581f.webp","profile_mourner_limb":"assets/legacy/1cbd03d7649bbc8edb3f.webp","mourner":"assets/legacy/4aa5dded9ab4f6be614d.webp","profile_gravehound_body":"assets/legacy/c3361c1f3e1bc46148cc.webp","profile_gravehound_limb":"assets/legacy/d9172f24b1459be7f8c3.webp","gravehound":"assets/legacy/8492ae7eadd5e4b70bd4.webp","profile_ossuary_body":"assets/legacy/555292127e6f1453e4ba.webp","profile_ossuary_limb":"assets/legacy/97ad84b4bb025d81729e.webp","ossuary":"assets/legacy/52db584b432cfde8561c.webp","profile_veil_body":"assets/legacy/5af28536fd12a4378814.webp","profile_veil_limb":"assets/legacy/380b94c79a7e82fe8550.webp","veil":"assets/legacy/903e3a72dea51218183f.webp","profile_gravekeeper_body":"assets/legacy/ae0a7e7845d894d2e81b.webp","profile_gravekeeper_limb":"assets/legacy/c9a3ef314395ea9e4b33.webp","gravekeeper":"assets/legacy/fa0ae6a0550544c745f0.webp","profile_death_body":"assets/legacy/fb6c824e84f95e1330c9.webp","profile_death_limb":"assets/legacy/b669f36628471b557c0b.webp","death":"assets/legacy/cba4c1e04eed3c966c30.webp","male_graveBlade":"assets/legacy/f5d1de1331098913c0bc.webp","female_graveBlade":"assets/legacy/f5d1de1331098913c0bc.webp","male_mistArmor":"assets/legacy/bff8201721934c7fd4b2.webp","female_mistArmor":"assets/legacy/b65c7c59c59f52b86ba7.webp","male_silenceBlade":"assets/legacy/580238a5f2046c3155f8.webp","female_silenceBlade":"assets/legacy/580238a5f2046c3155f8.webp","male_deathArmor":"assets/legacy/57bb2f0f7d5e05440d43.webp","female_deathArmor":"assets/legacy/cf2b56e55f9c441da0a3.webp","battle_silentcity":"assets/legacy/7b383964f67c05f089ab.webp","battle_necropolis":"assets/legacy/c0da2a0348688167af38.webp"});
const armorMap={outlaw:{torso:1,arms:0,legs:0},heavy:{torso:2,arms:0,legs:1},aegis:{torso:3,arms:1,legs:2},unarmored:{torso:0,arms:0,legs:0}};
const weaponMap={none:0,basic:3,pulse:1,arc:2};
function gearImage(id,sex){return globalThis.ISKAZHENIE_R10_GRAPHICS.icon(id,sex)||ASSETS[sex+'_'+id]||ASSETS['male_'+id];}
Object.assign(ASSETS,{"profile_dustwalker_body":"assets/legacy/f631cfdd13ba361d7f76.webp","profile_dustwalker_limb":"assets/legacy/b26d1eb15a879bc85857.webp","dustwalker":"assets/legacy/63209185e61c6bcd9107.webp","profile_carrionmaw_body":"assets/legacy/3cc59c405af6b7c40af8.webp","profile_carrionmaw_limb":"assets/legacy/84f17d9c9d3ae1017df3.webp","carrionmaw":"assets/legacy/21080507177e8d3c37aa.webp","profile_withered_body":"assets/legacy/f29811adb6f6e9a22add.webp","profile_withered_limb":"assets/legacy/1518414837aa0b8e6251.webp","withered":"assets/legacy/e55d99c925495e95b1a7.webp","profile_locust_body":"assets/legacy/5aac4c95e0c7e09565e8.webp","profile_locust_limb":"assets/legacy/b7dd165da8eae833e7e0.webp","locust":"assets/legacy/443373f65ed7a5e57c71.webp","profile_emptypriest_body":"assets/legacy/4ead3dcac7cf6d727847.webp","profile_emptypriest_limb":"assets/legacy/60d98f6f400ffbe40428.webp","emptypriest":"assets/legacy/05bc1e09476f91f0cdc0.webp","profile_hungerknight_body":"assets/legacy/82a63f4f4bd0026738ae.webp","profile_hungerknight_limb":"assets/legacy/5c3f7eb40a1d9dfd5e03.webp","hungerknight":"assets/legacy/a4af1a6aa2170d0430a4.webp","profile_mistwalker_body":"assets/legacy/34e6964722d5e4c44e2d.webp","profile_mistwalker_limb":"assets/legacy/0210e1390a897882cd91.webp","mistwalker":"assets/legacy/fdd105178a91d6ad5c54.webp","profile_bonegnawer_body":"assets/legacy/f2995fc48e602b9130a7.webp","profile_bonegnawer_limb":"assets/legacy/17ba200e6487cca18fce.webp","bonegnawer":"assets/legacy/0509787656a7fceb3dd2.webp","profile_cryptguard_body":"assets/legacy/e834481aaedf50633a15.webp","profile_cryptguard_limb":"assets/legacy/02040ba9c21d9e0e8ccc.webp","cryptguard":"assets/legacy/c6514edc8e33faaf5f82.webp","profile_ashenveil_body":"assets/legacy/942a3729f370b4743a14.webp","profile_ashenveil_limb":"assets/legacy/91ccd3852ac2bc73d80d.webp","ashenveil":"assets/legacy/a46ef661c2c20fd62160.webp","profile_bellkeeper_body":"assets/legacy/811a70a41e784df184bb.webp","profile_bellkeeper_limb":"assets/legacy/cfb51026082c15b305c2.webp","bellkeeper":"assets/legacy/221345275cefebd680c7.webp","profile_deathknight_body":"assets/legacy/7e5525e621cfc1490f90.webp","profile_deathknight_limb":"assets/legacy/d2377a878117cd8fd528.webp","deathknight":"assets/legacy/cbb1178abd50d4e42073.webp","profile_deserter_body":"assets/legacy/26dc0972b6ea369bced7.webp","profile_deserter_limb":"assets/legacy/9e65a0b26ba980f7483e.webp","deserter":"assets/legacy/6fa59e9c1a5dddeff22e.webp","profile_warhound_body":"assets/legacy/d4a6ae7ca288b4199494.webp","profile_warhound_limb":"assets/legacy/48e4500221cabe36f43d.webp","warhound":"assets/legacy/c631e2c9d3e038f514e8.webp","profile_ironrecruit_body":"assets/legacy/6c6687b5ae66f09a73f6.webp","profile_ironrecruit_limb":"assets/legacy/38b07bf966f9c86a989b.webp","ironrecruit":"assets/legacy/6f9c0450d4b59e2d6536.webp","profile_firebrand_body":"assets/legacy/ec5933e5c84d6bfe2186.webp","profile_firebrand_limb":"assets/legacy/ddf8c0740859cef8b857.webp","firebrand":"assets/legacy/4fbb94316bca8eaad180.webp","profile_trenchstalker_body":"assets/legacy/4d7aa68190cfadb38d6c.webp","profile_trenchstalker_limb":"assets/legacy/735f9e70a6efad117b43.webp","trenchstalker":"assets/legacy/59c30edbd7caa34df245.webp","profile_shrapnel_body":"assets/legacy/660d73628d382c8b9f67.webp","profile_shrapnel_limb":"assets/legacy/b3900438d0e1b2b46788.webp","shrapnel":"assets/legacy/c7f1357d625e6b41d8aa.webp","profile_siegebeast_body":"assets/legacy/6c6687b5ae66f09a73f6.webp","profile_siegebeast_limb":"assets/legacy/38b07bf966f9c86a989b.webp","siegebeast":"assets/legacy/6f9c0450d4b59e2d6536.webp","profile_bloodmarshal_body":"assets/legacy/ec5933e5c84d6bfe2186.webp","profile_bloodmarshal_limb":"assets/legacy/ddf8c0740859cef8b857.webp","bloodmarshal":"assets/legacy/4fbb94316bca8eaad180.webp","profile_ironlegion_body":"assets/legacy/8efff9636e1c6620ced4.webp","profile_ironlegion_limb":"assets/legacy/0a1d8b8a9d9d6453d3ed.webp","ironlegion":"assets/legacy/e418e7daca7b65259b01.webp","profile_warbrute_body":"assets/legacy/cfcad769bab180029512.webp","profile_warbrute_limb":"assets/legacy/0ca3f92328e99b5e0a7a.webp","warbrute":"assets/legacy/b72ebf1f4a8b710c44d4.webp","profile_warstandard_body":"assets/legacy/ddee13e133788280868e.webp","profile_warstandard_limb":"assets/legacy/669cfdd61264732895fd.webp","warstandard":"assets/legacy/e271d3c3650b091cb8a3.webp","profile_war_body":"assets/legacy/ec5933e5c84d6bfe2186.webp","profile_war_limb":"assets/legacy/ddf8c0740859cef8b857.webp","war":"assets/legacy/4fbb94316bca8eaad180.webp","profile_thrall_body":"assets/legacy/3ad69609a41fd5467d3f.webp","profile_thrall_limb":"assets/legacy/fc23b65a656678e2809f.webp","thrall":"assets/legacy/9cf74be3cfe900fad960.webp","profile_crownfang_body":"assets/legacy/59e1c893ec12bc877241.webp","profile_crownfang_limb":"assets/legacy/1006e5afef06042d80b5.webp","crownfang":"assets/legacy/0b2d50bcb507018b5f9d.webp","profile_oathkeeper_body":"assets/legacy/066ee819926115c85cca.webp","profile_oathkeeper_limb":"assets/legacy/e95cc75d1fb68d8e6e25.webp","oathkeeper":"assets/legacy/2c1011e5b35e688567e8.webp","profile_echo_body":"assets/legacy/1e2d111a667cb31cc7e2.webp","profile_echo_limb":"assets/legacy/48b579b2358d2dd21251.webp","echo":"assets/legacy/d768c5a24291e08b366d.webp","profile_chainwalker_body":"assets/legacy/3ad69609a41fd5467d3f.webp","profile_chainwalker_limb":"assets/legacy/fc23b65a656678e2809f.webp","chainwalker":"assets/legacy/9cf74be3cfe900fad960.webp","profile_dominion_body":"assets/legacy/ba7f087de609483207cf.webp","profile_dominion_limb":"assets/legacy/7cf9df79dbd374e634c0.webp","dominion":"assets/legacy/edb047a8c91281c7782e.webp","profile_crownshade_body":"assets/legacy/63b8176ffea3321355b2.webp","profile_crownshade_limb":"assets/legacy/020eddeed499cdcadeae.webp","crownshade":"assets/legacy/22817f41563ce2f74cf7.webp","profile_voidhound_body":"assets/legacy/b1784e71dccf282dae51.webp","profile_voidhound_limb":"assets/legacy/533aaf74441a1c5d07fc.webp","voidhound":"assets/legacy/286811ebaf03af7c56d0.webp","profile_whiteguard_body":"assets/legacy/4857381c0e7751070dc3.webp","profile_whiteguard_limb":"assets/legacy/18b2b6cede17680ab3ab.webp","whiteguard":"assets/legacy/eff4b48ea936e78d26bf.webp","profile_judicator_body":"assets/legacy/cffbf54346a23a3d6736.webp","profile_judicator_limb":"assets/legacy/0dc15adbd87a04b44d44.webp","judicator":"assets/legacy/e485e1c8ed47997ddf35.webp","profile_regent_body":"assets/legacy/066ee819926115c85cca.webp","profile_regent_limb":"assets/legacy/e95cc75d1fb68d8e6e25.webp","regent":"assets/legacy/2c1011e5b35e688567e8.webp","profile_conquest_body":"assets/legacy/1e2d111a667cb31cc7e2.webp","profile_conquest_limb":"assets/legacy/48b579b2358d2dd21251.webp","conquest":"assets/legacy/d768c5a24291e08b366d.webp","battle_frontline":"assets/legacy/4f5be8d349c4edf7d1a2.webp","battle_arsenal":"assets/legacy/2ef7e5275e5145de0863.webp","battle_occupied":"assets/legacy/95f1ead66e60d8c93a9d.webp","battle_citadel":"assets/legacy/11febb7f1c478b121bae.webp","male_warBlade":"assets/legacy/d9d224f15d26c2c28563.webp","female_warBlade":"assets/legacy/d9d224f15d26c2c28563.webp","male_warArmor":"assets/legacy/9d3cdd45864983160fc0.webp","female_warArmor":"assets/legacy/bd9c582ed0a6a7a3edd0.webp","male_marshalBlade":"assets/legacy/d9d224f15d26c2c28563.webp","female_marshalBlade":"assets/legacy/d9d224f15d26c2c28563.webp","male_marshalArmor":"assets/legacy/9d3cdd45864983160fc0.webp","female_marshalArmor":"assets/legacy/bd9c582ed0a6a7a3edd0.webp","male_crownBlade":"assets/legacy/d3a49c9ad7071f016b32.webp","female_crownBlade":"assets/legacy/d3a49c9ad7071f016b32.webp","male_crownArmor":"assets/legacy/ffadc1d7f9ce541b2f80.webp","female_crownArmor":"assets/legacy/9d5821bf8d009be69009.webp","male_sovereignBlade":"assets/legacy/d3a49c9ad7071f016b32.webp","female_sovereignBlade":"assets/legacy/d3a49c9ad7071f016b32.webp","male_sovereignArmor":"assets/legacy/ffadc1d7f9ce541b2f80.webp","female_sovereignArmor":"assets/legacy/9d5821bf8d009be69009.webp"});
Object.assign(ASSETS,{"profile_famine_body":"assets/legacy/e0da25063150ab39f128.webp","profile_famine_limb":"assets/legacy/1666ae16c48eb22601d7.webp","famine":"assets/legacy/0adcd9c3c945917f1823.webp","profile_death_body":"assets/legacy/77c3468bccfeb3d97363.webp","profile_death_limb":"assets/legacy/a1aa106894a3de539d60.webp","death":"assets/legacy/7e11cfac39b0011afad8.webp","profile_war_body":"assets/legacy/4843d12d4816bf339676.webp","profile_war_limb":"assets/legacy/4180daab09bc635880b2.webp","war":"assets/legacy/d5bfffe90f6c22dc36ba.webp","profile_conquest_body":"assets/legacy/6933ed0edc1e31289862.webp","profile_conquest_limb":"assets/legacy/2f6c4409448a39acb001.webp","conquest":"assets/legacy/962bd79c9d0ac592bfbb.webp","boss_portrait_famine":"assets/legacy/4b4beae7503db4013e47.webp","boss_portrait_death":"assets/legacy/2dcdcc774f33cba3bcc3.webp","boss_portrait_war":"assets/legacy/a72cb8cde40c82927680.webp","boss_portrait_conquest":"assets/legacy/b014e98108a7dba73888.webp"});
Object.assign(ASSETS,{"profile_scavenger_body":"assets/legacy/32a6e142c802f7b65286.webp","profile_scavenger_limb":"assets/legacy/eb7f48e4c78329fa152d.webp","scavenger":"assets/legacy/87acccb16d6953c1acfe.webp","profile_stalker_body":"assets/legacy/0b05ddedb31e166f2c8f.webp","profile_stalker_limb":"assets/legacy/6570f8a1cdadc6da894f.webp","stalker":"assets/legacy/8fa50d01fa701402881c.webp","profile_carapace_body":"assets/legacy/416a675a42bd01cefc12.webp","profile_carapace_limb":"assets/legacy/00b9ab5e98f8c8f6c3ce.webp","carapace":"assets/legacy/07c8e2cce699c1caba9b.webp","profile_ravager_body":"assets/legacy/76f794d55021686f48ae.webp","profile_ravager_limb":"assets/legacy/59d45a965d93287e77f8.webp","ravager":"assets/legacy/bc327e753b3009b4c389.webp"});
Object.assign(ASSETS,{"profile_famine_body":"assets/legacy/80d200fea72bafe93184.webp","profile_famine_limb":"assets/legacy/63442d79bafc810c56e5.webp","famine":"assets/legacy/4ced4aa7a30a25fe554d.webp","boss_portrait_famine":"assets/legacy/f86a14d530fd0b852d25.webp","profile_death_body":"assets/legacy/440c70a7473bf9dc5c28.webp","profile_death_limb":"assets/legacy/7e0866f1dc837da15759.webp","death":"assets/legacy/4c860c82d5015fa03315.webp","boss_portrait_death":"assets/legacy/b9afaf8a26199a00bdb1.webp","profile_war_body":"assets/legacy/ad7245ba256c6126b69e.webp","profile_war_limb":"assets/legacy/201710ff31bdbf3aab1c.webp","war":"assets/legacy/bd4a6c4e80ae0b8b85af.webp","boss_portrait_war":"assets/legacy/cbe382111fe076f574be.webp","profile_conquest_body":"assets/legacy/ace33af44210a116dce1.webp","profile_conquest_limb":"assets/legacy/8d0fb80dc99b52c3d2eb.webp","conquest":"assets/legacy/875c7a467790d4edadb0.webp","boss_portrait_conquest":"assets/legacy/dfb354e458284b8ca8d5.webp"});
Object.assign(ASSETS,{"profile_hollow_body":"assets/legacy/99148e0a92ed0f8d2a67.webp","profile_hollow_limb":"assets/legacy/987e69c5299fd85fb6b4.webp","hollow":"assets/legacy/5d223ed677bbeec3850a.webp","profile_abomination_body":"assets/legacy/0d96f83b3900bdb49264.webp","profile_abomination_limb":"assets/legacy/97627cbacc7510877773.webp","abomination":"assets/legacy/23e739d08ce862076246.webp","profile_nightmare_body":"assets/legacy/6bcd201035b0070beaed.webp","profile_nightmare_limb":"assets/legacy/d655f9e37934c7089252.webp","nightmare":"assets/legacy/7b50c57bc1469f2e3841.webp","profile_herald_body":"assets/legacy/3bbabbbdff992f325160.webp","profile_herald_limb":"assets/legacy/207f8adfd8cdec920a5f.webp","herald":"assets/legacy/0cb2f8b5e768d47fbce8.webp"});
Object.assign(ASSETS,{"profile_scavenger_body":"assets/legacy/a4433e8c549821067d74.webp","profile_scavenger_limb":"assets/legacy/21ff6f097c08f73f62ab.webp","scavenger":"assets/legacy/cd9ea4a73f82417a644f.webp","profile_stalker_body":"assets/legacy/187a7d2a3995c898c172.webp","profile_stalker_limb":"assets/legacy/dd2a1af0e5bc0589c127.webp","stalker":"assets/legacy/94a677ab66ec6ddb6d25.webp","profile_carapace_body":"assets/legacy/9b7343409ecd58980914.webp","profile_carapace_limb":"assets/legacy/a3bb69b5767cb24dfcfb.webp","carapace":"assets/legacy/8404727f5c44a83fb508.webp","profile_ravager_body":"assets/legacy/8719d731d8da9b433279.webp","profile_ravager_limb":"assets/legacy/a3d2cc228f92bdf76fb4.webp","ravager":"assets/legacy/e298199ab6849e61c38f.webp","profile_abomination_body":"assets/legacy/5d273199d49e6cc2badb.webp","profile_abomination_limb":"assets/legacy/5add8bd94545aecb198e.webp","abomination":"assets/legacy/38a618a466591685a917.webp","profile_hollow_body":"assets/legacy/2c40aa7f0745308fd975.webp","profile_hollow_limb":"assets/legacy/9f1bd9e8f1ff51674146.webp","hollow":"assets/legacy/d6ec24faa5e685a44995.webp"});
Object.assign(ASSETS,{"profile_sentinel_body":"assets/legacy/1e02e99b3d5685058e6a.webp","profile_sentinel_limb":"assets/legacy/337b6a17eba59c54fe40.webp","sentinel":"assets/legacy/c35210fe4fd629fb7c85.webp","profile_raider_body":"assets/legacy/aac212e017637d2564bf.webp","profile_raider_limb":"assets/legacy/11664d6517e363336a47.webp","raider":"assets/legacy/175c0681f79d3d154a3c.webp","profile_bulwark_body":"assets/legacy/5d17b40e4395b4aafd1d.webp","profile_bulwark_limb":"assets/legacy/88dc32186ee469cd1663.webp","bulwark":"assets/legacy/71a71a6f241e6cf7457b.webp","profile_reaper_body":"assets/legacy/5cb3bc3cf038d21c7007.webp","profile_reaper_limb":"assets/legacy/c3a2e0e8d66aba69ff58.webp","reaper":"assets/legacy/4290ec7503f363a0287e.webp"});
Object.assign(ASSETS,{"profile_carrionmaw_body":"assets/legacy/38e06f7ce292f8f2f495.webp","profile_carrionmaw_limb":"assets/legacy/97c816aa26a2da41f7e2.webp","carrionmaw":"assets/legacy/ca18915eea7d2f5d60d7.webp","profile_huskwalker_body":"assets/legacy/730db02374009a7b7ce0.webp","profile_huskwalker_limb":"assets/legacy/62e81bc0723e42cfd383.webp","huskwalker":"assets/legacy/f3e6670952ab0cd24980.webp","profile_locust_body":"assets/legacy/66f86ffadd25a1165f78.webp","profile_locust_limb":"assets/legacy/dc47f999d82809245879.webp","locust":"assets/legacy/0a71fe9d9a477e5ee658.webp","profile_grainhound_body":"assets/legacy/b721566844ebb0b6365f.webp","profile_grainhound_limb":"assets/legacy/2fdca4742a4b16ffd429.webp","grainhound":"assets/legacy/1f6b5bc32f732602ed5e.webp","profile_withered_body":"assets/legacy/72f8080a8f3f6f47b9b2.webp","profile_withered_limb":"assets/legacy/bcd01f83a07f8d186907.webp","withered":"assets/legacy/a9043bc744d32cd13aa8.webp","profile_soulleech_body":"assets/legacy/0bca25423cd9dc8132f2.webp","profile_soulleech_limb":"assets/legacy/d1aaf3bf7096584e626a.webp","soulleech":"assets/legacy/19a60fbe7f42b0be440b.webp"});
Object.assign(ASSETS,{"profile_nightmare_body":"assets/legacy/f9c4e09cb435cd2f4cc8.webp","profile_nightmare_limb":"assets/legacy/cfd991644c440f8bd7dc.webp","nightmare":"assets/legacy/36e3dcedabc4a412b5c9.webp","profile_herald_body":"assets/legacy/e506d8eb80e2d7d441b1.webp","profile_herald_limb":"assets/legacy/03d126d6864a89c8cf71.webp","herald":"assets/legacy/fd803d743fd8f0707887.webp","profile_starved_body":"assets/legacy/9ba56584e45f6c44dff1.webp","profile_starved_limb":"assets/legacy/26d1a1700e3700676c49.webp","starved":"assets/legacy/d091f5b72680b8840e30.webp","profile_dustwalker_body":"assets/legacy/4e579017755e3be27ade.webp","profile_dustwalker_limb":"assets/legacy/cf93f9fa53f52ce616e4.webp","dustwalker":"assets/legacy/d9becebd1c72df3807c7.webp","profile_faminekeeper_body":"assets/legacy/e0a0fc4a9ab7837a4e33.webp","profile_faminekeeper_limb":"assets/legacy/ef36b7e57457c814205d.webp","faminekeeper":"assets/legacy/c6fff181e6ef07c54898.webp","profile_emptypriest_body":"assets/legacy/995079b6f73a25262652.webp","profile_emptypriest_limb":"assets/legacy/19d3d44e5a4a3d8e4bf4.webp","emptypriest":"assets/legacy/e142bc47b8a28a6e2457.webp","profile_hungerknight_body":"assets/legacy/935d1b9134860f47ec58.webp","profile_hungerknight_limb":"assets/legacy/92ebfb4a9e28d4ba9699.webp","hungerknight":"assets/legacy/c26ffc0713726302ec6a.webp"});
Object.assign(ASSETS,{"profile_mourner_body":"assets/legacy/5c7740bcf85482781b95.webp","profile_mourner_limb":"assets/legacy/7ba2a647d2e52ccd70dc.webp","mourner":"assets/legacy/84a8e3edaeb141cc4117.webp","profile_gravehound_body":"assets/legacy/79d926ab730342535a53.webp","profile_gravehound_limb":"assets/legacy/f75e5f54acd8e017343e.webp","gravehound":"assets/legacy/03191e216f654d4eb040.webp","profile_ossuary_body":"assets/legacy/496e746fd19cb945cd9b.webp","profile_ossuary_limb":"assets/legacy/d86c9bf3881a06dd2f43.webp","ossuary":"assets/legacy/24ac7e8232dbf9352d26.webp","profile_veil_body":"assets/legacy/c7c0eef959a513b6a2d2.webp","profile_veil_limb":"assets/legacy/da1fd3eacbe468283f6f.webp","veil":"assets/legacy/69b8a05172fe8fb5c4d3.webp","profile_gravekeeper_body":"assets/legacy/7f696d6e9e653e68ec2d.webp","profile_gravekeeper_limb":"assets/legacy/fa1fb6033d5f19febb89.webp","gravekeeper":"assets/legacy/004148870b4a612bec59.webp","profile_mistwalker_body":"assets/legacy/11e0ddc274ac90d2fc07.webp","profile_mistwalker_limb":"assets/legacy/840eafbca90b7fd2b2a1.webp","mistwalker":"assets/legacy/f2c44958fcb7bad8c8ac.webp","profile_bonegnawer_body":"assets/legacy/654aef998cdc4186aebb.webp","profile_bonegnawer_limb":"assets/legacy/a7bc88a8cc98e5f47cf2.webp","bonegnawer":"assets/legacy/7c82acada3665e0d4f6a.webp","profile_cryptguard_body":"assets/legacy/4e43c2d428000afee89d.webp","profile_cryptguard_limb":"assets/legacy/ddac391863abe522cfa0.webp","cryptguard":"assets/legacy/fc6037fdc49bbca56def.webp","profile_ashenveil_body":"assets/legacy/a625f924e7e24ff1fae8.webp","profile_ashenveil_limb":"assets/legacy/ba82977929bd06a3f2f8.webp","ashenveil":"assets/legacy/d48b30ad9e01f14a9c57.webp","profile_bellkeeper_body":"assets/legacy/57c1d5b3bd2c6bb35ea9.webp","profile_bellkeeper_limb":"assets/legacy/cba1d1ec7930cc575804.webp","bellkeeper":"assets/legacy/2b1fa64f462b6e593295.webp","profile_deathknight_body":"assets/legacy/dd9fccc8b8e07b826751.webp","profile_deathknight_limb":"assets/legacy/ce32722608882c17913f.webp","deathknight":"assets/legacy/1cf32ae3096362f0bcae.webp"});
Object.assign(ASSETS,{"profile_ironlegion_body":"assets/legacy/d30f8b97f8e9a095b4de.webp","profile_ironlegion_limb":"assets/legacy/a977cfd2b70e1ac5ad65.webp","ironlegion":"assets/legacy/1eb697d4851ded1e353c.webp","profile_warbrute_body":"assets/legacy/1eb774c2c8451f294373.webp","profile_warbrute_limb":"assets/legacy/f99c6bb175f5e5c0e0c1.webp","warbrute":"assets/legacy/83ec22f9c0168adfc4bd.webp","profile_warhound_body":"assets/legacy/5d9ee792485bd78ace83.webp","profile_warhound_limb":"assets/legacy/e67a8197ff50ff9dd5c4.webp","warhound":"assets/legacy/6b85fc2372290eb825eb.webp","profile_bloodmarshal_body":"assets/legacy/e92909293040e4a1ef90.webp","profile_bloodmarshal_limb":"assets/legacy/5d2396208250ee9077d8.webp","bloodmarshal":"assets/legacy/eac2a7bccd89d19f20ef.webp","profile_siegebeast_body":"assets/legacy/f85203aa1e84fc6dd4d1.webp","profile_siegebeast_limb":"assets/legacy/f369c9618c21fc6418ca.webp","siegebeast":"assets/legacy/deddaedc374312e52852.webp","profile_firebrand_body":"assets/legacy/6af8f403da11e38954f7.webp","profile_firebrand_limb":"assets/legacy/b882c742d5a7b943d03f.webp","firebrand":"assets/legacy/5480f314d210c9056539.webp"});
Object.assign(ASSETS,{"profile_ironrecruit_body":"assets/legacy/99107ea68d1eff051e09.webp","profile_ironrecruit_limb":"assets/legacy/c96fd6bc1ece98a412f1.webp","ironrecruit":"assets/legacy/6a8398ba29f9e42b2cbd.webp","profile_trenchstalker_body":"assets/legacy/08baf02f403e5b4f83dd.webp","profile_trenchstalker_limb":"assets/legacy/e9fa2a1d53a55d5a1074.webp","trenchstalker":"assets/legacy/652cd0b61f92e8b199b1.webp","profile_shrapnel_body":"assets/legacy/f73fac83596975e8ce2b.webp","profile_shrapnel_limb":"assets/legacy/f7f50570237a269233d8.webp","shrapnel":"assets/legacy/b186813760562b21adf9.webp"});
Object.assign(ASSETS,{"profile_judicator_body":"assets/legacy/33e4a0cb30cc826e8a11.webp","profile_judicator_limb":"assets/legacy/1dfa14c02822644d3032.webp","judicator":"assets/legacy/57ff4ce3b66d4bc8a282.webp","profile_regent_body":"assets/legacy/8ec84717b3b6f48fcf6b.webp","profile_regent_limb":"assets/legacy/0f2f8d3002a6bd1d791b.webp","regent":"assets/legacy/6c18de92996c57348312.webp","profile_echo_body":"assets/legacy/d66c833f6f2a716fdfdd.webp","profile_echo_limb":"assets/legacy/a9ea927c20cd381606d7.webp","echo":"assets/legacy/a1598c04268ca2bcb536.webp","profile_dominion_body":"assets/legacy/1ad329f3765e431e7917.webp","profile_dominion_limb":"assets/legacy/07e14ef9cc8f959ba0ec.webp","dominion":"assets/legacy/d0ade077f7d93fd1e79c.webp","profile_crownshade_body":"assets/legacy/dc5aa0c785c4ae09e0a4.webp","profile_crownshade_limb":"assets/legacy/f39411dcb49cbbb20971.webp","crownshade":"assets/legacy/4ffe8d5434e39ffc9a6d.webp","profile_whiteguard_body":"assets/legacy/3147a94133e2cdeb7d4a.webp","profile_whiteguard_limb":"assets/legacy/6be40c525583bd2e7f04.webp","whiteguard":"assets/legacy/a59c731260b2d30b9443.webp","profile_thrall_body":"assets/legacy/bc10b92756e5c5decadd.webp","profile_thrall_limb":"assets/legacy/d136427d9f664cb37bee.webp","thrall":"assets/legacy/7ce516b030c02b466ae9.webp","profile_crownfang_body":"assets/legacy/646360a9197cefc6fab7.webp","profile_crownfang_limb":"assets/legacy/11799b8bfbcb103d44c7.webp","crownfang":"assets/legacy/61f74b2fb0cb33e04135.webp","profile_oathkeeper_body":"assets/legacy/40ee8df5003af2844251.webp","profile_oathkeeper_limb":"assets/legacy/0c2314af59efcc32b413.webp","oathkeeper":"assets/legacy/1be6c5f5aa42cbad3a2b.webp","profile_chainwalker_body":"assets/legacy/e1ff351e816db4a5c6d9.webp","profile_chainwalker_limb":"assets/legacy/4702ef47d3b32218833d.webp","chainwalker":"assets/legacy/b7a1ebb097b9343cd5e8.webp","profile_voidhound_body":"assets/legacy/5a923ee4e66b83dd5936.webp","profile_voidhound_limb":"assets/legacy/48cdaa44f45e27c2667c.webp","voidhound":"assets/legacy/75304c54ca01a6d3d824.webp"});
Object.assign(ASSETS,{"male_pulseBlade":"assets/legacy/53c23dfffedc810d050a.webp","female_pulseBlade":"assets/legacy/53c23dfffedc810d050a.webp","male_nailBat":"assets/legacy/91e0299ed9a638afedaf.webp","female_nailBat":"assets/legacy/91e0299ed9a638afedaf.webp","male_arcBlade":"assets/legacy/953cb33387753ca1202f.webp","female_arcBlade":"assets/legacy/953cb33387753ca1202f.webp","male_harvestBlade":"assets/legacy/35992b1b9ade718f9f41.webp","female_harvestBlade":"assets/legacy/35992b1b9ade718f9f41.webp","male_famineHook":"assets/legacy/331639a9a52579b7f853.webp","female_famineHook":"assets/legacy/331639a9a52579b7f853.webp","male_ashBlade":"assets/legacy/a7b94865695c9c7e7ed2.webp","female_ashBlade":"assets/legacy/a7b94865695c9c7e7ed2.webp","male_graveBlade":"assets/legacy/20d4e1551f4fbc46232c.webp","female_graveBlade":"assets/legacy/20d4e1551f4fbc46232c.webp","male_ghostSaber":"assets/legacy/80c0ed3c738926f109e3.webp","female_ghostSaber":"assets/legacy/80c0ed3c738926f109e3.webp","male_silenceBlade":"assets/legacy/25b02589221445ebf637.webp","female_silenceBlade":"assets/legacy/25b02589221445ebf637.webp","male_warBlade":"assets/legacy/33d5c5ec9a320fd811cc.webp","female_warBlade":"assets/legacy/33d5c5ec9a320fd811cc.webp","male_moltenGreatsword":"assets/legacy/5a456e852b047ae35eb4.webp","female_moltenGreatsword":"assets/legacy/5a456e852b047ae35eb4.webp","male_marshalBlade":"assets/legacy/18464ee8cb32528f2458.webp","female_marshalBlade":"assets/legacy/18464ee8cb32528f2458.webp","male_crownBlade":"assets/legacy/c819f5b5b7d31b1a6fdc.webp","female_crownBlade":"assets/legacy/c819f5b5b7d31b1a6fdc.webp","male_conquestSpear":"assets/legacy/b0c0eef3dfa8bd8b21d0.webp","female_conquestSpear":"assets/legacy/b0c0eef3dfa8bd8b21d0.webp","male_sovereignBlade":"assets/legacy/50de36ae9372d139c2da.webp","female_sovereignBlade":"assets/legacy/50de36ae9372d139c2da.webp","profile_male_b19_survivor_body":"assets/legacy/10c515f1dde26a7564ba.png","profile_male_b19_survivor_limb":"assets/legacy/b532b0fb665ed6d6419d.png","profile_male_b19_survivor_fingers":"assets/legacy/1da8fa16c347889a8350.png","profile_male_b19_hunger_body":"assets/legacy/7a1cd814476bf4371d8f.png","profile_male_b19_hunger_limb":"assets/legacy/f6fc74797dc970ec2e67.png","profile_male_b19_hunger_fingers":"assets/legacy/965ac984f6247c779b4c.png","profile_male_b19_death_body":"assets/legacy/11827ddf21e010eac512.png","profile_male_b19_death_limb":"assets/legacy/25671ab1035221cb9988.png","profile_male_b19_death_fingers":"assets/legacy/f8e07e1026c2d4212e3d.png","profile_male_b19_war_body":"assets/legacy/d9c3dce69108fbe7394f.png","profile_male_b19_war_limb":"assets/legacy/fb9d35f4520cfce03293.png","profile_male_b19_war_fingers":"assets/legacy/e0649d1166466172285e.png","profile_male_b19_conquest_body":"assets/legacy/d898edf1b3a0db64a355.png","profile_male_b19_conquest_limb":"assets/legacy/ccd9eb58d45ecf97604e.png","profile_male_b19_conquest_fingers":"assets/legacy/9b7c21dd917553f9cc2f.png","male_tacticalArmor":"assets/legacy/df07839ca0a7ee1acbe6.webp","female_tacticalArmor":"assets/legacy/df07839ca0a7ee1acbe6.webp","male_aegisArmor":"assets/legacy/df07839ca0a7ee1acbe6.webp","female_aegisArmor":"assets/legacy/df07839ca0a7ee1acbe6.webp","male_vaultArmor":"assets/legacy/98f8c60d01edc3e2087e.webp","female_vaultArmor":"assets/legacy/98f8c60d01edc3e2087e.webp","male_reaperArmor":"assets/legacy/98f8c60d01edc3e2087e.webp","female_reaperArmor":"assets/legacy/98f8c60d01edc3e2087e.webp","male_mistArmor":"assets/legacy/14b55ac9cc3ef18d8947.webp","female_mistArmor":"assets/legacy/14b55ac9cc3ef18d8947.webp","male_deathArmor":"assets/legacy/14b55ac9cc3ef18d8947.webp","female_deathArmor":"assets/legacy/14b55ac9cc3ef18d8947.webp","male_warArmor":"assets/legacy/85bc69dd4f5f9eccd3cf.webp","female_warArmor":"assets/legacy/85bc69dd4f5f9eccd3cf.webp","male_marshalArmor":"assets/legacy/85bc69dd4f5f9eccd3cf.webp","female_marshalArmor":"assets/legacy/85bc69dd4f5f9eccd3cf.webp","male_crownArmor":"assets/legacy/ae4babc4c12586cbe027.webp","female_crownArmor":"assets/legacy/ae4babc4c12586cbe027.webp","male_sovereignArmor":"assets/legacy/ae4babc4c12586cbe027.webp","female_sovereignArmor":"assets/legacy/ae4babc4c12586cbe027.webp"});
Object.assign(ASSETS,{"male_survivor_head":"assets/legacy/aff9ab74042b6d51f40e.webp","female_survivor_head":"assets/legacy/aff9ab74042b6d51f40e.webp","male_survivor_hands":"assets/legacy/19545666c15aaa079e4d.webp","female_survivor_hands":"assets/legacy/19545666c15aaa079e4d.webp","male_survivor_legs":"assets/legacy/0d687deffb5ab08fbf1d.webp","female_survivor_legs":"assets/legacy/0d687deffb5ab08fbf1d.webp","male_survivor_feet":"assets/legacy/c7dcb50d5065dff75514.webp","female_survivor_feet":"assets/legacy/c7dcb50d5065dff75514.webp","male_survivor_backpack":"assets/legacy/a4654bf184be688697a5.webp","female_survivor_backpack":"assets/legacy/a4654bf184be688697a5.webp","male_survivor_accessory":"assets/legacy/bf36172a0e2e4ff9d654.webp","female_survivor_accessory":"assets/legacy/bf36172a0e2e4ff9d654.webp","male_hunger_head":"assets/legacy/f0159f45e7c5b32492b7.webp","female_hunger_head":"assets/legacy/f0159f45e7c5b32492b7.webp","male_hunger_hands":"assets/legacy/41e51e59d2a37c86775e.webp","female_hunger_hands":"assets/legacy/41e51e59d2a37c86775e.webp","male_hunger_legs":"assets/legacy/78743c8e62587b899718.webp","female_hunger_legs":"assets/legacy/78743c8e62587b899718.webp","male_hunger_feet":"assets/legacy/2c1b5b8367eab16dbbfd.webp","female_hunger_feet":"assets/legacy/2c1b5b8367eab16dbbfd.webp","male_hunger_backpack":"assets/legacy/c1e8cee3177e4e2c95ae.webp","female_hunger_backpack":"assets/legacy/c1e8cee3177e4e2c95ae.webp","male_hunger_accessory":"assets/legacy/b77c87537e29173bb6ba.webp","female_hunger_accessory":"assets/legacy/b77c87537e29173bb6ba.webp","male_death_head":"assets/legacy/c3b2da4aa4998087703d.webp","female_death_head":"assets/legacy/c3b2da4aa4998087703d.webp","male_death_hands":"assets/legacy/c60713298bc9f2d84a1b.webp","female_death_hands":"assets/legacy/c60713298bc9f2d84a1b.webp","male_death_legs":"assets/legacy/51fb357fadd890100bf3.webp","female_death_legs":"assets/legacy/51fb357fadd890100bf3.webp","male_death_feet":"assets/legacy/aa11aed65cb69a2e6d0d.webp","female_death_feet":"assets/legacy/aa11aed65cb69a2e6d0d.webp","male_death_backpack":"assets/legacy/3f8b53eb237c3feaefbd.webp","female_death_backpack":"assets/legacy/3f8b53eb237c3feaefbd.webp","male_death_accessory":"assets/legacy/3929601deb8f49a56db8.webp","female_death_accessory":"assets/legacy/3929601deb8f49a56db8.webp","male_war_head":"assets/legacy/9f83f804e5587c34e9c8.webp","female_war_head":"assets/legacy/9f83f804e5587c34e9c8.webp","male_war_hands":"assets/legacy/3c0650315b7d21749a81.webp","female_war_hands":"assets/legacy/3c0650315b7d21749a81.webp","male_war_legs":"assets/legacy/95255ba7f21692eaf2bc.webp","female_war_legs":"assets/legacy/95255ba7f21692eaf2bc.webp","male_war_feet":"assets/legacy/cc6192482a1cf323e2a2.webp","female_war_feet":"assets/legacy/cc6192482a1cf323e2a2.webp","male_war_backpack":"assets/legacy/e50248a74e8909889a8f.webp","female_war_backpack":"assets/legacy/e50248a74e8909889a8f.webp","male_war_accessory":"assets/legacy/053b36c365eaaf127c35.webp","female_war_accessory":"assets/legacy/053b36c365eaaf127c35.webp","male_conquest_head":"assets/legacy/b50ae4735e4378be3a65.webp","female_conquest_head":"assets/legacy/b50ae4735e4378be3a65.webp","male_conquest_hands":"assets/legacy/895acf48ddbad53fba6b.webp","female_conquest_hands":"assets/legacy/895acf48ddbad53fba6b.webp","male_conquest_legs":"assets/legacy/ba7c475619cb979cd1a0.webp","female_conquest_legs":"assets/legacy/ba7c475619cb979cd1a0.webp","male_conquest_feet":"assets/legacy/e15eb22a266d61b93aac.webp","female_conquest_feet":"assets/legacy/e15eb22a266d61b93aac.webp","male_conquest_backpack":"assets/legacy/1377863f24f518dd294a.webp","female_conquest_backpack":"assets/legacy/1377863f24f518dd294a.webp","male_conquest_accessory":"assets/legacy/53a7ba6bc002289fdaa2.webp","female_conquest_accessory":"assets/legacy/53a7ba6bc002289fdaa2.webp","male_death_lantern":"assets/legacy/bef92ef733f8e92a152d.webp","female_death_lantern":"assets/legacy/bef92ef733f8e92a152d.webp","male_conquest_ring":"assets/legacy/3a4b03aa4b2e49cb911f.webp","female_conquest_ring":"assets/legacy/3a4b03aa4b2e49cb911f.webp"});
Object.assign(ASSETS,{"male_p01_axe":"assets/legacy/8b8da607d379f6a19799.webp","female_p01_axe":"assets/legacy/8b8da607d379f6a19799.webp","sprite_p01_axe":"assets/legacy/3e8b5c20cd5c013dec9c.webp","male_p01_laser":"assets/legacy/4d0859b8da4eb1d277e7.webp","female_p01_laser":"assets/legacy/4d0859b8da4eb1d277e7.webp","sprite_p01_laser":"assets/legacy/5e067dd87d52b4c1fc8e.webp","male_p01_katana":"assets/legacy/7626fceb4933788d088d.webp","female_p01_katana":"assets/legacy/7626fceb4933788d088d.webp","sprite_p01_katana":"assets/legacy/0948836b6ea0267e8a84.webp","male_p01_spear":"assets/legacy/d75aee3ddd3acf50cd84.webp","female_p01_spear":"assets/legacy/d75aee3ddd3acf50cd84.webp","sprite_p01_spear":"assets/legacy/87cd0983f8130dcab89c.webp","male_p01_scythe":"assets/legacy/444967cce32524a0fe93.webp","female_p01_scythe":"assets/legacy/444967cce32524a0fe93.webp","sprite_p01_scythe":"assets/legacy/0a3b7f36f2ccc75f26ad.webp","male_p01_hammer":"assets/legacy/bb63f2d330676ea7e6a4.webp","female_p01_hammer":"assets/legacy/bb63f2d330676ea7e6a4.webp","sprite_p01_hammer":"assets/legacy/b011f25c4c23ee77dd00.webp","male_p01_head":"assets/legacy/40bb8bcecb4e2d0ca86e.webp","female_p01_head":"assets/legacy/40bb8bcecb4e2d0ca86e.webp","male_p01_armor":"assets/legacy/bab92acb5b6b88a01069.webp","female_p01_armor":"assets/legacy/bab92acb5b6b88a01069.webp","male_p01_hands":"assets/legacy/d483126ac3dafa6ab7d3.webp","female_p01_hands":"assets/legacy/d483126ac3dafa6ab7d3.webp","male_p01_legs":"assets/legacy/72e367f5e15843aa3ea0.webp","female_p01_legs":"assets/legacy/72e367f5e15843aa3ea0.webp","male_p01_feet":"assets/legacy/3322711db01dc43a6d9d.webp","female_p01_feet":"assets/legacy/3322711db01dc43a6d9d.webp","male_p01_cape":"assets/legacy/27bbcaab7357dd3ae5c4.webp","female_p01_cape":"assets/legacy/27bbcaab7357dd3ae5c4.webp","male_p01_ring":"assets/legacy/a1ecba0658d7733c8bf5.webp","female_p01_ring":"assets/legacy/a1ecba0658d7733c8bf5.webp","male_p01_amulet":"assets/legacy/611dbfe66fc40ea478f5.webp","female_p01_amulet":"assets/legacy/611dbfe66fc40ea478f5.webp"});
Object.assign(ASSETS,{"front_survivor":"assets/legacy/d324995dc5b9dd6aa583.webp","front_hunger":"assets/legacy/faf7d890d2f8d5518329.webp","front_death":"assets/legacy/a78903905f89f326dfed.webp","front_war":"assets/legacy/529ba0711bf9e71be493.webp","front_conquest":"assets/legacy/2f1ab9a5d8b285c0cd76.webp","front_male_legacy0":"assets/legacy/fb4e065e1255e219a4c8.webp","front_male_legacy1":"assets/legacy/1f6b747eb14f0fd5a6ff.webp","front_male_legacy2":"assets/legacy/c1c9192555f47aa1cbc7.webp","front_male_legacy3":"assets/legacy/76f9cbd49b2f9527d044.webp","front_female_legacy0":"assets/legacy/e83fdab8b53c38ac06a6.webp","front_female_legacy1":"assets/legacy/d64df0a05635b811f7ac.webp","front_female_legacy2":"assets/legacy/5882e0cb3dd1381cc9e3.webp","front_female_legacy3":"assets/legacy/9921e33963f9d834d92a.webp","wear_survivor_head":"assets/legacy/adf1d8800b70d14bd252.webp","wear_survivor_backpack":"assets/legacy/9094f2d189c830a10830.webp","wear_survivor_accessory":"assets/legacy/cae7b0ec22e3b76175f1.webp","wear_hunger_head":"assets/legacy/8a3ae6383650374c1cfe.webp","wear_hunger_backpack":"assets/legacy/2a7c4639f4e07381a34a.webp","wear_hunger_accessory":"assets/legacy/b684d6c8527d00b065b0.webp","wear_death_head":"assets/legacy/d382eac27589e5c8044e.webp","wear_death_backpack":"assets/legacy/f54524f1711bd1bac573.webp","wear_death_accessory":"assets/legacy/c8888eec5caffee5c81c.webp","wear_war_head":"assets/legacy/98f402fc5eab91c48a57.webp","wear_war_backpack":"assets/legacy/9e7021165d36ba3d0b40.webp","wear_war_accessory":"assets/legacy/f0ca85e7c9022f84935f.webp","wear_conquest_head":"assets/legacy/9109de47dfbc3f943fc4.webp","wear_conquest_backpack":"assets/legacy/9a2b0c0645ff2a7b9e0f.webp","wear_conquest_accessory":"assets/legacy/d626345aba2d23882900.webp","wear_death_lantern":"assets/legacy/26f1a105c3074f53936f.webp","wear_conquest_ring":"assets/legacy/c38be42d9427d5eb1b97.webp","wear_war_cape_side":"assets/legacy/cc35ba43dd6ceeb0b1dd.webp","wear_war_cape_collar":"assets/legacy/774328c9a0681086ca19.webp","wear_p01_head_side":"assets/legacy/32f5d71b0ab10aeb4f50.webp","wear_p01_cape":"assets/legacy/f62f37e604edf0a4e127.webp","wear_p01_head":"assets/legacy/32f5d71b0ab10aeb4f50.webp"});
ASSETS.wear_p01_head_front="assets/legacy/aecf5c23f5961133348a.png";
Object.assign(ASSETS,{"std_survivor_armor":"assets/legacy/bc9c1390869f268315aa.webp","std_survivor_hands":"assets/legacy/d9ab8a0e05c8ce9cf497.webp","std_survivor_legs":"assets/legacy/d148c8f2284375a58c06.webp","std_survivor_feet":"assets/legacy/7ffe15cc0673ecf01051.webp","std_hunger_armor":"assets/legacy/65f6d038a93abd10da62.webp","std_hunger_hands":"assets/legacy/738296b1222829d659a5.webp","std_hunger_legs":"assets/legacy/83ecf103b7c4de03c7ee.webp","std_hunger_feet":"assets/legacy/92bfab68fe2a9097f3d3.webp","std_death_armor":"assets/legacy/1f773532534b613fbd07.webp","std_death_hands":"assets/legacy/a80354635da726cb1624.webp","std_death_legs":"assets/legacy/9a3c01d80526d6fdaf85.webp","std_death_feet":"assets/legacy/18866f794e5257bd1405.webp","std_war_armor":"assets/legacy/1cc290e7798ffc38d84b.webp","std_war_hands":"assets/legacy/baf9711e1b0018fdf042.webp","std_war_legs":"assets/legacy/eb8ae9da004f6f0f6c82.webp","std_war_feet":"assets/legacy/b40f17a26a3d3f552334.webp","std_conquest_armor":"assets/legacy/03c49d9009bd451503d7.webp","std_conquest_hands":"assets/legacy/9d8d710d352885cc3ec4.webp","std_conquest_legs":"assets/legacy/41134956a809c691dc3e.webp","std_conquest_feet":"assets/legacy/6919b62d605bb40f632c.webp","std_male_legacy0_head":"assets/legacy/5d1354566fca6ab7d0f6.webp","std_male_legacy0_armor":"assets/legacy/4e652edf45c748940a34.webp","std_male_legacy0_hands":"assets/legacy/2b621a8c333d3d8b4df3.webp","std_male_legacy0_legs":"assets/legacy/b001a8611e2356dbfa07.webp","std_male_legacy0_feet":"assets/legacy/7874479f25e258afd429.webp","std_male_legacy1_armor":"assets/legacy/3a53e8104776d14564dc.webp","std_male_legacy2_armor":"assets/legacy/fc2b157afe6a06fe06fc.webp","std_male_legacy3_armor":"assets/legacy/1266979cec23d13e5294.webp","std_female_legacy0_head":"assets/legacy/bebd080d3459e2e0c7d8.webp","std_female_legacy0_armor":"assets/legacy/d02e18485139ed1c3421.webp","std_female_legacy0_hands":"assets/legacy/f755602d9f3ad9c1cc4f.webp","std_female_legacy0_legs":"assets/legacy/a07b7f1660b8ebc24bae.webp","std_female_legacy0_feet":"assets/legacy/343e31920eb9dc708e01.webp","std_female_legacy1_armor":"assets/legacy/4ba6dc1e60a0f6f9e6bb.webp","std_female_legacy2_armor":"assets/legacy/89a0fba952067b4ad62b.webp","std_female_legacy3_armor":"assets/legacy/5be68b6b77f428d569dd.webp","std_head_war_head":"assets/legacy/1bd6c26df87321d608cf.webp","std_head_p01_head":"assets/legacy/6c40e7e181d6d8812647.webp","std_head_survivor_head":"assets/legacy/e4b1181d8280217f874a.webp","std_head_hunger_head":"assets/legacy/b4cb7670e1509a28ef51.webp","std_head_death_head":"assets/legacy/b7104959c083ce4b4495.webp","std_head_conquest_head":"assets/legacy/7847e59852314c8d28c8.webp"});
Object.assign(ASSETS,{"r4_survivor_torso":"assets/legacy/bc9c1390869f268315aa.webp","r4_hunger_torso":"assets/legacy/68137d41d54f0cc813b8.webp","r4_hunger_hands":"assets/legacy/330c6352c0f56121f33f.webp","r4_death_torso":"assets/legacy/d04a31059298e17a44c4.webp","r4_death_hands":"assets/legacy/c2a5018807392db0c276.webp","r4_war_torso":"assets/legacy/c7eaf61879fb8ede6b16.webp","r4_war_hands":"assets/legacy/e25de0b0a929d12b2dc6.webp","r4_conquest_torso":"assets/legacy/2a898246410d772b4a1f.webp","r4_conquest_hands":"assets/legacy/251b4af56c0026b30540.webp","r4_male_legacy0_base":"assets/legacy/1cc2eb6932bfaf3e0cc6.webp","r4_male_legacy0_torso":"assets/legacy/4e652edf45c748940a34.webp","r4_male_legacy1_torso":"assets/legacy/3a53e8104776d14564dc.webp","r4_male_legacy2_torso":"assets/legacy/fc2b157afe6a06fe06fc.webp","r4_male_legacy3_torso":"assets/legacy/1266979cec23d13e5294.webp","r4_female_legacy0_base":"assets/legacy/7eb14e7de87ecba8e216.webp","r4_female_legacy0_torso":"assets/legacy/d02e18485139ed1c3421.webp","r4_female_legacy1_torso":"assets/legacy/4ba6dc1e60a0f6f9e6bb.webp","r4_female_legacy2_torso":"assets/legacy/89a0fba952067b4ad62b.webp","r4_female_legacy3_torso":"assets/legacy/5be68b6b77f428d569dd.webp","r4_head_p01_head":"assets/legacy/aba5c26078b44210fd06.webp","r4_head_war_head":"assets/legacy/9cce0459edb24ebedabb.webp","r4_head_survivor_head":"assets/legacy/3c3bed7abba8928f846c.webp","r4_head_hunger_head":"assets/legacy/20455738aa2388e1dd47.webp","r4_head_death_head":"assets/legacy/63847faabce6db60cfb5.webp","r4_head_conquest_head":"assets/legacy/f8550fe5d81aa20b4cd6.webp"});
Object.assign(ASSETS,{"r5_war_torso":"assets/legacy/79655588f86d7f4a1de4.webp","r5_war_hands":"assets/legacy/4ad596fa4fd3a28cf45e.webp","r5_war_legs":"assets/legacy/571c4df8d582d04b77dc.webp","r5_war_feet":"assets/legacy/8b592e693b8b0d1a1d2c.webp","r5_war_grip":"assets/legacy/15be0406097e29a470a8.webp","r5_conquest_torso":"assets/legacy/6fa5320953b308c94485.webp","r5_conquest_hands":"assets/legacy/0289f891bad65803318c.webp","r5_conquest_legs":"assets/legacy/e55adfcb553835b041c7.webp","r5_conquest_feet":"assets/legacy/04acf199467a94479204.webp","r5_conquest_grip":"assets/legacy/3e82199d784c6dbb4213.webp","r5_base_grip":"assets/legacy/26e0f1a8f022062f7ba6.webp","r5_male_neck_base":"assets/legacy/bccb26a5433edf24c750.webp","r5_female_neck_base":"assets/legacy/dd4df290c43e48f60eb9.webp"});
Object.assign(ASSETS,{"r6_male_head":"assets/legacy/237bcb8bfd202a4827d1.webp","r6_male_neck":"assets/legacy/607bd6cdf2425c84fce4.webp","r6_male_torso":"assets/legacy/c259fca97fcbe23bc665.webp","r6_male_upper_arms":"assets/legacy/84e05e3e20fe06de98a1.webp","r6_male_forearms":"assets/legacy/8bdd34a78b7a09a4d1ee.webp","r6_male_hands":"assets/legacy/db677be95de86db5a1e3.webp","r6_male_legs":"assets/legacy/9d6c527ac9cf85897e5a.webp","r6_male_feet":"assets/legacy/d93d508511761ac5ebcd.webp","r6_male_grip":"assets/legacy/d68431e2452baec65ca6.webp","r6_female_head":"assets/legacy/199ac842fd2452ebf370.png","r6_female_neck":"assets/legacy/41d484d73d9684906af6.png","r6_female_torso":"assets/legacy/093e6d72504401cc2d2f.png","r6_female_upper_arms":"assets/legacy/332bb0e1323b19e4fb5b.png","r6_female_forearms":"assets/legacy/b12f4e96656b59a9377c.png","r6_female_hands":"assets/legacy/f8fceaa17c273358fa64.png","r6_female_legs":"assets/legacy/fa056335001c12a74312.png","r6_female_feet":"assets/legacy/38f334ae1198422951ff.png","r6_female_grip":"assets/legacy/e985e6f4950914dc1a62.png"});
Object.assign(ASSETS,{"b214_male_vest":"assets/legacy/7cc40a7fde834433a677.png","b214_male_optic":"assets/legacy/d261c4f66e704196f313.png","b214_male_pack":"assets/legacy/220e9ade761c29b4c47c.png","b214_female_vest":"assets/legacy/fc206550283cff8f37c4.png","b214_female_optic":"assets/legacy/4355e5b1faee021c25ff.png","b214_female_pack":"assets/legacy/220e9ade761c29b4c47c.png","male_b214_vest":"assets/legacy/9d09b6ad50ea382f121e.png","male_b214_optic":"assets/legacy/26a00ddcee8cac51a77b.png","male_b214_pack":"assets/legacy/39b7b87564353a1344d6.png","profile_male_b214_hunter_0_body":"assets/legacy/e0dee741f47311f0dbe5.png","profile_male_b214_hunter_0_limb":"assets/legacy/d12065ea676e34504d8c.png","profile_male_b214_hunter_0_fingers":"assets/legacy/b0139d1de16c0659bf33.png","profile_male_b214_hunter_1_body":"assets/legacy/288a6e0a2169e7c4fa81.png","profile_male_b214_hunter_1_limb":"assets/legacy/d12065ea676e34504d8c.png","profile_male_b214_hunter_1_fingers":"assets/legacy/b0139d1de16c0659bf33.png","profile_male_b214_hunter_2_body":"assets/legacy/a78ac71984e545b6752b.png","profile_male_b214_hunter_2_limb":"assets/legacy/d12065ea676e34504d8c.png","profile_male_b214_hunter_2_fingers":"assets/legacy/b0139d1de16c0659bf33.png","profile_male_b214_hunter_3_body":"assets/legacy/06583bc6c694fb0f6335.png","profile_male_b214_hunter_3_limb":"assets/legacy/d12065ea676e34504d8c.png","profile_male_b214_hunter_3_fingers":"assets/legacy/b0139d1de16c0659bf33.png","profile_female_b214_hunter_0_body":"assets/legacy/67df56c009604c753618.png","profile_female_b214_hunter_0_limb":"assets/legacy/a41577b5c0a1a6b155b8.png","profile_female_b214_hunter_0_fingers":"assets/legacy/739a0b0b45901a30cc62.png","profile_female_b214_hunter_1_body":"assets/legacy/38289cec065b06812c18.png","profile_female_b214_hunter_1_limb":"assets/legacy/a41577b5c0a1a6b155b8.png","profile_female_b214_hunter_1_fingers":"assets/legacy/739a0b0b45901a30cc62.png","profile_female_b214_hunter_2_body":"assets/legacy/a34f4ccefcd9862b9b33.png","profile_female_b214_hunter_2_limb":"assets/legacy/a41577b5c0a1a6b155b8.png","profile_female_b214_hunter_2_fingers":"assets/legacy/739a0b0b45901a30cc62.png","profile_female_b214_hunter_3_body":"assets/legacy/9d234145cd5942aeeb5d.png","profile_female_b214_hunter_3_limb":"assets/legacy/a41577b5c0a1a6b155b8.png","profile_female_b214_hunter_3_fingers":"assets/legacy/739a0b0b45901a30cc62.png"});
ASSETS["b214_ik_0"]="assets/legacy/9eab6e376d67de66cdc5.png";
ASSETS["b214_ik_1"]="assets/legacy/3028fe253a9e848a2452.png";
ASSETS["b214_ik_2"]="assets/legacy/e896d58324ad1788cebc.png";
ASSETS["b214_ik_3"]="assets/legacy/1224de24e473732f5a4d.png";
Object.assign(ASSETS,{"r7_male_head":"assets/legacy/3b9512a73e7f7ec26e3d.webp","r7_male_neck":"assets/legacy/dc4e7c7137276cb51aac.webp","r7_male_torso":"assets/legacy/4d0b09ce892047368337.webp","r7_male_upper_arms":"assets/legacy/f3d935564f6b6ba7ec31.webp","r7_male_forearms":"assets/legacy/fb00b7448e45b7ab302e.webp","r7_male_hands":"assets/legacy/5f8dbb22e3f075f37426.webp","r7_male_legs":"assets/legacy/f51ffd770671c76d73cd.webp","r7_male_feet":"assets/legacy/a0e3cfdb9cd4421d3b27.webp","r7_female_head":"assets/legacy/d842a5bd417616f6cc5a.webp","r7_female_neck":"assets/legacy/80f3bcb4e553abe35377.webp","r7_female_torso":"assets/legacy/af2d01994752d70421f6.webp","r7_female_upper_arms":"assets/legacy/b4ecb3591acc0068049b.webp","r7_female_forearms":"assets/legacy/a7ce00f230d5e962a420.webp","r7_female_hands":"assets/legacy/f02d312b9e439493b59d.webp","r7_female_legs":"assets/legacy/cb91f991558dda2c5716.webp","r7_female_feet":"assets/legacy/b2c41f5fb8802b634cd0.webp"});
function artImage(key){return ASSETS[key];}
function applyTheme(){for(const key of ['city','shelter','header'])document.documentElement.style.setProperty('--art-'+key,`url("${ASSETS[key]}")`);}
// Open Lab 03 grip, rest-space right hand (legacy rig L = screen left).
function makeGrip(body,images,sex,w){
 if(!w)return null;
 const scale=sex==='female'?.86:1,ax=sex==='female'?83:75,ay=sex==='female'?257:261;
 const cut=body.getContext('2d');cut.save();cut.globalCompositeOperation='destination-out';cut.translate(ax,ay);cut.scale(scale,scale);cut.translate(-75,-261);cut.beginPath();[[94,258],[92,277],[88,290],[68,290],[58,280],[54,263],[63,242],[89,242]].forEach(([x,y],i)=>i?cut.lineTo(x,y):cut.moveTo(x,y));cut.closePath();cut.fill();cut.restore();
 const hand=document.createElement('canvas');hand.width=320;hand.height=510;const c=hand.getContext('2d');c.translate(ax,ay);c.scale(scale,scale);c.translate(-75,-261);
 c.drawImage(images.grip_rear,0,0);c.save();c.translate(75,261);c.rotate(32*Math.PI/180);c.scale(-1,1);
 const source=w===3?[239,237,24]:w===1?[239,240,20]:[240,240,20];c.rotate(source[2]*Math.PI/180);c.scale(.91,.91);c.drawImage(images['male_weapon'+w],-source[0],-source[1]);c.restore();c.drawImage(images.grip_front,0,0);return hand;
}
function createHeroArt(host){
 const fallback=host.querySelector('svg'),canvas=document.createElement('canvas');canvas.className='ge-canvas';canvas.setAttribute('aria-label','Анимированный персонаж');canvas.hidden=true;host.append(canvas);
 let images={},composer,renderer,loading=null,look=null,key='',frameId=0,last=0,elapsed=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,visible=false,ready=false;
 const pause=document.createElement('button');pause.type='button';pause.className='ge-motion';pause.textContent=paused?'Оживить':'Пауза';pause.hidden=true;host.append(pause);
 const stop=()=>{if(frameId)cancelAnimationFrame(frameId);frameId=0;last=0;};
 const draw=()=>{if(!ready||!visible||!look)return;renderer.draw(pose(elapsed,0.8,look.sex,'idle'));};
 function tick(now){frameId=0;if(!visible||document.hidden||paused||!ready){last=0;return;}if(!last||now-last>=32){elapsed+=last?Math.min(.08,(now-last)/1000):0;last=now;draw();}frameId=requestAnimationFrame(tick);}
 function start(){if(!frameId&&visible&&!paused&&ready&&!document.hidden)frameId=requestAnimationFrame(tick);}
 function sync(){if(!ready||!look||!visible)return;const next=look.sex+'/'+look.armor+'/'+look.weapon;if(next!==key){const gear={...armorMap[look.armor],weapon:0};composer.compose(look.sex,gear);const w=weaponMap[look.weapon];renderer.setModel(composer.body,makeGrip(composer.body,images,look.sex,w),look.sex,look.weapon);key=next;host.dataset.geAppearance=next;}
 renderer.resize();draw();start();}
 function init(){if(loading)return loading;loading=Promise.all(Object.entries(ASSETS).filter(([k])=>k==='grip_rear'||k==='grip_front'||/^(male|female)_(base|torso\d|arms\d|legs\d|weapon\d)(_mask)?$/.test(k)).map(([k,url])=>new Promise((res,rej)=>{const img=new Image();img.onload=()=>{images[k]=img;res();};img.onerror=()=>rej(Error(k));img.src=url;}))).then(()=>{composer=new EquipmentComposer(images);renderer=new CharacterRenderer(canvas);ready=true;canvas.hidden=false;fallback.classList.add('ge-old-model');pause.hidden=false;host.dataset.geReady='true';if(visible)sync();}).catch(e=>{stop();canvas.hidden=true;fallback.classList.remove('ge-old-model');pause.hidden=true;host.dataset.geReady='fallback';console.warn('G5 graphics fallback',e);});return loading;}
 pause.onclick=()=>{paused=!paused;pause.textContent=paused?'Оживить':'Пауза';if(paused)stop();else start();};
 window.addEventListener('resize',()=>{if(ready&&visible){renderer.resize();draw();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else{draw();start();}});
 return {update(next,active){look=next;visible=active;if(!visible){stop();return;}if(!ready)init();else sync();},reframe(){if(ready&&visible){renderer.resize();draw();}}};
}
// G6 uses the same authored G4 equipment textures as the profile. A sprite
// composite is made once on equip; the right hand and weapon remain attached.
let battleImagesPromise=null;const battleCache=new Map();
function battleImages(){if(!battleImagesPromise)battleImagesPromise=Promise.all(Object.entries(ASSETS).filter(([k])=>/^(male|female)_(base|torso\d|arms\d|legs\d|weapon\d)(_mask)?$/.test(k)).map(([k,url])=>new Promise((res,rej)=>{const im=new Image();im.onload=()=>res([k,im]);im.onerror=()=>rej(Error(k));im.src=url;}))).then(Object.fromEntries);return battleImagesPromise;}
function battleComposite(images,sex,armor,weapon){const key=[sex,armor,weapon].join('/');if(battleCache.has(key))return battleCache.get(key);
 const c=new EquipmentComposer(images);c.compose(sex,{...armorMap[armor],weapon:0});
 const hand=REST[sex].Rhand,shoulder=REST[sex].Rshoulder;
 // A conservative cut around the outer arm, with a shoulder overlap.
 const armPath=[[shoulder[0]-5,shoulder[1]-16],[320,shoulder[1]-16],[320,294],[hand[0]-23,294],[hand[0]-27,230],[shoulder[0]-12,160],[shoulder[0]-9,123]];
 const make=()=>{const out=document.createElement('canvas');out.width=320;out.height=510;return out;};
 const arm=make(),body=make();const ac=arm.getContext('2d'),bc=body.getContext('2d');
 const outline=ctx=>{ctx.beginPath();armPath.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();};
 ac.save();outline(ac);ac.clip();ac.drawImage(c.body,0,0);ac.restore();bc.drawImage(c.body,0,0);
 // Keep the underlying shoulder and upper arm as a seam underlay; remove only distal arm.
 bc.globalCompositeOperation='destination-out';bc.beginPath();bc.moveTo(shoulder[0]+3,shoulder[1]+24);bc.lineTo(320,shoulder[1]+24);bc.lineTo(320,294);bc.lineTo(hand[0]-23,294);bc.lineTo(hand[0]-27,230);bc.lineTo(shoulder[0]-8,165);bc.closePath();bc.fill();
 const w=weaponMap[weapon],result={body:body.toDataURL('image/png'),arm:arm.toDataURL('image/png'),weapon:w?ASSETS[sex+'_weapon'+w]:null,hand,shoulder};battleCache.set(key,result);return result;
}
function createBattleVisual(layer,fallback,side,training=false){
 const ns='http://www.w3.org/2000/svg',make=(tag,attrs,p)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));p.append(el);return el;};
 const root=make('g',{'data-renderer':'sprite','visibility':'hidden'},layer),tilt=make('g',{},root);
 const body=make('image',{width:320,height:510},tilt),arm=make('g',{},tilt),weapon=make('image',{width:320,height:510},arm),armImage=make('image',{width:320,height:510},arm);
 const enemy=make('image',{},tilt);
 const dummy=make('g',{'visibility':'hidden'},tilt);
 if(training&&side==='enemy'){
  // Padded practice target with timber stand, no enemy gameplay changes.
  const d= (t,a)=>make(t,a,dummy);
  d('ellipse',{cx:0,cy:-3,rx:41,ry:7,fill:'#22241c'});
  d('path',{d:'M-8 -8 L-8 -144 L8 -144 L8 -8 L34 -1 L-34 -1 Z',fill:'#65533b',stroke:'#342c22','stroke-width':3});
  d('path',{d:'M-31 -151 L-57 -108 L-48 -96 L-17 -126 M31 -151 L57 -108 L48 -96 L17 -126',fill:'#514738',stroke:'#302c24','stroke-width':6,'stroke-linecap':'round'});
  d('path',{d:'M-30 -164 Q0 -179 30 -164 L39 -100 Q34 -79 0 -75 Q-34 -79 -39 -100 Z',fill:'#88775b',stroke:'#453d30','stroke-width':4});
  d('ellipse',{cx:0,cy:-185,rx:24,ry:29,fill:'#928169',stroke:'#494034','stroke-width':4});
  d('path',{d:'M-23 -185 Q0 -179 23 -185 M-18 -194 Q0 -190 18 -194 M-28 -158 L-26 -97 M28 -158 L26 -97 M-28 -120 Q0 -110 28 -120',fill:'none',stroke:'#514635','stroke-width':2,'stroke-dasharray':'4 3'});
  d('ellipse',{cx:0,cy:-132,rx:18,ry:20,fill:'none',stroke:'#ad8162','stroke-width':3});d('circle',{cx:0,cy:-132,r:7,fill:'#ad8162',opacity:.8});
 }
 let ready=false,serial=0,skin='sentinel',gender='male',model=null;
 const specs={sentinel:{w:100,h:212,mirror:-1},raider:{w:218,h:143,mirror:-1},bulwark:{w:204,h:232,mirror:1},reaper:{w:143,h:226,mirror:1}};
 const show=()=>{ready=true;root.setAttribute('visibility','visible');fallback.root.setAttribute('visibility','hidden');layer.dataset.spriteReady='true';};
 function equip(next,sex='male',w='basic'){const id=++serial;skin=next;gender=sex;ready=false;root.setAttribute('visibility','hidden');fallback.root.setAttribute('visibility','visible');fallback.equip(next,sex);fallback.equipWeapon(w);layer.dataset.spriteReady='loading';layer.dataset.skin=next;layer.dataset.weapon=w;layer.dataset.sex=sex;
  if(side==='enemy'){if(training){body.setAttribute('visibility','hidden');arm.setAttribute('visibility','hidden');enemy.setAttribute('visibility','hidden');dummy.setAttribute('visibility','visible');model={};show();layer.dataset.spriteReady='training-dummy';return;}const spec=specs[next],url=ASSETS['battle_'+next];if(!spec||!url){layer.dataset.spriteReady='fallback';return;}const im=new Image();im.onload=()=>{if(id!==serial)return;const ratio=Math.min(spec.w/im.width,spec.h/im.height);model={w:im.width*ratio,h:im.height*ratio,mirror:spec.mirror};enemy.setAttribute('href',url);enemy.setAttribute('width',model.w);enemy.setAttribute('height',model.h);enemy.setAttribute('x',-model.w/2);enemy.setAttribute('y',-model.h);body.setAttribute('visibility','hidden');arm.setAttribute('visibility','hidden');show();};im.onerror=()=>{if(id===serial)layer.dataset.spriteReady='fallback';};im.src=url;return;}
  battleImages().then(images=>{if(id!==serial)return;model=battleComposite(images,sex,next,w);body.setAttribute('href',model.body);armImage.setAttribute('href',model.arm);if(model.weapon){weapon.setAttribute('href',model.weapon);weapon.setAttribute('visibility','visible');}else weapon.setAttribute('visibility','hidden');enemy.setAttribute('visibility','hidden');body.setAttribute('visibility','visible');arm.setAttribute('visibility','visible');show();}).catch(e=>{if(id===serial){layer.dataset.spriteReady='fallback';console.warn('G6 sprite fallback',e);}});
 }
 function pose(p,ground){if(!ready){const foot=fallback.pose(p,ground);return foot;}
  const defeated=Math.abs(p.lean)>60,delta=p.x-(side==='hero'?220:580),advance=Math.max(0,side==='hero'?delta:-delta),step=Math.min(1,advance/203),lean=p.lean*.8;
  const bob=defeated?0:side==='enemy'&&skin==='reaper'?6+Math.sin(performance.now()/440)*2:Math.min(4,step*4),base=ground-bob;
  const direction=side==='hero'||training?1:specs[skin].mirror;
  root.setAttribute('transform',`translate(${p.x} ${base}) scale(${direction} 1)`);
  tilt.setAttribute('transform',`rotate(${defeated?(side==='hero'?-78:72)*direction:lean*p.facing*direction})`);
  if(side==='hero'){
   const factor=gender==='female'?.43:.45;const sx=model.shoulder[0],sy=model.shoulder[1],hand=model.hand;
   body.setAttribute('transform',`translate(${-160*factor} ${-500*factor}) scale(${factor})`);
   const attackAngle=Math.max(-28,Math.min(24,(p.frontArm+35)*.27));
   arm.setAttribute('transform',`translate(${-160*factor} ${-500*factor}) scale(${factor}) rotate(${attackAngle} ${sx} ${sy})`);
   const angle=Math.max(-68,Math.min(48,(p.weapon-100)*.65));weapon.setAttribute('transform',`rotate(${angle} ${hand[0]} ${hand[1]})`);
  }else if(skin==='raider'){enemy.setAttribute('transform',`scale(${1+step*.055} ${1-step*.04})`);}else if(skin==='bulwark'){enemy.setAttribute('transform',`scale(${1+step*.02} ${1-step*.02})`);}else enemy.removeAttribute('transform');
  layer.dataset.ground=String(ground);return {x:p.x,y:ground,scale:side==='enemy'&&skin==='bulwark'?1.5:side==='enemy'&&skin==='raider'?1.4:1,shadow:side==='enemy'&&skin==='reaper'?.65:1};
 }
 return {equip,pose};
}

return { gearImage, artImage, applyTheme, createHeroArt, createBattleVisual };

})();
modules.weaponcatalog=(()=>{
 const {artImage}=modules.graphic;
 const catalog=Object.freeze(Object.fromEntries(Object.entries({...{"p01_axe":{"label":"Дварфская боевая секира","family":"axe","length":180,"grip":[104,82],"asset":"sprite_p01_axe"},"p01_laser":{"label":"Паладинский лазерный меч","family":"blade","length":195,"grip":[50,47],"asset":"sprite_p01_laser"},"p01_katana":{"label":"Огненная катана Этериона","family":"blade","length":184,"grip":[25,46],"asset":"sprite_p01_katana"},"p01_spear":{"label":"Копьё Пустоты","family":"blade","length":205,"grip":[46,116],"asset":"sprite_p01_spear"},"p01_scythe":{"label":"Чумная коса","family":"axe","length":188,"grip":[99,107],"asset":"sprite_p01_scythe"},"p01_hammer":{"label":"Арканный боевой молот","family":"blunt","length":199,"grip":[74,90],"asset":"sprite_p01_hammer"}},...{"b19_pulseBlade":{"label":"Самодельное мачете","family":"blade","length":145,"grip":[19.0,49.0],"asset":"male_pulseBlade"},"b19_nailBat":{"label":"Бита с гвоздями","family":"blunt","length":149,"grip":[42.0,33.0],"asset":"male_nailBat"},"b19_arcBlade":{"label":"Походный тесак","family":"blade","length":152,"grip":[51.0,42.0],"asset":"male_arcBlade"},"b19_harvestBlade":{"label":"Костяной серп","family":"axe","length":155,"grip":[102.0,30.0],"asset":"male_harvestBlade"},"b19_famineHook":{"label":"Крюковой нож","family":"blade","length":135,"grip":[46.0,42.0],"asset":"male_famineHook"},"b19_ashBlade":{"label":"Жатвенный клинок","family":"blade","length":175,"grip":[102.0,32.0],"asset":"male_ashBlade"},"b19_graveBlade":{"label":"Надгробный клинок","family":"blade","length":172,"grip":[40.0,31.0],"asset":"male_graveBlade"},"b19_ghostSaber":{"label":"Призрачная сабля","family":"blade","length":177,"grip":[42.0,31.0],"asset":"male_ghostSaber"},"b19_silenceBlade":{"label":"Проклятая коса","family":"axe","length":188,"grip":[110.0,16.0],"asset":"male_silenceBlade"},"b19_warBlade":{"label":"Огненная катана","family":"blade","length":184,"grip":[27.0,32.0],"asset":"male_warBlade"},"b19_moltenGreatsword":{"label":"Расплавленный двуручник","family":"blade","length":199,"grip":[50.0,32.0],"asset":"male_moltenGreatsword"},"b19_marshalBlade":{"label":"Цепной топор","family":"axe","length":180,"grip":[49.0,40.0],"asset":"male_marshalBlade"},"b19_crownBlade":{"label":"Командирский клинок","family":"blade","length":183,"grip":[42.0,34.0],"asset":"male_crownBlade"},"b19_conquestSpear":{"label":"Завоевательное копьё","family":"blade","length":205,"grip":[46.0,37.0],"asset":"male_conquestSpear"},"b19_sovereignBlade":{"label":"Тронный меч","family":"blade","length":195,"grip":[47.0,31.0],"asset":"male_sovereignBlade"}},"none":{"label":"Без оружия","family":"unarmed","length":0,"grip":[0,0]},"basic":{"label":"Самодельный тесак","family":"blade","asset":"profile_weapon3","length":106,"grip":[10,16]},"pulse":{"label":"Стальной мачете","family":"blade","asset":"profile_weapon1","length":145,"grip":[10,19]},"arc":{"label":"Тяжёлый клинок","family":"blade","asset":"profile_weapon2","length":163,"grip":[10,19]},"stick":{"label":"Палка","family":"wood","length":124,"grip":[36,24],"src":"assets/legacy/42231a22bd575db41823.svg"},"club":{"label":"Дубинка","family":"blunt","length":139,"grip":[36,24],"src":"assets/legacy/835fcd3f5639019e221e.svg"},"pipe":{"label":"Металлическая труба","family":"blunt","length":137,"grip":[36,24],"src":"assets/legacy/761ef7982e4964679d96.svg"},"knife":{"label":"Нож","family":"blade","length":82,"grip":[36,24],"src":"assets/legacy/48be3aab0992939f547a.svg"},"nailclub":{"label":"Дубинка с гвоздями","family":"blunt","length":142,"grip":[36,24],"src":"assets/legacy/d58ffea6e11842554007.svg"},"axe":{"label":"Топор","family":"axe","length":137,"grip":[36,24],"src":"assets/legacy/c072b61484884ae0db32.svg"}}).map(([id,d])=>[id,Object.freeze({...d,grip:Object.freeze(d.grip)})])));
 const gripProfiles=Object.freeze({light:Object.freeze({scale:.90,angle:77}),heavy:Object.freeze({scale:.77,angle:87}),two:Object.freeze({scale:.80,angle:85}),firearm:Object.freeze({scale:.90,angle:12})});
 function gripProfile(id){return /^(b21_rifle)$/.test(id)?'firearm':/^(b19_moltenGreatsword|b19_conquestSpear|p01_spear)$/.test(id)?'two':/^(p01_hammer|p01_axe|p01_scythe|b19_marshalBlade|b19_silenceBlade|b19_sovereignBlade|b21_saw)$/.test(id)?'heavy':'light';}
 function resolve(id){const d=catalog[id];if(!d||!d.length)return null;const profile=gripProfile(id),p=gripProfiles[profile];return {...d,length:Math.round(d.length*p.scale),profile,restAngle:p.angle,url:d.src||artImage(d.asset)};}
 return Object.freeze({catalog,resolve,gripProfile,gripProfiles});
})();
modules.handrig=(()=>{
 const RAD=Math.PI/180,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 // Calibrated to the eight actual profile textures, not to the hidden vector rig.
 const elbows=Object.freeze({...{"male_b19_survivor":[142.33,112.55],"male_b19_hunger":[132.3,113.67],"male_b19_death":[139.05,115.02],"male_b19_war":[151.87,115.41],"male_b19_conquest":[162.99,118.27]},male_unarmored:[148,144],male_outlaw:[161,146],male_heavy:[165,150],male_aegis:[153,147],female_unarmored:[146,147],female_outlaw:[160,152],female_heavy:[159,152],female_aegis:[154,149]});
 const axes=Object.freeze({basic:[14,17,65],pulse:[13,21,70],arc:[13,21,70]});
 const cache=new Map();
 function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
 function build(key,m,id,spec,imgs,variant=''){
  const tag=key+'/'+id+'/'+variant;if(cache.has(tag))return cache.get(tag);
  const [ex,ey]=elbows[key]||elbows[key.replace(/_b214_hunter_[0-3]$/,'_outlaw')];const [sx,sy]=m.pivot,[hx,hy]=m.hand;
  // Additional canvas space for the weapon; coordinates stay in original rest space.
  const pad=210,w=m.width+pad*2,h=m.height+pad*2;
  const upper=canvas(m.width,m.height),lower=canvas(w,h);const u=upper.getContext('2d'),l=lower.getContext('2d');
  // Soft overlapping cut through the elbow, never through the hand.
  u.drawImage(imgs[1],0,0);u.globalCompositeOperation='destination-in';
  const ug=u.createLinearGradient(0,ey-2,0,ey+8);ug.addColorStop(0,'#fff');ug.addColorStop(1,'#ffffff00');u.fillStyle=ug;u.fillRect(0,0,m.width,m.height);
  l.translate(pad,pad);l.drawImage(imgs[1],0,0);l.globalCompositeOperation='destination-in';const lg=l.createLinearGradient(0,ey-8,0,ey+2);lg.addColorStop(0,'#ffffff00');lg.addColorStop(1,'#fff');l.fillStyle=lg;l.fillRect(-pad,-pad,w,h);l.globalCompositeOperation='source-over';
  let socket=null;
  if(spec){
   const im=imgs[2],axis=axes[id]??[spec.grip[0],spec.grip[1],90];const scale=spec.length/im.height;
   // The blade is nearly perpendicular to the forearm, held in a closed fist.
   const foreAngle=Math.atan2(hy-ey,hx-ex)/RAD,bladeAngle=foreAngle-82,rotation=(bladeAngle-axis[2])*RAD;
   const gx=hx-2,gy=hy+1;socket={x:gx,y:gy,angle:bladeAngle};
   l.save();l.translate(gx,gy);l.rotate(rotation);l.scale(scale,scale);
   // Expose a short pommel behind the palm on the three metal blades.
   if(axes[id]){l.save();l.rotate((axis[2]-90)*RAD);l.fillStyle='#302920';l.strokeStyle='#171914';l.lineWidth=1.1;l.beginPath();l.roundRect(-5,-28,10,22,3);l.fill();l.stroke();l.strokeStyle='#7b6c56';l.lineWidth=1.5;for(let i=-25;i<-8;i+=4){l.beginPath();l.moveTo(-4,i);l.lineTo(4,i+2);l.stroke();}l.restore();}
   l.drawImage(im,-axis[0],-axis[1]);l.restore();
   // Original glove/fingers occlude the middle of the handle, baked once.
   l.drawImage(imgs[3],0,0);
  }
  const r={upper,lower,pad,elbow:[ex,ey],socket};cache.set(tag,r);return r;
 }
 function angles(p){const v=p.visual??{},fall=v.fall??(Math.abs(p.lean)>60?1:0),salute=v.salute??0,sway=p.y-270;
  let shoulder=clamp((p.frontArm+35)*.35+sway*.8,-55,35),elbow=clamp((p.frontFore+65)*.32,-14,12);
  if(v.arm!==undefined){shoulder=clamp(v.arm*.76,-82,62);elbow=clamp(v.arm*.26,-20,20);}
  if(v.gripShoulder!==undefined)shoulder=clamp(v.gripShoulder,-102,65);
  if(v.gripElbow!==undefined)elbow=clamp(v.gripElbow,-58,42);
  if(fall){shoulder*=1-fall;elbow*=1-fall;}if(salute){shoulder=-65*salute;elbow=-12*salute;}
  return {shoulder,elbow};
 }
 return Object.freeze({build,angles});
})();
modules.profileart=(()=>{
const {resolve:resolveWeapon}=modules.weaponcatalog;
const { artImage, createBattleVisual } = modules.graphic;
const META = {
  "male_unarmored": {
    "width": 382,
    "height": 340,
    "center": 186.5,
    "ground": 333,
    "visibleHeight": 330,
    "pivot": [
      139,
      109
    ],
    "hand": [
      177,
      164
    ],
    "limb": "arm"
  },
  "male_outlaw": {
    "width": 380,
    "height": 340,
    "center": 187.0,
    "ground": 333,
    "visibleHeight": 330,
    "pivot": [
      153,
      115
    ],
    "hand": [
      190,
      164
    ],
    "limb": "arm"
  },
  "male_heavy": {
    "width": 380,
    "height": 340,
    "center": 189.0,
    "ground": 333,
    "visibleHeight": 330,
    "pivot": [
      155,
      123
    ],
    "hand": [
      197,
      165
    ],
    "limb": "arm"
  },
  "male_aegis": {
    "width": 382,
    "height": 340,
    "center": 190.0,
    "ground": 333,
    "visibleHeight": 330,
    "pivot": [
      145,
      115
    ],
    "hand": [
      181,
      165
    ],
    "limb": "arm"
  },
  "female_unarmored": {
    "width": 382,
    "height": 337,
    "center": 185.0,
    "ground": 330,
    "visibleHeight": 322,
    "pivot": [
      138,
      116
    ],
    "hand": [
      175,
      165
    ],
    "limb": "arm"
  },
  "female_outlaw": {
    "width": 380,
    "height": 337,
    "center": 188.5,
    "ground": 328,
    "visibleHeight": 320,
    "pivot": [
      153,
      123
    ],
    "hand": [
      186,
      168
    ],
    "limb": "arm"
  },
  "female_heavy": {
    "width": 380,
    "height": 337,
    "center": 189.5,
    "ground": 330,
    "visibleHeight": 322,
    "pivot": [
      151,
      125
    ],
    "hand": [
      185,
      167
    ],
    "limb": "arm"
  },
  "female_aegis": {
    "width": 382,
    "height": 337,
    "center": 191.5,
    "ground": 330,
    "visibleHeight": 322,
    "pivot": [
      145,
      118
    ],
    "hand": [
      184,
      167
    ],
    "limb": "arm"
  },
  "sentinel": {
    "width": 382,
    "height": 339,
    "center": 197.5,
    "ground": 330,
    "visibleHeight": 313,
    "pivot": [
      159,
      131
    ],
    "hand": null,
    "limb": "arm"
  },
  "raider": {
    "width": 380,
    "height": 339,
    "center": 191.5,
    "ground": 331,
    "visibleHeight": 263,
    "pivot": [
      120,
      155
    ],
    "hand": null,
    "limb": "head"
  },
  "bulwark": {
    "width": 380,
    "height": 339,
    "center": 208.0,
    "ground": 333,
    "visibleHeight": 327,
    "pivot": [
      105,
      155
    ],
    "hand": null,
    "limb": "arm"
  },
  "reaper": {
    "width": 382,
    "height": 339,
    "center": 204.0,
    "ground": 327,
    "visibleHeight": 322,
    "pivot": [
      143,
      112
    ],
    "hand": null,
    "limb": "arm"
  }
};
Object.assign(META,{"scavenger":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":284,"pivot":[120,155],"hand":null,"limb":"head"},"stalker":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":321,"pivot":[143,112],"hand":null,"limb":"arm"},"carapace":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":333,"pivot":[105,155],"hand":null,"limb":"arm"},"ravager":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":270,"pivot":[120,155],"hand":null,"limb":"head"},"hollow":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":321,"pivot":[159,131],"hand":null,"limb":"arm"},"abomination":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":326,"pivot":[105,155],"hand":null,"limb":"arm"},"nightmare":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"},"herald":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"}});
Object.assign(META,{"starved":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":321,"pivot":[159,131],"hand":null,"limb":"arm"},"grainhound":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":270,"pivot":[120,155],"hand":null,"limb":"head"},"huskwalker":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":333,"pivot":[105,155],"hand":null,"limb":"arm"},"soulleech":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"},"faminekeeper":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":326,"pivot":[105,155],"hand":null,"limb":"arm"},"famine":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"}});
Object.assign(META,{"mourner":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":321,"pivot":[159,131],"hand":null,"limb":"arm"},"gravehound":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":270,"pivot":[120,155],"hand":null,"limb":"head"},"ossuary":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":333,"pivot":[105,155],"hand":null,"limb":"arm"},"veil":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"},"gravekeeper":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":326,"pivot":[105,155],"hand":null,"limb":"arm"},"death":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"}});
Object.assign(META,{"dustwalker":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":321,"pivot":[159,131],"hand":null,"limb":"arm"},"carrionmaw":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":270,"pivot":[120,155],"hand":null,"limb":"head"},"withered":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":321,"pivot":[159,131],"hand":null,"limb":"arm"},"locust":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":270,"pivot":[120,155],"hand":null,"limb":"head"},"emptypriest":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"},"hungerknight":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":326,"pivot":[105,155],"hand":null,"limb":"arm"},"mistwalker":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":321,"pivot":[159,131],"hand":null,"limb":"arm"},"bonegnawer":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":270,"pivot":[120,155],"hand":null,"limb":"head"},"cryptguard":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":333,"pivot":[105,155],"hand":null,"limb":"arm"},"ashenveil":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"},"bellkeeper":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":326,"pivot":[105,155],"hand":null,"limb":"arm"},"deathknight":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":326,"pivot":[105,155],"hand":null,"limb":"arm"},"deserter":{"width":621,"height":804,"center":310.5,"ground":792,"visibleHeight":780,"pivot":[188,193],"hand":null,"limb":"arm"},"warhound":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":263,"pivot":[120,155],"hand":null,"limb":"head"},"ironrecruit":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":327,"pivot":[105,155],"hand":null,"limb":"arm"},"firebrand":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":322,"pivot":[143,112],"hand":null,"limb":"arm"},"trenchstalker":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":263,"pivot":[120,155],"hand":null,"limb":"head"},"shrapnel":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":313,"pivot":[159,131],"hand":null,"limb":"arm"},"siegebeast":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":327,"pivot":[105,155],"hand":null,"limb":"arm"},"bloodmarshal":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":322,"pivot":[143,112],"hand":null,"limb":"arm"},"ironlegion":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":327,"pivot":[105,155],"hand":null,"limb":"arm"},"warbrute":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":327,"pivot":[105,155],"hand":null,"limb":"arm"},"warstandard":{"width":606,"height":804,"center":303.0,"ground":792,"visibleHeight":780,"pivot":[139,272],"hand":null,"limb":"arm"},"war":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":322,"pivot":[143,112],"hand":null,"limb":"arm"},"thrall":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":313,"pivot":[159,131],"hand":null,"limb":"arm"},"crownfang":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":263,"pivot":[120,155],"hand":null,"limb":"head"},"oathkeeper":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":327,"pivot":[105,155],"hand":null,"limb":"arm"},"echo":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":322,"pivot":[143,112],"hand":null,"limb":"arm"},"chainwalker":{"width":382,"height":339,"center":197.5,"ground":330,"visibleHeight":313,"pivot":[159,131],"hand":null,"limb":"arm"},"dominion":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":327,"pivot":[105,155],"hand":null,"limb":"arm"},"crownshade":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":322,"pivot":[143,112],"hand":null,"limb":"arm"},"voidhound":{"width":380,"height":339,"center":191.5,"ground":331,"visibleHeight":263,"pivot":[120,155],"hand":null,"limb":"head"},"whiteguard":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":327,"pivot":[105,155],"hand":null,"limb":"arm"},"judicator":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":322,"pivot":[143,112],"hand":null,"limb":"arm"},"regent":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":327,"pivot":[105,155],"hand":null,"limb":"arm"},"conquest":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":322,"pivot":[143,112],"hand":null,"limb":"arm"}});
Object.assign(META,{"famine":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"},"death":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"},"war":{"width":380,"height":339,"center":208.0,"ground":333,"visibleHeight":333,"pivot":[105,155],"hand":null,"limb":"arm"},"conquest":{"width":382,"height":339,"center":204.0,"ground":327,"visibleHeight":327,"pivot":[143,112],"hand":null,"limb":"arm"}});
Object.assign(META,{"scavenger":{"width":442,"height":442,"center":221.5,"ground":379,"visibleHeight":259,"pivot":[129.72,217.44],"hand":null,"limb":"head"},"stalker":{"width":442,"height":442,"center":226.5,"ground":391,"visibleHeight":356,"pivot":[148.76,164.4],"hand":null,"limb":"arm"},"carapace":{"width":442,"height":442,"center":226.5,"ground":413,"visibleHeight":395,"pivot":[141.28,199.08],"hand":null,"limb":"arm"},"ravager":{"width":442,"height":442,"center":218.5,"ground":413,"visibleHeight":382,"pivot":[167.12,189.56],"hand":null,"limb":"arm"}});
Object.assign(META,{"famine":{"width":389,"height":401,"center":227.64,"ground":393,"visibleHeight":385,"pivot":[186.84,141.96],"hand":null,"limb":"arm"},"death":{"width":429,"height":410,"center":222.2,"ground":402,"visibleHeight":394,"pivot":[211.32,170.52],"hand":null,"limb":"arm"},"war":{"width":476,"height":425,"center":234.44,"ground":417,"visibleHeight":409,"pivot":[203.84,141.96],"hand":null,"limb":"arm"},"conquest":{"width":468,"height":425,"center":295.64,"ground":417,"visibleHeight":409,"pivot":[276.6,156.92],"hand":null,"limb":"arm"}});
Object.assign(META,{"hollow":{"width":243,"height":373,"center":121.5,"ground":364,"visibleHeight":355,"pivot":[60.48,107.28],"hand":null,"limb":"arm"},"abomination":{"width":325,"height":438,"center":162.5,"ground":429,"visibleHeight":420,"pivot":[74.2,190.74],"hand":null,"limb":"arm"},"nightmare":{"width":374,"height":345,"center":187.0,"ground":336,"visibleHeight":326,"pivot":[156.42,108.06],"hand":null,"limb":"head"},"herald":{"width":328,"height":391,"center":164.0,"ground":382,"visibleHeight":372,"pivot":[69.4,140.04],"hand":null,"limb":"arm"}});
Object.assign(META,{"scavenger":{"width":874,"height":691,"center":437.0,"ground":679,"visibleHeight":667,"pivot":[249.36,192.44],"hand":null,"limb":"head"},"stalker":{"width":792,"height":874,"center":396.0,"ground":862,"visibleHeight":850,"pivot":[260.38,261.79],"hand":null,"limb":"arm"},"carapace":{"width":793,"height":874,"center":396.5,"ground":862,"visibleHeight":850,"pivot":[250.66,304.1],"hand":null,"limb":"arm"},"ravager":{"width":874,"height":795,"center":437.0,"ground":783,"visibleHeight":771,"pivot":[310.49,288.1],"hand":null,"limb":"arm"},"abomination":{"width":874,"height":842,"center":437.0,"ground":830,"visibleHeight":818,"pivot":[224.83,260.09],"hand":null,"limb":"arm"},"hollow":{"width":760,"height":874,"center":380.0,"ground":862,"visibleHeight":850,"pivot":[239.32,298.15],"hand":null,"limb":"arm"}});
Object.assign(META,{"sentinel":{"width":553,"height":451,"center":276.5,"ground":439,"visibleHeight":427,"pivot":[190.82,136.89],"hand":null,"limb":"arm"},"raider":{"width":717,"height":421,"center":358.5,"ground":409,"visibleHeight":397,"pivot":[192.31,192.99],"hand":null,"limb":"head"},"bulwark":{"width":659,"height":614,"center":329.5,"ground":602,"visibleHeight":590,"pivot":[258.81,206.41],"hand":null,"limb":"arm"},"reaper":{"width":656,"height":609,"center":328.0,"ground":597,"visibleHeight":585,"pivot":[293.66,151.02],"hand":null,"limb":"arm"}});
Object.assign(META,{"carrionmaw":{"width":498,"height":364,"center":249.0,"ground":352,"visibleHeight":340,"pivot":[195,117],"hand":null,"limb":"head"},"huskwalker":{"width":465,"height":464,"center":232.5,"ground":452,"visibleHeight":440,"pivot":[110,155],"hand":null,"limb":"arm"},"locust":{"width":524,"height":404,"center":262.0,"ground":392,"visibleHeight":380,"pivot":[171,197],"hand":null,"limb":"head"},"grainhound":{"width":499,"height":462,"center":249.5,"ground":450,"visibleHeight":438,"pivot":[254,145],"hand":null,"limb":"head"},"withered":{"width":483,"height":513,"center":241.5,"ground":501,"visibleHeight":489,"pivot":[273,135],"hand":null,"limb":"arm"},"soulleech":{"width":533,"height":528,"center":266.5,"ground":516,"visibleHeight":504,"pivot":[204,227],"hand":null,"limb":"arm"}});
Object.assign(META,{"nightmare":{"width":451,"height":386,"center":225.5,"ground":372,"visibleHeight":358,"pivot":[175,121],"hand":null,"limb":"head"},"herald":{"width":449,"height":443,"center":224.5,"ground":429,"visibleHeight":415,"pivot":[166,131],"hand":null,"limb":"arm"},"starved":{"width":389,"height":426,"center":194.5,"ground":412,"visibleHeight":398,"pivot":[144,120],"hand":null,"limb":"arm"},"dustwalker":{"width":458,"height":424,"center":229.0,"ground":410,"visibleHeight":396,"pivot":[189,123],"hand":null,"limb":"arm"},"faminekeeper":{"width":445,"height":444,"center":222.5,"ground":430,"visibleHeight":416,"pivot":[178,139],"hand":null,"limb":"arm"},"emptypriest":{"width":437,"height":442,"center":218.5,"ground":428,"visibleHeight":414,"pivot":[164,122],"hand":null,"limb":"arm"},"hungerknight":{"width":453,"height":439,"center":226.5,"ground":425,"visibleHeight":411,"pivot":[202,154],"hand":null,"limb":"arm"}});
Object.assign(META,{"mourner":{"width":362,"height":336,"center":181.0,"ground":322,"visibleHeight":308,"pivot":[179,89],"hand":null,"limb":"arm"},"gravehound":{"width":362,"height":275,"center":181.0,"ground":261,"visibleHeight":247,"pivot":[123,82],"hand":null,"limb":"head"},"ossuary":{"width":340,"height":367,"center":170.0,"ground":353,"visibleHeight":339,"pivot":[94,114],"hand":null,"limb":"arm"},"veil":{"width":347,"height":352,"center":173.5,"ground":338,"visibleHeight":324,"pivot":[114,97],"hand":null,"limb":"arm"},"gravekeeper":{"width":374,"height":367,"center":187.0,"ground":353,"visibleHeight":339,"pivot":[96,117],"hand":null,"limb":"arm"},"mistwalker":{"width":349,"height":347,"center":174.5,"ground":333,"visibleHeight":319,"pivot":[135,105],"hand":null,"limb":"arm"},"bonegnawer":{"width":380,"height":311,"center":190.0,"ground":297,"visibleHeight":283,"pivot":[164,135],"hand":null,"limb":"head"},"cryptguard":{"width":375,"height":346,"center":187.5,"ground":332,"visibleHeight":318,"pivot":[156,92],"hand":null,"limb":"arm"},"ashenveil":{"width":369,"height":354,"center":184.5,"ground":340,"visibleHeight":326,"pivot":[142,117],"hand":null,"limb":"arm"},"bellkeeper":{"width":376,"height":367,"center":188.0,"ground":353,"visibleHeight":339,"pivot":[152,106],"hand":null,"limb":"arm"},"deathknight":{"width":376,"height":364,"center":188.0,"ground":350,"visibleHeight":336,"pivot":[174,123],"hand":null,"limb":"arm"}});
Object.assign(META,{"ironlegion":{"width":525,"height":492,"center":262.5,"ground":478,"visibleHeight":464,"pivot":[231,157],"hand":null,"limb":"arm"},"warbrute":{"width":464,"height":488,"center":232.0,"ground":474,"visibleHeight":460,"pivot":[148,136],"hand":null,"limb":"arm"},"warhound":{"width":522,"height":411,"center":261.0,"ground":397,"visibleHeight":383,"pivot":[195,154],"hand":null,"limb":"head"},"bloodmarshal":{"width":471,"height":489,"center":235.5,"ground":475,"visibleHeight":461,"pivot":[228,99],"hand":null,"limb":"arm"},"siegebeast":{"width":568,"height":503,"center":284.0,"ground":489,"visibleHeight":475,"pivot":[315,186],"hand":null,"limb":"arm"},"firebrand":{"width":526,"height":513,"center":263.0,"ground":499,"visibleHeight":485,"pivot":[239,157],"hand":null,"limb":"arm"}});
Object.assign(META,{"ironrecruit":{"width":447,"height":629,"center":223.5,"ground":617,"visibleHeight":605,"pivot":[190,155],"hand":null,"limb":"arm"},"trenchstalker":{"width":418,"height":612,"center":209.0,"ground":600,"visibleHeight":588,"pivot":[244,129],"hand":null,"limb":"arm"},"shrapnel":{"width":445,"height":638,"center":222.5,"ground":626,"visibleHeight":614,"pivot":[308,138],"hand":null,"limb":"arm"}});
Object.assign(META,{"judicator":{"width":447,"height":539,"center":223.5,"ground":525,"visibleHeight":511,"pivot":[166,187],"hand":null,"limb":"arm"},"regent":{"width":507,"height":541,"center":253.5,"ground":527,"visibleHeight":513,"pivot":[188,178],"hand":null,"limb":"arm"},"echo":{"width":494,"height":537,"center":247.0,"ground":523,"visibleHeight":509,"pivot":[190,154],"hand":null,"limb":"arm"},"dominion":{"width":467,"height":520,"center":233.5,"ground":506,"visibleHeight":492,"pivot":[230,107],"hand":null,"limb":"arm"},"crownshade":{"width":475,"height":542,"center":237.5,"ground":528,"visibleHeight":514,"pivot":[183,143],"hand":null,"limb":"arm"},"whiteguard":{"width":557,"height":559,"center":278.5,"ground":545,"visibleHeight":531,"pivot":[223,165],"hand":null,"limb":"arm"},"thrall":{"width":450,"height":484,"center":225.0,"ground":470,"visibleHeight":456,"pivot":[187,125],"hand":null,"limb":"arm"},"crownfang":{"width":612,"height":395,"center":306.0,"ground":381,"visibleHeight":367,"pivot":[229,123],"hand":null,"limb":"head"},"oathkeeper":{"width":570,"height":514,"center":285.0,"ground":500,"visibleHeight":486,"pivot":[255,130],"hand":null,"limb":"arm"},"chainwalker":{"width":471,"height":522,"center":235.5,"ground":508,"visibleHeight":494,"pivot":[189,115],"hand":null,"limb":"arm"},"voidhound":{"width":627,"height":469,"center":313.5,"ground":455,"visibleHeight":441,"pivot":[214,213],"hand":null,"limb":"head"}});
const ENEMY_VARIANTS={"scavenger":{"base":"raider","height":155,"width":1},"stalker":{"base":"reaper","height":215,"width":1},"carapace":{"base":"bulwark","height":237,"width":1},"ravager":{"base":"raider","height":218,"width":1},"hollow":{"base":"sentinel","height":224,"width":1},"abomination":{"base":"bulwark","height":245,"width":1},"nightmare":{"base":"raider","height":200,"width":1},"herald":{"base":"sentinel","height":246,"width":1},"starved":{"base":"sentinel","height":215,"width":1},"grainhound":{"base":"raider","height":211,"width":1},"huskwalker":{"base":"bulwark","height":238,"width":1},"soulleech":{"base":"reaper","height":225,"width":1},"faminekeeper":{"base":"bulwark","height":254,"width":1},"famine":{"base":"reaper","height":245,"width":1.0},"mourner":{"base":"sentinel","height":218,"width":1},"gravehound":{"base":"raider","height":178,"width":1},"ossuary":{"base":"bulwark","height":242,"width":1},"veil":{"base":"reaper","height":230,"width":1},"gravekeeper":{"base":"bulwark","height":245,"width":1},"death":{"base":"reaper","height":243,"width":1.0},"dustwalker":{"base":"sentinel","height":212,"width":1},"carrionmaw":{"base":"raider","height":170,"width":1},"withered":{"base":"sentinel","height":235,"width":1},"locust":{"base":"raider","height":172,"width":1},"emptypriest":{"base":"sentinel","height":235,"width":1},"hungerknight":{"base":"bulwark","height":245,"width":1},"mistwalker":{"base":"sentinel","height":224,"width":1},"bonegnawer":{"base":"raider","height":181,"width":1},"cryptguard":{"base":"sentinel","height":235,"width":1},"ashenveil":{"base":"reaper","height":227,"width":1},"bellkeeper":{"base":"sentinel","height":235,"width":1},"deathknight":{"base":"sentinel","height":238,"width":1},"deserter":{"base":"sentinel","height":195,"width":0.91},"warhound":{"base":"raider","height":182,"width":1},"ironrecruit":{"base":"sentinel","height":224,"width":1},"firebrand":{"base":"reaper","height":226,"width":1},"trenchstalker":{"base":"sentinel","height":218,"width":1},"shrapnel":{"base":"bulwark","height":238,"width":1},"siegebeast":{"base":"bulwark","height":242,"width":1},"bloodmarshal":{"base":"sentinel","height":232,"width":1},"ironlegion":{"base":"sentinel","height":232,"width":1},"warbrute":{"base":"bulwark","height":250,"width":1},"warstandard":{"base":"reaper","height":225,"width":0.91},"war":{"base":"bulwark","height":260,"width":1.0},"thrall":{"base":"sentinel","height":199,"width":1},"crownfang":{"base":"raider","height":168,"width":1},"oathkeeper":{"base":"sentinel","height":236,"width":1},"echo":{"base":"reaper","height":230,"width":1},"chainwalker":{"base":"sentinel","height":219,"width":1},"dominion":{"base":"bulwark","height":235,"width":1},"crownshade":{"base":"reaper","height":225,"width":1},"voidhound":{"base":"raider","height":180,"width":1},"whiteguard":{"base":"reaper","height":244,"width":1},"judicator":{"base":"reaper","height":220,"width":1},"regent":{"base":"sentinel","height":240,"width":1},"conquest":{"base":"reaper","height":250,"width":1.0},"sentinel":{"base":"sentinel","height":210,"width":1},"raider":{"base":"raider","height":154,"width":1},"bulwark":{"base":"bulwark","height":237,"width":1},"reaper":{"base":"reaper","height":225,"width":1}};
const B185_IDLE={"nightmare":[420,2.8],"herald":[620,1.2],"starved":[440,2.2],"dustwalker":[460,1.8],"faminekeeper":[720,1.3],"emptypriest":[620,1.2],"hungerknight":[720,1.3]};
Object.assign(B185_IDLE,{"mourner":[460,1.8],"gravehound":[420,2.8],"ossuary":[720,1.3],"veil":[530,2.2],"gravekeeper":[720,1.3],"mistwalker":[620,1.2],"bonegnawer":[420,2.8],"cryptguard":[460,1.8],"ashenveil":[530,2.2],"bellkeeper":[620,1.2],"deathknight":[460,1.8]});
Object.assign(B185_IDLE,{"ironlegion":[460,1.8],"warbrute":[720,1.3],"warhound":[420,2.8],"bloodmarshal":[460,1.8],"siegebeast":[780,0.7],"firebrand":[530,2.2]});
Object.assign(B185_IDLE,{"ironrecruit":[460,1.6],"trenchstalker":[460,1.6],"shrapnel":[720,1.1]});
Object.assign(B185_IDLE,{"deserter":[470,1.9],"warstandard":[690,1.3]});
Object.assign(B185_IDLE,{"judicator":[610,1.3],"regent":[460,1.5],"echo":[610,1.3],"dominion":[720,1.1],"crownshade":[610,1.3],"whiteguard":[530,1.7],"thrall":[460,1.5],"crownfang":[420,2.1],"oathkeeper":[460,1.5],"chainwalker":[460,1.5],"voidhound":[420,2.1]});
Object.assign(META,{"male_b19_survivor":{"width":382,"height":340,"center":190,"ground":333,"visibleHeight":330,"pivot":[151.79,65.21],"hand":[155.85,154.48],"limb":"arm"},"male_b19_hunger":{"width":382,"height":340,"center":190,"ground":333,"visibleHeight":330,"pivot":[148.5,65.09],"hand":[132.3,156.87],"limb":"arm"},"male_b19_death":{"width":382,"height":340,"center":190,"ground":333,"visibleHeight":330,"pivot":[156.6,65.09],"hand":[145.8,156.87],"limb":"arm"},"male_b19_war":{"width":382,"height":340,"center":190,"ground":333,"visibleHeight":330,"pivot":[167.65,65.45],"hand":[157.13,156.17],"limb":"arm"},"male_b19_conquest":{"width":382,"height":340,"center":190,"ground":333,"visibleHeight":330,"pivot":[181.44,64.26],"hand":[166.95,159.11],"limb":"arm"}});
const W={basic:3,pulse:1,arc:2,none:0};
for(const sex of ['male','female'])for(let i=0;i<4;i++)META[sex+'_b214_hunter_'+i]={...META[sex+'_outlaw']};
function createProfileVisual(layer,fallback,side,training=false){
 if(training&&side==='enemy')return createBattleVisual(layer,fallback,side,training);
 const ns='http://www.w3.org/2000/svg',make=(tag,attrs,parent)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));parent.append(el);return el;};
 const root=make('g',{'data-renderer':'profile-sprite',visibility:'hidden'},layer),tilt=make('g',{},root),squash=make('g',{},tilt),space=make('g',{},squash),body=make('image',{},space),joint=make('g',{'data-animated-limb':''},space),limb=make('image',{},joint),weaponPivot=make('g',{'data-weapon-pivot':''},joint),weapon=make('image',{visibility:'hidden'},weaponPivot),fingers=make('image',{visibility:'hidden','data-grip-fingers':''},joint);
 const foreJoint=make('g',{'data-grip-joint':''},joint),foreImage=make('image',{visibility:'hidden'},foreJoint);
 let serial=0,model=null,ready=false,skin='sentinel',sex='male',handRig=null;
 const h={sentinel:210,raider:154,bulwark:237,reaper:225};
 const attr=(el,values)=>{for(const [k,v] of Object.entries(values))el.setAttribute(k,String(v));};
 function equip(next,gender='male',w='basic',extras={}){
  const id=++serial,variant=side==='enemy'?ENEMY_VARIANTS[next]:null;skin=variant?.base??next;sex=gender;ready=false;root.setAttribute('visibility','hidden');fallback.root.setAttribute('visibility','visible');fallback.equip(/^(b19_|b214_)/.test(skin)?'aegis':skin,gender);fallback.equipWeapon(Object.hasOwn(W,w)?w:'basic');
  Object.assign(layer.dataset,{spriteReady:'loading',skin:next,weapon:w,sex:gender,facing:side==='hero'?'right':'left'});
  const key=side==='hero'?gender+'_'+next:next,m=META[key]??META[variant?.base??key];if(!m){layer.dataset.spriteReady='fallback';return;}
  const urls=[artImage('profile_'+key+'_body'),artImage('profile_'+key+'_limb')];const spec=side==='hero'?resolveWeapon(w):null;if(spec)urls.push(spec.url,artImage('profile_'+key+'_fingers'));
  const sidePack=side==='hero'&&extras?.__r12side;const gearTag=sidePack?String(globalThis.ISKAZHENIE_R10_GRAPHICS.bits(extras)):'';
  Promise.all(urls.map(url=>new Promise((res,rej)=>{const img=new Image();img.onload=()=>res(img);img.onerror=rej;img.src=url;}))).then(async imgs=>{
   if(sidePack){const p=await modules.r12side.images(gender,extras);imgs[0]=p[0];imgs[1]=p[1];if(spec)imgs[3]=p[2];urls[0]=p[0].src;urls[1]=p[1].src;}
   if(id!==serial)return;model=m;const height=side==='hero'?(gender==='female'?207:217):(variant?.height??h[next]),factor=height/m.visibleHeight;
   attr(space,{transform:`scale(${factor*(variant?.width??1)} ${factor}) translate(${-m.center} ${-m.ground})`});attr(body,{href:urls[0],width:m.width,height:m.height});attr(limb,{href:urls[1],width:m.width,height:m.height});
   handRig=null;weapon.setAttribute('visibility','hidden');fingers.setAttribute('visibility','hidden');foreImage.setAttribute('visibility','hidden');
   if(side==='hero'&&m.hand){handRig=modules.handrig.build(key,m,w,spec,imgs,gearTag);attr(limb,{href:handRig.upper.toDataURL(),width:m.width,height:m.height});attr(foreImage,{href:handRig.lower.toDataURL(),x:-handRig.pad,y:-handRig.pad,width:handRig.lower.width,height:handRig.lower.height,visibility:'visible'});}
   ready=true;root.setAttribute('visibility','visible');fallback.root.setAttribute('visibility','hidden');layer.dataset.spriteReady='true';
  }).catch(()=>{if(id===serial)layer.dataset.spriteReady='fallback';});
 }
 function pose(p,ground){if(!ready)return fallback.pose(p,ground);
  const v=p.visual??{},fall=v.fall??(Math.abs(p.lean)>60?1:0),salute=v.salute??0,delta=p.x-(side==='hero'?220:580),advance=Math.max(0,side==='hero'?delta:-delta),step=Math.min(1,advance/203),sway=p.y-270;
  const bob=fall?0:skin==='reaper'?5+Math.sin(performance.now()/400)*2:Math.min(3,step*3);
  const lift=(v.lift??0)*(1-fall),rotation=fall?(side==='hero'?-78:72)*fall:(v.lean??p.lean)*p.facing*.63;
  attr(root,{transform:`translate(${p.x} ${ground-bob-lift-12*fall})`});attr(tilt,{transform:`rotate(${rotation})`});
  const breathing=fall?1:1+sway*.006,compress=fall?0:skin==='raider'?step*.035:step*.018,stretch=(v.squash??0)*(1-fall);attr(squash,{transform:`scale(${(1+compress-stretch*.6)*(1-.18*fall)} ${(breathing-compress+stretch)*(1-.18*fall)})`});
  const [x,y]=model.pivot;let angle=0;
  if(!fall){if(side==='hero')angle=Math.max(-48,Math.min(22,(p.frontArm+35)*.43+(p.frontFore+65)*.07+sway*1.1));else if(skin==='raider')angle=Math.max(-10,Math.min(12,-(p.frontArm+35)*.10+sway*1.4));else angle=Math.max(-22,Math.min(34,-(p.frontArm+35)*.29+sway*1.5));}
  if(v.arm!==undefined)angle=v.arm;else if(side==='enemy'&&Object.hasOwn(B185_IDLE,layer.dataset.skin)){const [period,amp]=B185_IDLE[layer.dataset.skin];angle=Math.sin(performance.now()/period)*amp;}else if(side==='enemy'&&['carrionmaw','huskwalker','locust','grainhound','withered','soulleech'].includes(layer.dataset.skin))angle=Math.sin(performance.now()/({carrionmaw:320,huskwalker:710,locust:240,grainhound:590,withered:480,soulleech:390}[layer.dataset.skin]))*({carrionmaw:3,huskwalker:1.6,locust:3.5,grainhound:2,withered:2.1,soulleech:3}[layer.dataset.skin]);else if(side==='enemy'&&['sentinel','raider','bulwark','reaper'].includes(layer.dataset.skin))angle=Math.sin(performance.now()/({sentinel:430,raider:300,bulwark:730,reaper:510}[layer.dataset.skin]))*({sentinel:3,raider:3.5,bulwark:1.8,reaper:3.2}[layer.dataset.skin]);else if(side==='enemy'&&['scavenger','stalker','carapace','ravager'].includes(layer.dataset.skin))angle=Math.sin(performance.now()/({scavenger:270,stalker:410,carapace:650,ravager:330}[layer.dataset.skin]))*({scavenger:4,stalker:5,carapace:2,ravager:6}[layer.dataset.skin]); else if(side==='enemy'&&['famine','death','war','conquest'].includes(layer.dataset.skin))angle=Math.sin(performance.now()/560)*2.5; else if(side==='enemy'&&['hollow','abomination','nightmare','herald'].includes(layer.dataset.skin))angle=Math.sin(performance.now()/({hollow:390,abomination:690,nightmare:260,herald:520}[layer.dataset.skin]))*({hollow:2.6,abomination:1.6,nightmare:3.1,herald:2.1}[layer.dataset.skin]); if(fall)angle*=1-fall; if(salute)angle=(side==='hero'?-65:skin==='raider'?-10:28)*salute;
  if(handRig){const a=modules.handrig.angles(p);angle=a.shoulder;const [ex,ey]=handRig.elbow;attr(foreJoint,{transform:`rotate(${a.elbow} ${ex} ${ey})`});layer.dataset.gripEngine='rigid-grip-v1';layer.dataset.gripElbow=String(a.elbow);}
  attr(joint,{transform:`rotate(${angle} ${x} ${y})`});
  if(model.hand&&!handRig){const [hx,hy]=model.hand;const blade=fall?(-97+90*fall-angle):salute?-145-angle: v.blade!==undefined?-97+v.blade-angle:-97+(p.weapon-100)*.29;attr(weaponPivot,{transform:`translate(${hx} ${hy}) rotate(${blade})`});layer.dataset.bladeAngle=String(blade+angle);}
  Object.assign(layer.dataset,{ground:String(ground),limbAngle:String(angle),motion:v.id??'idle',fall:String(fall),salute:String(salute),lift:String(lift)});return {x:p.x,y:ground,scale:(skin==='bulwark'?1.5:skin==='raider'?1.4:1)*(1+fall*.45),shadow:(skin==='reaper'?.65:1)*(1-lift*.012)};
 }
 return {equip,pose};
}
return { createProfileVisual, actorMetadata: META, actorWeapons: W };

})();
modules.kontrasprite=(()=>{
/*
The MIT License (MIT)

Copyright (c) 2015 Steven Lambert

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

*/
// Kontra.js v5.0.0, vector and sprite components from kontra.min.js.
// Upstream: https://github.com/straker/kontra/blob/v5.0.0/kontra.min.js
// Upstream blob: cbc100e2449a6bd2cc11b5928cabb33d4a50c5c3
// Copyright (c) 2015 Steven Lambert. MIT. See LICENSE-Kontra.txt.
// Isolated namespace; unrelated keyboard, pointer, storage and loop modules omitted.
const kontra={};
(function(){class t{constructor(t,e){this._x=t||0,this._y=e||0}add(t,e){this.x+=(t.x||0)*(e||1),this.y+=(t.y||0)*(e||1)}clamp(t,e,i,s){this._c=!0,this._a=t,this._b=e,this._d=i,this._e=s}get x(){return this._x}get y(){return this._y}set x(t){this._x=this._c?Math.min(Math.max(this._a,t),this._d):t}set y(t){this._y=this._c?Math.min(Math.max(this._b,t),this._e):t}}kontra.vector=((e,i)=>new t(e,i)),kontra.vector.prototype=t.prototype;class e{init(t,e,i,s){for(e in t=t||{},this.position=kontra.vector(t.x,t.y),this.velocity=kontra.vector(t.dx,t.dy),this.acceleration=kontra.vector(t.ddx,t.ddy),this.width=this.height=this.rotation=0,this.ttl=1/0,this.anchor={x:0,y:0},this.context=kontra.context,t)this[e]=t[e];if(i=t.image)this.image=i,this.width=i.width,this.height=i.height;else if(i=t.animations){for(e in i)this.animations[e]=i[e].clone(),s=s||i[e];this._ca=s,this.width=s.width,this.height=s.height}return this}get x(){return this.position.x}get y(){return this.position.y}get dx(){return this.velocity.x}get dy(){return this.velocity.y}get ddx(){return this.acceleration.x}get ddy(){return this.acceleration.y}set x(t){this.position.x=t}set y(t){this.position.y=t}set dx(t){this.velocity.x=t}set dy(t){this.velocity.y=t}set ddx(t){this.acceleration.x=t}set ddy(t){this.acceleration.y=t}isAlive(){return this.ttl>0}collidesWith(t){if(this.rotation||t.rotation)return null;let e=this.x-this.width*this.anchor.x,i=this.y-this.height*this.anchor.y,s=t.x,n=t.y;return t.anchor&&(s-=t.width*t.anchor.x,n-=t.height*t.anchor.y),e<s+t.width&&e+this.width>s&&i<n+t.height&&i+this.height>n}update(t){this.advance(t)}render(){this.draw()}playAnimation(t){this._ca=this.animations[t],this._ca.loop||this._ca.reset()}advance(t){this.velocity.add(this.acceleration,t),this.position.add(this.velocity,t),this.ttl--,this._ca&&this._ca.update(t)}draw(){let t=-this.width*this.anchor.x,e=-this.height*this.anchor.y;this.context.save(),this.context.translate(this.x,this.y),this.rotation&&this.context.rotate(this.rotation),this.image?this.context.drawImage(this.image,t,e):this._ca?this._ca.render({x:t,y:e,context:this.context}):(this.context.fillStyle=this.color,this.context.fillRect(t,e,this.width,this.height)),this.context.restore()}}kontra.sprite=(t=>(new e).init(t)),kontra.sprite.prototype=e.prototype})();
const createKontraSprite=kontra.sprite;
return { createKontraSprite };

})();
modules.trainingvisual=(()=>{
// G7.1: pilot external sprite renderer. Only the training target uses Kontra.
// The legacy renderer remains live beneath it and takes over on any failure.
// Render a cached local PNG with the genuine Kontra sprite; pose and ground
// transform stay in the original scene coordinate system. No external loop,
// input, storage, network, or timing dependency. No SVG foreignObject needed.
const { createKontraSprite } = modules.kontrasprite;
const { createBattleVisual, artImage } = modules.graphic;
function createTrainingVisual(layer,fallback,side,training){
 const legacy=createBattleVisual(layer,fallback,side,training);
 const oldRoot=layer.querySelector('[data-renderer="sprite"]');
 const ns='http://www.w3.org/2000/svg';
 const root=document.createElementNS(ns,'g'),image=document.createElementNS(ns,'image');
 root.setAttribute('data-renderer','kontra-sprite');root.setAttribute('visibility','hidden');root.append(image);layer.append(root);
 image.setAttribute('x','-64');image.setAttribute('y','-224');image.setAttribute('width','128');image.setAttribute('height','234');
 let active=false,serial=0,broken=false,skin='sentinel';
 const restore=()=>{active=false;broken=true;serial++;root.setAttribute('visibility','hidden');oldRoot.setAttribute('visibility','visible');oldRoot.removeAttribute('display');layer.dataset.visualEngine='legacy-fallback';};
 function equip(...args){
  skin=args[0];legacy.equip(...args);root.setAttribute('visibility','hidden');active=false;oldRoot.setAttribute('visibility','visible');oldRoot.removeAttribute('display');
  if(broken){layer.dataset.visualEngine='legacy-fallback';return;}
  const id=++serial;layer.dataset.visualEngine='legacy-loading';
  try{
   const src=artImage('training_dummy');if(!src)throw Error('Missing local dummy asset');
   const bitmap=new Image();bitmap.onerror=()=>{if(id===serial)restore();};
   bitmap.onload=()=>{if(id!==serial)return;try{
    const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
    const context=canvas.getContext('2d');if(!context)throw Error('Canvas 2D unavailable');
    const sprite=createKontraSprite({x:0,y:0,image:bitmap,context});sprite.render();
    const png=canvas.toDataURL('image/png');if(!png.startsWith('data:image/png;base64,'))throw Error('Invalid sprite output');
    // Decode the generated sprite before hiding the current renderer.
    const check=new Image();check.onerror=()=>{if(id===serial)restore();};check.onload=()=>{if(id!==serial)return;try{image.setAttribute('href',png);active=true;layer.dataset.visualEngine='kontra-5.0.0';}catch{restore();}};check.src=png;
   }catch{restore();}};bitmap.src=src;
  }catch{restore();}
 }
 function pose(p,ground){
  if(!active)return legacy.pose(p,ground);
  try{
   // Same training pose rules as the existing renderer, no readback from it.
   const defeated=Math.abs(p.lean)>60,advance=Math.max(0,580-p.x),step=Math.min(1,advance/203);
   const bob=defeated?0:skin==='reaper'?6+Math.sin(performance.now()/440)*2:Math.min(4,step*4);
   const lean=defeated?72:p.lean*.8*p.facing;
   if(!Number.isFinite(lean)||!Number.isFinite(p.x)||!Number.isFinite(ground))throw Error('Invalid pose');
   root.setAttribute('transform',`translate(${p.x} ${ground-bob}) scale(1 1)`);
   image.setAttribute('transform',`rotate(${lean})`);
   layer.dataset.ground=String(ground);
   root.setAttribute('visibility','visible');oldRoot.setAttribute('visibility','hidden');oldRoot.setAttribute('display','none');fallback.root.setAttribute('display','none');
   return {x:p.x,y:ground,scale:skin==='bulwark'?1.5:skin==='raider'?1.4:1,shadow:skin==='reaper'?.65:1};
  }catch{restore();return legacy.pose(p,ground);}
 }
 return {equip,pose};
}
return { createTrainingVisual };

})();
modules.locomotion=(()=>{
 // Presentation-only profile texture deformation. No gameplay or asset changes.
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
 const mix=(a,b,t)=>a+(b-a)*t;
 function sample(t,c,travel,reduced=false){
  const d=Math.abs(travel),returning=t>c,dir=returning?-1:1;
  // Alternating support/swing phases driven by distance, not frame rate.
  const stride=56,phase=((dir*d/stride)%1+1)%1,edge=smooth(d/24)*smooth(Math.abs(t-c)/.075),gain=reduced?.30:1;
  function foot(offset){const p=(phase+offset)%1;const swing=p>=.5;const u=swing?(p-.5)*2:p*2;
   const x=(swing?mix(-14,14,smooth(u)):mix(14,-14,u))*dir;
   return {x:x*edge*gain,lift:(swing?Math.sin(Math.PI*u)*12:0)*edge*gain};}
  const load=Math.max(0,1-Math.abs(t-c)/.19)*smooth(d/40)*gain;
  return {rear:foot(0),front:foot(.5),hip:load*4,weight:load*5,phase,returning};
 }
 function drawLower(ctx,image,m,pose,factor){
  const cut=175,split=201,w=image.width,h=image.height;
  const rows=[cut,206,244,286,h];
  for(const [lo,hi,foot,sign] of [[0,split,pose.rear,-1],[split,w,pose.front,1]]){
   const dx=foot.x/factor,dy=-foot.lift/factor,hip=pose.hip/factor,weight=pose.weight/factor;
   const xs=[0,weight*.12,dx*.45+weight*.28+sign*hip*.25,dx*.81,dx];
   const ys=[hip,hip*.8,hip*.42+dy*.45,dy*.85,dy];
   for(let i=0;i<rows.length-1;i++){
    const y=rows[i],height=rows[i+1]-y;
    // Affine shear/scale per horizontal band, continuous at each knee/shin boundary.
    const a=(xs[i+1]-xs[i])/height,b=1+(ys[i+1]-ys[i])/height;
    const top=i===0?y:Math.max(cut,y-.65),bottom=Math.min(h,rows[i+1]+.65);
    ctx.save();ctx.transform(1,0,a,b,xs[i]-a*y,ys[i]+y*(1-b));
    ctx.drawImage(image,lo,top,hi-lo,bottom-top,lo,top,hi-lo,bottom-top);ctx.restore();
   }
  }
 }
 return Object.freeze({sample,drawLower});
})();
modules.kontraactor=(()=>{
// G7.1 actor pilot. Kontra v5 sprite runtime renders all local actor layers.
// Game choreography remains authoritative; no independent time or damage loop.
const {createKontraSprite}=modules.kontrasprite;
const {sample:sampleLocomotion,drawLower}=modules.locomotion;
const {createProfileVisual,actorMetadata:META}=modules.profileart;
const {resolve:resolveWeapon}=modules.weaponcatalog;
const {artImage}=modules.graphic;
const NS='http://www.w3.org/2000/svg',XHTML='http://www.w3.org/1999/xhtml';
const RAD=Math.PI/180;
function createKontraActor(layer,fallback,side,training){
 const legacy=createProfileVisual(layer,fallback,side,training);
 const oldRoot=layer.querySelector('[data-renderer="profile-sprite"]');
 const fo=document.createElementNS(NS,'foreignObject');
 fo.setAttribute('data-renderer','kontra-actor');fo.setAttribute('visibility','hidden');fo.setAttribute('pointer-events','none');
 const width=400,height=400,ox=200,oy=305,ratio=2;
 for(const [k,v] of Object.entries({x:-ox,y:-oy,width,height}))fo.setAttribute(k,String(v));
 const canvas=document.createElementNS(XHTML,'canvas');canvas.width=width*ratio;canvas.height=height*ratio;
 canvas.style.cssText='display:block;width:100%;height:100%;pointer-events:none';fo.append(canvas);layer.append(fo);
 let serial=0,broken=false,model=null,sprites=null,sex='male',skin='outlaw',active=false,handRig=null;
 // Only hide the legacy layer once a successful new frame exists.
 function restore(){serial++;broken=true;active=false;fo.setAttribute('visibility','hidden');layer.dataset.actorEngine='legacy-fallback';if(layer.dataset.spriteReady==='true'){oldRoot.setAttribute('visibility','visible');oldRoot.removeAttribute('display');fallback.root.setAttribute('visibility','hidden');fallback.root.setAttribute('display','none');}else{fallback.root.setAttribute('visibility','visible');fallback.root.removeAttribute('display');}}
 function load(src){return new Promise((ok,fail)=>{if(!src){fail(Error('Missing actor asset'));return;}const im=new Image();im.onload=()=>ok(im);im.onerror=()=>fail(Error('Actor image decode failed'));im.src=src;});}
 let ctx=null;
 function equip(next,gender='male',w='basic',extras={}){
  const id=++serial;active=false;fo.setAttribute('visibility','hidden');oldRoot.removeAttribute('display');fallback.root.removeAttribute('display');legacy.equip(next,gender,w,extras);skin=next;sex=gender;
  if(broken){layer.dataset.actorEngine='legacy-fallback';return;}
  layer.dataset.actorEngine='legacy-loading';
  try{
   if(!('SVGForeignObjectElement' in window))throw Error('ForeignObject unavailable');
   ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas 2D unavailable');
   const key=gender+'_'+next,m=META[key],spec=resolveWeapon(w);if(!m)throw Error('Missing actor metadata');
   const urls=[artImage('profile_'+key+'_body'),artImage('profile_'+key+'_limb')];if(spec)urls.push(spec.url,artImage('profile_'+key+'_fingers'));
   Promise.all(urls.map(load)).then(async imgs=>{
    const sidePack=side==='hero'&&extras?.__r12side;const gearTag=sidePack?String(globalThis.ISKAZHENIE_R10_GRAPHICS.bits(extras)):'';
    if(sidePack){const p=await modules.r12side.images(gender,extras);imgs[0]=p[0];imgs[1]=p[1];if(spec)imgs[3]=p[2];}
    if(id!==serial)return;try{
     model=m;const make=image=>createKontraSprite({x:0,y:0,image,context:ctx});handRig=modules.handrig.build(key,m,w,spec,imgs,gearTag);sprites=[make(imgs[0]),make(handRig.upper),make(handRig.lower)];sprites[2].x=-handRig.pad;sprites[2].y=-handRig.pad;
     active=true;
    }catch{restore();}
   }).catch(()=>{if(id===serial)restore();});
  }catch{restore();}
 }
 function pose(p,ground){
  // Legacy maintains its own pose for immediate recovery, even while hidden.
  const foot=legacy.pose(p,ground);
  if(!active){fo.setAttribute('visibility','hidden');return foot;}
  try{
   const v=p.visual??{},fall=v.fall??(Math.abs(p.lean)>60?1:0),salute=v.salute??0,step=Math.min(1,Math.max(0,p.x-220)/203),sway=p.y-270;
   const bob=fall?0:Math.min(3,step*3),lift=(v.lift??0)*(1-fall),rotation=fall?-78*fall:(v.lean??p.lean)*p.facing*.63;
   const breathing=fall?1:1+sway*.006,compress=fall?0:step*.018,stretch=(v.squash??0)*(1-fall);
   const sx=(1+compress-stretch*.6)*(1-.18*fall),sy=(breathing-compress+stretch)*(1-.18*fall);
   const [x,y]=model.pivot;let angle=fall?0:Math.max(-48,Math.min(22,(p.frontArm+35)*.43+(p.frontFore+65)*.07+sway*1.1));
   if(v.arm!==undefined)angle=v.arm;if(fall)angle*=1-fall;if(salute)angle=-65*salute;
   const articulation=modules.handrig.angles(p);angle=articulation.shoulder;const blade=handRig.socket?.angle??0;
   const factor=(sex==='female'?207:217)/model.visibleHeight;
   if(![p.x,ground,bob,lift,rotation,sx,sy,angle,blade,factor].every(Number.isFinite))throw Error('Invalid actor pose');
   ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
   ctx.setTransform(ratio,0,0,ratio,ox*ratio,oy*ratio);
   const walking=side==='hero'&&!fall&&!salute&&v.locomotion&&!/^(b19_|b214_)/.test(skin);
   if(walking){
    ctx.scale(factor,factor);ctx.translate(-model.center,-model.ground);
    const motion=v.locomotion,legs=sampleLocomotion(motion.t,motion.contact,p.x-220,motion.reduced);
    drawLower(ctx,sprites[0].image,model,legs,factor);
    // Upper-body shear pivots at the hips without displacing grounded boots.
    const hipY=175,hip=legs.hip/factor,shear=-Math.tan(Math.max(-18,Math.min(18,rotation))*RAD);
    ctx.transform(1,0,shear,1,-shear*hipY,hip);
    ctx.save();ctx.beginPath();ctx.rect(0,0,model.width,hipY+.8);ctx.clip();sprites[0].render();ctx.restore();
    layer.dataset.legMotion='segmented';layer.dataset.rearLift=legs.rear.lift.toFixed(2);layer.dataset.frontLift=legs.front.lift.toFixed(2);
   }else{
    ctx.rotate(rotation*RAD);ctx.scale(sx,sy);ctx.scale(factor,factor);ctx.translate(-model.center,-model.ground);sprites[0].render();
    layer.dataset.legMotion='idle';layer.dataset.rearLift='0';layer.dataset.frontLift='0';
   }
   ctx.translate(x,y);ctx.rotate(angle*RAD);ctx.translate(-x,-y);sprites[1].render();
   const [ex,ey]=handRig.elbow;ctx.translate(ex,ey);ctx.rotate(articulation.elbow*RAD);ctx.translate(-ex,-ey);sprites[2].render();layer.dataset.gripEngine='rigid-grip-v1';layer.dataset.gripShoulder=String(angle);layer.dataset.gripElbow=String(articulation.elbow);
   fo.setAttribute('transform',`translate(${p.x} ${walking?ground:ground-bob-lift-12*fall})`);fo.setAttribute('visibility','visible');oldRoot.setAttribute('visibility','hidden');oldRoot.setAttribute('display','none');fallback.root.setAttribute('visibility','hidden');fallback.root.setAttribute('display','none');layer.dataset.actorEngine='kontra-actor-5.0.0';
   return foot;
  }catch{restore();return legacy.pose(p,ground);}
 }
 return {equip,pose};
}
return {createKontraActor};
})();

modules.cinematichero=(()=>{
 const frames=[{"id":0,"x":-113.63302340425531,"y":-224.9053085106383,"k":0.4646872340425532,"w":500,"h":500,"grip":[196,257],"tip":[313,350],"head":[209,17,273,89],"shoulder":[191,92],"body":"assets/legacy/098b732d728126195f4d.webp","clean":"assets/legacy/822cb336cdd9de196a7e.webp","hand":"assets/legacy/ab9d36966ac04ea2ee1d.webp","blade":"assets/legacy/5cc2d89b3eead92dad54.webp","handSwap":"assets/legacy/fee82d9cca86e08b5f05.webp"},{"id":1,"x":-119.80225115207372,"y":-242.1161520737327,"k":0.502315668202765,"w":500,"h":500,"grip":[262,237],"tip":[404,148],"head":[244,48,301,117],"shoulder":[224,105],"body":"assets/legacy/aa0fb06f791b1def9967.webp","clean":"assets/legacy/c0728df19327a6f23770.webp","hand":"assets/legacy/9dd3ffe73504b36dd091.webp","blade":"assets/legacy/cc72124627b1a764e24d.webp","handSwap":"assets/legacy/2c34de7968ad42775752.webp"},{"id":2,"x":-131.16240506329115,"y":-244.6079746835443,"k":0.5085527426160338,"w":536,"h":500,"grip":[167,83],"tip":[283,12],"head":[277,57,337,125],"shoulder":[278,122],"body":"assets/legacy/77079321978aee6466e8.webp","clean":"assets/legacy/b815b854d72ef481f14c.webp","hand":"assets/legacy/6581cfd9b22773a55100.webp","blade":"assets/legacy/8d4c1c8d97339ca3f2e4.webp","handSwap":"assets/legacy/d38b317647473fd9c716.webp"},{"id":3,"x":-114.00406546275396,"y":-236.73480586907448,"k":0.4932054176072235,"w":518,"h":504,"grip":[379,182],"tip":[510,246],"head":[254,33,318,106],"shoulder":[218,92],"body":"assets/legacy/0d13dda68f1963d83a44.webp","clean":"assets/legacy/75bd9ce13ba01f47c071.webp","hand":"assets/legacy/6263fd8c491477e516f1.webp","blade":"assets/legacy/fc3d41faaa8e83c76a70.webp","handSwap":"assets/legacy/2021dca277ebd5f65aa5.webp"},{"id":4,"x":-101.33880582524272,"y":-255.93110194174756,"k":0.5332014563106796,"w":582,"h":504,"grip":[418,230],"tip":[553,253],"head":[253,64,319,140],"shoulder":[222,115],"body":"assets/legacy/957a0b5f4f43fc76c759.webp","clean":"assets/legacy/37f108396e1e4570c731.webp","hand":"assets/legacy/d842b8e05662a8174415.webp","blade":"assets/legacy/c42d04f203d367313455.webp","handSwap":"assets/legacy/c3e856af03595efa64b3.webp"},{"id":5,"x":-95.8512938496583,"y":-235.8711548974943,"k":0.4965717539863326,"w":436,"h":504,"grip":[185,220],"tip":[334,119],"head":[159,34,225,105],"shoulder":[148,100],"body":"assets/legacy/26f3305ec60b0e8eb0b4.webp","clean":"assets/legacy/c4b626eb16e0d3ef451e.webp","hand":"assets/legacy/a2ff58e3c08229e872bc.webp","blade":"assets/legacy/271577a12d796a67296f.webp","handSwap":"assets/legacy/8befb4a88114cd95767b.webp"}];
 const {createKontraActor}=modules.kontraactor,{artImage}=modules.graphic,NS='http://www.w3.org/2000/svg';
 const cache=new Map();function load(url){if(!url)return Promise.resolve(null);if(!cache.has(url))cache.set(url,new Promise((ok,fail)=>{const a=new Image();a.onload=()=>ok(a);a.onerror=()=>fail(Error('Sprite decode'));a.src=url;}));return cache.get(url);}
 function compatible(skin,sex,weapon){return skin==='outlaw'&&sex==='male'&&weapon!=='none'&&!!modules.weaponcatalog.resolve(weapon);}
 function sample(t,c,dir){if(!Number.isFinite(t)||!Number.isFinite(c)||c<=0||c>=1)return 1;if(t<.12*c)return 1;if(t<c)return 2;const after=(t-c)/(1-c);if(after<.18)return 3;if(after<.46)return 4;if(after<.82)return 5;return 1;}
 const make=(parent,tag,atts={})=>{const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(atts))el.setAttribute(k,String(v));parent.append(el);return el;};
 function imageBounds(im){const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);return x.getImageData(0,0,c.width,c.height).data;}
 function weaponInfo(im,d){const a=imageBounds(im),[gx,gy]=d.grip;let far=0,fx=gx,fy=gy;for(let y=0;y<im.height;y+=2)for(let x=0;x<im.width;x+=2)if(a[(y*im.width+x)*4+3]>100){const r=(x-gx)**2+(y-gy)**2;if(r>far){far=r;fx=x;fy=y;}}return {angle:Math.atan2(fy-gy,fx-gx),distance:Math.sqrt(far)||1};}
 async function compose(f,weapon,e,d,wi,helm,cape,ring){const [b,h,blade]=await Promise.all([load(weapon==='basic'?f.body:f.clean),load(weapon==='basic'?f.hand:f.handSwap),weapon==='basic'?load(f.blade):null]);const c=document.createElement('canvas');c.width=f.w;c.height=f.h;const g=c.getContext('2d');const [sx,sy]=f.shoulder; const [x0,y0,x1,y1]=f.head;
  if(cape){const wide=e.backpack==='p01_cape'?160:112;if(e.backpack==='war_backpack'){g.save();g.translate(sx+22,sy-12);g.scale(-1,1);g.drawImage(cape,0,0,wide+30,Math.min(350,f.h-sy-20));g.restore();}else g.drawImage(cape,sx-wide+21,sy-7,wide,Math.min(350,f.h-sy-20));}
  g.drawImage(b,0,0);
  if(helm){const bw=x1-x0,bh=y1-y0; if(['p01_head','war_head','death_head'].includes(e.head)){g.save();g.globalCompositeOperation='destination-out';g.beginPath();g.ellipse((x0+x1)/2,(y0+y1)/2-3,bw*.49,bh*.45,0,0,Math.PI*2);g.fill();g.restore();}g.drawImage(helm,x0-7,y0-14,bw+16,bh+16);}
  if(ring&&e.accessory==='death_lantern')g.drawImage(ring,sx+20,sy+130,24,44);
  if(blade)g.drawImage(blade,0,0);else if(d&&wi){const [gx,gy]=f.grip,[tx,ty]=f.tip,angle=Math.atan2(ty-gy,tx-gx);const size=Math.min(245,Math.max(76,Math.hypot(tx-gx,ty-gy)*d.length/106))/wi.distance;g.save();g.translate(gx,gy);g.rotate(angle-wi.angle);g.scale(size,size);g.drawImage(d.img,-d.grip[0],-d.grip[1]);g.restore();}
  g.drawImage(h,0,0);return c.toDataURL('image/png');
 }
 function create(layer,fallback,side,training,legacyFactory=createKontraActor){
  const old=make(layer,'g');for(const child of [...layer.childNodes])if(child!==old)old.append(child);const legacy=legacyFactory(old,fallback,side,training);
  const root=make(layer,'g',{'data-renderer':'frame-engine-b20','display':'none','pointer-events':'none'});const nodes=frames.map(f=>make(root,'image',{x:f.x,y:f.y,width:f.w*f.k,height:f.h*f.k,'data-frame':f.id,display:'none',preserveAspectRatio:'none'}));
  let eligible=false,ready=false,serial=0,current=-1,weaponId='basic';
  function showLegacy(){root.setAttribute('display','none');old.removeAttribute('display');layer.dataset.actorEngine=old.dataset.actorEngine||'legacy';layer.dataset.gripEngine=old.dataset.gripEngine||'';delete layer.dataset.cinematicFrame;}
  async function prepare(id,weapon,e){const spec=modules.weaponcatalog.resolve(weapon),src=weapon==='basic'?null:spec.url;const helmURL=e.head?(e.head==='p01_head'?artImage('wear_p01_head_side'):artImage('wear_'+e.head)):null;const capeURL=e.backpack?(e.backpack==='war_backpack'?artImage('wear_war_cape_side'):['p01_cape','death_backpack','conquest_backpack'].includes(e.backpack)?artImage('wear_'+e.backpack):null):null;const [w,helm,cape,ring]=await Promise.all([load(src),load(helmURL),load(capeURL),load(e.accessory==='death_lantern'?artImage('wear_death_lantern'):null)]);const d=w?{...spec,img:w}:null,wi=w?weaponInfo(w,d):null;const urls=await Promise.all(frames.map(f=>compose(f,weapon,e,d,wi,helm,cape,ring)));if(id!==serial)return;nodes.forEach((g,i)=>g.setAttribute('href',urls[i]));ready=true;layer.dataset.frameHelmet=e.head||'none';layer.dataset.frameCape=e.backpack||'none';}
  function equip(skin,sex='male',weapon='basic',extras={}){const id=++serial;ready=false;weaponId=weapon;eligible=compatible(skin,sex,weapon);legacy.equip(skin,sex,weapon);showLegacy();layer.dataset.skin=skin;layer.dataset.weapon=weapon;layer.dataset.cinematicEligible=String(eligible);if(eligible)prepare(id,weapon,extras&&typeof extras==='object'?extras:{}).catch(e=>{if(id===serial){ready=false;layer.dataset.frameError=String(e);}});}
  function pose(p,ground){const v=p.visual||{},moving=v.locomotion,fall=v.fall||0;if(!eligible||!ready||v.id==='bulwark-charge'||(!moving&&v.id&&!['hit-recoil','dodge','defeat','victory'].includes(v.id))){showLegacy();return legacy.pose(p,ground);}const frame=v.fitting||v.salute?(weaponId==='basic'?0:1):moving?sample(moving.t,moving.contact,''):1;if(current!==frame){if(current>=0)nodes[current].setAttribute('display','none');nodes[frame].removeAttribute('display');current=frame;}const breath=matchMedia('(prefers-reduced-motion: reduce)').matches||moving||fall?0:(p.y-270)*.0028;const tilt=fall?-76*fall:(moving||v.fitting?0:(v.lean??p.lean)*.60);const x=p.x,y=ground-(v.lift||0)-10*fall;root.setAttribute('transform',`translate(${x} ${y}) rotate(${tilt}) scale(${1-.12*fall} ${(1+breath)*(1-.12*fall)})`);root.removeAttribute('display');old.setAttribute('display','none');layer.dataset.actorEngine='paper-doll-b20.3.1';layer.dataset.cinematicFrame=String(frame);layer.dataset.gripEngine='synchronized-body-blade-hand';layer.dataset.spriteReady='ready';return {x,y:ground,scale:1,shadow:1};}
  return {equip,pose};
 }
 return Object.freeze({create,sample,compatible});
})();
modules.paladin=(()=>{
 const assets={"front":{"idle":"assets/legacy/687557704bf35d94861e.webp","still":"assets/legacy/56db5e1b675dbb0d6034.png","thumb":"assets/legacy/38daad7000d91a059777.webp"},"three_quarter":{"idle":"assets/legacy/498e91dbc8338f180dbc.webp","still":"assets/legacy/a6630f0dc7a91674fd2a.png","thumb":"assets/legacy/f084774467a09b9982e3.webp"},"right_profile":{"idle":"assets/legacy/1e95dae2ff59b327b114.webp","still":"assets/legacy/c4816f2474217881dc41.png","thumb":"assets/legacy/5506ebe749bf1b648f55.webp"},"back":{"idle":"assets/legacy/0a620d98b86b7f39a31e.webp","still":"assets/legacy/deaf4b8af60a5f0b12f8.png","thumb":"assets/legacy/5448908ff589fe7639d0.webp"}};
 const views=['front','three_quarter','right_profile','back'],names=['Спереди','Три четверти','Сбоку','Сзади'];
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 function actor(layer,fallback,side,training){
  const legacy=modules.cinematichero.create(layer,fallback,side,training);const ns='http://www.w3.org/2000/svg';const original=[...layer.childNodes];const node=document.createElementNS(ns,'foreignObject');node.setAttribute('x','-124');node.setAttribute('y','-258');node.setAttribute('width','248');node.setAttribute('height','279');node.setAttribute('display','none');node.setAttribute('pointer-events','none');node.dataset.renderer='p01-idle';const img=document.createElementNS('http://www.w3.org/1999/xhtml','img');img.style.cssText='width:100%;height:100%;object-fit:contain;display:block';node.append(img);layer.append(node);let enabled=false,ready=false,serial=0;
  function restore(){node.setAttribute('display','none');for(const e of original)e.removeAttribute('display');}
  function equip(skin,sex='male',weapon='basic',extras=false){const id=++serial;enabled=skin==='b19_p01_full'&&weapon==='p01_laser';ready=false;restore();legacy.equip(skin==='b19_p01_full'?(sex==='female'?'aegis':'b19_conquest'):skin,sex,weapon,extras);if(!enabled){img.removeAttribute('src');return;}img.onload=()=>{if(serial===id)ready=true;};img.onerror=()=>{if(serial===id){ready=false;restore();}};img.src=assets.right_profile[reduced()?'still':'idle'];}
  function pose(p,ground){if(!enabled||!ready){return legacy.pose(p,ground);}const v=p.visual||{},fall=v.fall||0;const tilt=fall?-76*fall:Math.max(-12,Math.min(12,(v.lean??p.lean??0)*.35));const x=p.x,y=ground-(v.lift||0)-10*fall;for(const e of original)e.setAttribute('display','none');node.removeAttribute('display');node.setAttribute('transform',`translate(${x} ${y}) rotate(${tilt}) scale(${1-.12*fall})`);layer.dataset.actorEngine='p01-r3-idle';layer.dataset.gripEngine='baked-original-grip';layer.dataset.spriteReady='ready';return {x,y:ground,scale:1,shadow:1};}
  return {equip,pose};
 }
 return Object.freeze({assets,views,names,actor,reduced});
})();
modules.b21=(()=>{
 // B21.1: experimental visual layer only, outside the inventory and combat resolver.
 const A={"body":"assets/legacy/c7a9921674ae5192fdad.png","upper":"assets/legacy/cdc745787befaac0403e.png","lower":"assets/legacy/b7c0ef3859bf96547e04.png","hand":"assets/legacy/026ee12abfb3edb00fad.png","rifle":"assets/legacy/75c67d288711973a9e88.png","katana":"assets/legacy/9f630887a29ae55fc49b.png","saw":"assets/legacy/08a492c57ae7193452c1.png"};
 const RIGS={"male_unarmored":{"body":"assets/legacy/35342fc08391038b55e6.png","twoBody":"assets/legacy/cfd226d1d65a3b917e92.png","upper":"assets/legacy/65545ddcb7045044adc5.png","lower":"assets/legacy/d0a6956fdb98455ce9a7.png","hand":"assets/legacy/b67220e071e9b4410822.png","P":[139,109],"E":[148,144],"H":[177,164],"far":[196,106],"width":382,"height":340,"center":186.5,"ground":333,"visible":330},"male_outlaw":{"body":"assets/legacy/ba112364db2fbdee9051.png","twoBody":"assets/legacy/e16a818c19f02795e1aa.png","upper":"assets/legacy/62652dd88c9228e0cda4.png","lower":"assets/legacy/848c9a665d6625e339e3.png","hand":"assets/legacy/58c4aa84f8012303866b.png","P":[153,115],"E":[161,146],"H":[190,164],"far":[210,112],"width":380,"height":340,"center":187,"ground":333,"visible":330},"male_heavy":{"body":"assets/legacy/ea1bb200934ae66b3fd0.png","twoBody":"assets/legacy/e756b28e53155918c641.png","upper":"assets/legacy/5c77fb61f54b960f38da.png","lower":"assets/legacy/5b49e99e04875464b874.png","hand":"assets/legacy/73bfd4ac4244c538bac8.png","P":[155,123],"E":[165,150],"H":[197,165],"far":[212,120],"width":380,"height":340,"center":189,"ground":333,"visible":330},"male_aegis":{"body":"assets/legacy/1e78f083ab180a856df4.png","twoBody":"assets/legacy/f419dfbbb4b00f0290ce.png","upper":"assets/legacy/c186956fff2157fe98c1.png","lower":"assets/legacy/21d1fb499c6e7d8cb4e4.png","hand":"assets/legacy/20f2bd1247ab61b26b26.png","P":[145,115],"E":[153,147],"H":[181,165],"far":[202,112],"width":382,"height":340,"center":190,"ground":333,"visible":330},"male_b214_hunter_0":{"body":"assets/legacy/e0dee741f47311f0dbe5.png","twoBody":"assets/legacy/b906573fe13910a21a25.png","upper":"assets/legacy/62652dd88c9228e0cda4.png","lower":"assets/legacy/848c9a665d6625e339e3.png","hand":"assets/legacy/58c4aa84f8012303866b.png","P":[153,115],"E":[161,146],"H":[190,164],"far":[210,112],"width":380,"height":340,"center":187,"ground":333,"visible":330},"male_b214_hunter_1":{"body":"assets/legacy/288a6e0a2169e7c4fa81.png","twoBody":"assets/legacy/2ab9c1e3f477497b7ba3.png","upper":"assets/legacy/62652dd88c9228e0cda4.png","lower":"assets/legacy/848c9a665d6625e339e3.png","hand":"assets/legacy/58c4aa84f8012303866b.png","P":[153,115],"E":[161,146],"H":[190,164],"far":[210,112],"width":380,"height":340,"center":187,"ground":333,"visible":330},"male_b214_hunter_2":{"body":"assets/legacy/a78ac71984e545b6752b.png","twoBody":"assets/legacy/9ab44c753520cb1c8ea5.png","upper":"assets/legacy/62652dd88c9228e0cda4.png","lower":"assets/legacy/848c9a665d6625e339e3.png","hand":"assets/legacy/58c4aa84f8012303866b.png","P":[153,115],"E":[161,146],"H":[190,164],"far":[210,112],"width":380,"height":340,"center":187,"ground":333,"visible":330},"male_b214_hunter_3":{"body":"assets/legacy/06583bc6c694fb0f6335.png","twoBody":"assets/legacy/5e01e5628839e6bbddb9.png","upper":"assets/legacy/62652dd88c9228e0cda4.png","lower":"assets/legacy/848c9a665d6625e339e3.png","hand":"assets/legacy/58c4aa84f8012303866b.png","P":[153,115],"E":[161,146],"H":[190,164],"far":[210,112],"width":380,"height":340,"center":187,"ground":333,"visible":330},"female_unarmored":{"body":"assets/legacy/e99ed7e8883d1cc0cc93.png","twoBody":"assets/legacy/75573956388a86b089a9.png","upper":"assets/legacy/b59738a82912a0a0c8b3.png","lower":"assets/legacy/aba49714a8d0fb2a85b4.png","hand":"assets/legacy/17323596835b4aa9d9a8.png","P":[138,116],"E":[146,147],"H":[175,165],"far":[195,113],"width":382,"height":337,"center":185,"ground":330,"visible":322},"female_outlaw":{"body":"assets/legacy/e1c48e9092d1d1e202c8.png","twoBody":"assets/legacy/9b0cb77f3e450cc33533.png","upper":"assets/legacy/df78f68ccec1e30a1d42.png","lower":"assets/legacy/992f4818fb192525287b.png","hand":"assets/legacy/7ba85ffe34db2cf58f08.png","P":[153,123],"E":[160,152],"H":[186,168],"far":[210,120],"width":380,"height":337,"center":188.5,"ground":328,"visible":320},"female_heavy":{"body":"assets/legacy/30da2991caaa87c42450.png","twoBody":"assets/legacy/6f8661105cf086880e39.png","upper":"assets/legacy/7aa68a2c25cd55ea8b8e.png","lower":"assets/legacy/7c6d1478562c8b6abf59.png","hand":"assets/legacy/970ce78f8189f9341c9c.png","P":[151,125],"E":[159,152],"H":[185,167],"far":[208,122],"width":380,"height":337,"center":189.5,"ground":330,"visible":322},"female_aegis":{"body":"assets/legacy/ca34f7d25b38a549e65b.png","twoBody":"assets/legacy/1db862cf0097fd2c28eb.png","upper":"assets/legacy/5467cde5bf130de799bc.png","lower":"assets/legacy/bbe938aaa531fb1626d1.png","hand":"assets/legacy/e35d433f7e97da498370.png","P":[145,118],"E":[154,149],"H":[184,167],"far":[202,115],"width":382,"height":337,"center":191.5,"ground":330,"visible":322},"female_b214_hunter_0":{"body":"assets/legacy/67df56c009604c753618.png","twoBody":"assets/legacy/8f0822d2ae0557b7f12a.png","upper":"assets/legacy/df78f68ccec1e30a1d42.png","lower":"assets/legacy/992f4818fb192525287b.png","hand":"assets/legacy/7ba85ffe34db2cf58f08.png","P":[153,123],"E":[160,152],"H":[186,168],"far":[210,120],"width":380,"height":337,"center":188.5,"ground":328,"visible":320},"female_b214_hunter_1":{"body":"assets/legacy/38289cec065b06812c18.png","twoBody":"assets/legacy/7b21701379ab51da78d7.png","upper":"assets/legacy/df78f68ccec1e30a1d42.png","lower":"assets/legacy/992f4818fb192525287b.png","hand":"assets/legacy/7ba85ffe34db2cf58f08.png","P":[153,123],"E":[160,152],"H":[186,168],"far":[210,120],"width":380,"height":337,"center":188.5,"ground":328,"visible":320},"female_b214_hunter_2":{"body":"assets/legacy/a34f4ccefcd9862b9b33.png","twoBody":"assets/legacy/bf8016bd3fa4bac35cb3.png","upper":"assets/legacy/df78f68ccec1e30a1d42.png","lower":"assets/legacy/992f4818fb192525287b.png","hand":"assets/legacy/7ba85ffe34db2cf58f08.png","P":[153,123],"E":[160,152],"H":[186,168],"far":[210,120],"width":380,"height":337,"center":188.5,"ground":328,"visible":320},"female_b214_hunter_3":{"body":"assets/legacy/9d234145cd5942aeeb5d.png","twoBody":"assets/legacy/54ae029447eb7138d438.png","upper":"assets/legacy/df78f68ccec1e30a1d42.png","lower":"assets/legacy/992f4818fb192525287b.png","hand":"assets/legacy/7ba85ffe34db2cf58f08.png","P":[153,123],"E":[160,152],"H":[186,168],"far":[210,120],"width":380,"height":337,"center":188.5,"ground":328,"visible":320}};
 const specs=Object.freeze({
  b21_rifle:Object.freeze({label:'B21 · Автомат «Разлом» (двуручный)',grip:'two',effect:'burst',width:681,height:345,anchor:[157,210],support:[400,180],tip:[674,110],scale:.20,asset:'rifle',profile:'firearm'}),
  b21_katana:Object.freeze({label:'B21 · Энергокатана (одноручная)',grip:'one',effect:'cut',width:191,height:54,anchor:[35,34],tip:[184,10],scale:.66,asset:'katana',profile:'light'}),
  b21_saw:Object.freeze({label:'B21 · Циркулярная пила (одноручная)',grip:'one',effect:'impact',width:134,height:106,anchor:[87,26],tip:[21,66],scale:.72,asset:'saw',profile:'heavy'})
 });
 const isTest=id=>Object.hasOwn(specs,id),R=Math.PI/180;
 const {keys}=modules.art;
 const mix=(a,b,t)=>a+(b-a)*t;
 const rot=([x,y],a)=>[x*Math.cos(a*R)-y*Math.sin(a*R),x*Math.sin(a*R)+y*Math.cos(a*R)];
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b)=>[a[0]+b[0],a[1]+b[1]],len=a=>Math.hypot(...a);
 const angle=a=>Math.atan2(a[1],a[0])/R;
 // Analytic two-bone solution. The elbow always stays on the lower side of the segment.
 function solve(s,w,l1=32,l2=35){const v=sub(w,s),raw=len(v),d=Math.max(.01,Math.min(l1+l2-.001,Math.max(Math.abs(l1-l2)+.001,raw))),u=raw>0?[v[0]/raw,v[1]/raw]:[1,0];const a=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-a*a));const n=[-u[1],u[0]],e=add(s,[u[0]*a+n[0]*h,u[1]*a+n[1]*h]);const e2=add(s,[u[0]*a-n[0]*h,u[1]*a-n[1]*h]);return {elbow:e[1]>e2[1]?e:e2,wrist:add(s,[u[0]*d,u[1]*d]),reachable:Math.abs(raw-d)<.01};}
 function motion(id,dir,t,c,reduced=false){const rifle=id==='b21_rifle',d=dir==='up'?-1:dir==='down'?1:0;
  if(rifle){const rest=28,aim=13+d*15,hold=c+(1-c)*.55,blend=keys(t,[[0,0],[c*.62,1],[hold,1],[1,0]]);let flash=0;
   // Three visual flashes, one existing gameplay attack. No extra damage or turn events.
   const start=c,span=(1-c)*.50;for(let i=0;i<3;i++){const f=(t-(start+i*span/3))/(span/6);if(f>=0&&f<1)flash=Math.max(flash,1-f);}
   return {angle:mix(rest,aim,blend),x:190-(reduced?0:flash*3),y:138+d*8*blend,flash:reduced?0:flash,dir,t};}
  const saw=id==='b21_saw',aim=saw?180+d*34:d*45,rest=saw?100:75;
  const a=keys(t,[[0,rest],[c*.45,saw?112: -95],[c,aim],[c+(1-c)*.23,aim+20],[1,rest]]),power=keys(t,[[0,0],[c*.45,0],[c,1],[c+(1-c)*.2,.7],[1,0]]);
  return {angle:reduced?mix(rest,a,.6):a,x:190+power*5,y:150+d*power*14,flash:0,dir,t};
 }
 function actor(layer,fallback,side,training){
  const N='http://www.w3.org/2000/svg';const make=(parent,tag,atts={})=>{const el=document.createElementNS(N,tag);for(const [k,v] of Object.entries(atts))el.setAttribute(k,String(v));parent.append(el);return el;};
  const old=make(layer,'g');for(const e of [...layer.childNodes])if(e!==old)old.append(e);
  const legacy=modules.paladin.actor(old,fallback,side,training);
  const rig=make(layer,'g',{'data-renderer':'b215-anatomy-lab','display':'none','pointer-events':'none'}),model=make(rig,'g');
  const image=(parent,key,w=380,h=340)=>make(parent,'image',{href:A[key],width:w,height:h,preserveAspectRatio:'none'});
  function arm(parent,dark){const group=make(parent,'g');if(dark)group.style.filter='brightness(.74)';return {upper:image(group,'upper'),lower:image(group,'lower')};}
  const far=arm(model,true),torso=image(model,'body'),near=arm(model,false),gun=make(model,'g'),weapon=image(gun,'rifle',681,345),farHand=image(model,'hand'),nearHand=image(model,'hand');farHand.style.filter='brightness(.78)';
  const shot=make(gun,'g',{'opacity':0}),burst=make(shot,'path',{d:'M0 0 L18 -8 12 -3 32 0 12 4 18 9Z',fill:'#ffc36c',stroke:'#fff3c9','stroke-width':.8});
  const trail=make(shot,'path',{d:'M35 0 H86',stroke:'#ffd59b','stroke-width':1.4,'stroke-linecap':'round',opacity:.8});
  let id='',spec=null,profile=RIGS.male_outlaw;
  let P=profile.P,E=profile.E,H=profile.H;
  function selectProfile(skin,sex){const key=sex+'_'+skin;return RIGS[key]||RIGS[sex+'_outlaw']||RIGS.male_outlaw;}
  function setPart(el,part){el.setAttribute('href',profile[part]);el.setAttribute('width',profile.width);el.setAttribute('height',profile.height);}
  function applyProfile(skin,sex){profile=selectProfile(skin,sex);P=profile.P;E=profile.E;H=profile.H;setPart(torso,spec.grip==='two'?'twoBody':'body');for(const arm of [near,far]){setPart(arm.upper,'upper');setPart(arm.lower,'lower');}setPart(nearHand,'hand');setPart(farHand,'hand');far.upper.parentNode.setAttribute('display',spec.grip==='two'?'inline':'none');farHand.setAttribute('display',spec.grip==='two'?'inline':'none');layer.dataset.anatomyProfile=RIGS[sex+'_'+skin]?sex+'_'+skin:sex+'_outlaw';layer.dataset.sourceResolution=profile.width+'x'+profile.height;}
  function segment(el,s,e,from,to){const a=angle(sub(e,s))-angle(sub(to,from)),k=len(sub(e,s))/len(sub(to,from));el.setAttribute('transform',`translate(${s[0]} ${s[1]}) rotate(${a}) scale(${k}) translate(${-from[0]} ${-from[1]})`);}
  function armPose(arm,s,w){const p=solve(s,w,len(sub(E,P)),len(sub(H,E)));segment(arm.upper,s,p.elbow,P,E);segment(arm.lower,p.elbow,p.wrist,E,H);return p;}
  function handPose(el,p,a){el.setAttribute('transform',`translate(${p[0]} ${p[1]}) rotate(${a}) translate(${-H[0]} ${-H[1]})`);}
  function equip(skin,sex='male',w='basic',extras={}){id=w;spec=specs[w]||null;if(!spec){rig.setAttribute('display','none');old.removeAttribute('display');legacy.equip(skin,sex,w,extras);return;}old.setAttribute('display','none');rig.removeAttribute('display');applyProfile(skin,sex);weapon.setAttribute('href',A[spec.asset]);weapon.setAttribute('width',spec.width);weapon.setAttribute('height',spec.height);layer.dataset.actorEngine='b215-anatomy-lab';layer.dataset.gripEngine=spec.grip;layer.dataset.gripProfile=spec.profile;}
  function pose(p,ground){if(!spec){const v=legacy.pose(p,ground);layer.dataset.actorEngine=old.dataset.actorEngine||'legacy';return v;}
   const q=p.visual?.b21||{angle:spec.grip==='two'?28:id==='b21_saw'?100:75,x:190,y:spec.grip==='two'?138:150,flash:0,dir:'idle'};
   const two=spec.grip==='two',nearAnchor=[q.x+H[0]-190,q.y+H[1]-164],farSocket=two?add(nearAnchor,rot(sub(spec.support,spec.anchor).map(v=>v*spec.scale),q.angle)):profile.far;
   const a=armPose(near,P,nearAnchor),b=armPose(far,profile.far,farSocket);
   // The weapon is attached to the solved hand, with both hands solved against its sockets.
   const corrected=two?add(a.wrist,rot(sub(spec.support,spec.anchor).map(v=>v*spec.scale),q.angle)):farSocket;
   const back=two?armPose(far,profile.far,corrected):b;
   gun.setAttribute('transform',`translate(${a.wrist[0]} ${a.wrist[1]}) rotate(${q.angle}) scale(${spec.scale}) translate(${-spec.anchor[0]} ${-spec.anchor[1]})`);
   handPose(nearHand,a.wrist,angle(sub(a.wrist,a.elbow))-angle(sub(H,E)));handPose(farHand,back.wrist,angle(sub(back.wrist,back.elbow))-angle(sub(H,E)));
   shot.setAttribute('opacity',two?String(q.flash):'0');shot.setAttribute('transform',`translate(${spec.tip[0]} ${spec.tip[1]}) scale(2.4)`);
   const factor=(profile.height===337?207:217)/profile.visible,fall=p.visual?.fall||0;model.setAttribute('transform',`scale(${factor}) translate(${-profile.center} ${-profile.ground})`);const lean=fall?0:Math.min(3,Math.max(-3,(q.dir==='idle'?Math.sin(performance.now()/700)*.45:(q.flash||0)*-2.4)));rig.setAttribute('transform',`translate(${p.x} ${ground-(p.visual?.lift||0)}) rotate(${-76*fall+lean})`);
   layer.dataset.b21Direction=q.dir;layer.dataset.b21Angle=q.angle.toFixed(2);layer.dataset.b21NearError=len(sub(a.wrist,nearAnchor)).toFixed(3);layer.dataset.b21FarError=two?len(sub(back.wrist,corrected)).toFixed(3):'0';layer.dataset.b21Flash=String(q.flash);
   return {x:p.x,y:ground,scale:1,shadow:1};
  }
  return {equip,pose};
 }
 return Object.freeze({specs,isTest,motion,solve,actor});
})();

modules.r12side=(()=>{
 const overlays=Object.freeze({"male":{"1":"assets/legacy/c8a564ffcf26d6709ca1.png","2":"assets/legacy/a2691a1932099b93b01a.png","4":"assets/legacy/bcad86e0dd3b6beb2ab3.png","8":"assets/legacy/e535828207227c0c4c1f.png","gloveBody":"assets/legacy/a214fc60573cd1bcdfca.png","gloveLimb":"assets/legacy/6250a2e12b61f4c9de73.png","gloveFingers":"assets/legacy/df2fcd969126a9840315.png","32":"assets/legacy/defd69cdfa61fa13cc8d.png","64":"assets/legacy/c38ee8284338b35c536c.png","128":"assets/legacy/1424816aefb341530941.png","256":"assets/legacy/c248c73321f81aae9c57.png"},"female":{"1":"assets/legacy/ccc57ff9da4b1bab7eab.png","2":"assets/legacy/0c6c03835a9c9a50c4b1.png","4":"assets/legacy/4f35972851b7aab8ee33.png","8":"assets/legacy/07db8975c3c51208f290.png","gloveBody":"assets/legacy/f1cb38d79fc49adc42d7.png","gloveLimb":"assets/legacy/6ade024eb01f312f0f4b.png","gloveFingers":"assets/legacy/ce3d1c94d09f75a51403.png","32":"assets/legacy/4a6268504efb3882ba4a.png","64":"assets/legacy/c7b9a55afd1cd6ef7f29.png","128":"assets/legacy/810122971f7f78d4c8b8.png","256":"assets/legacy/68a35bc38c10573ba08b.png"}}),cache=new Map(),{artImage}=modules.graphic;
 const load=url=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('R12 side texture decode'));i.src=url;});
 async function images(sex,e={}){const bits=globalThis.ISKAZHENIE_R10_GRAPHICS.bits(e),tag=sex+'/'+bits;if(!cache.has(tag))cache.set(tag,(async()=>{
 const a=overlays[sex],k='profile_'+sex+'_unarmored_',parts=await Promise.all([load(bits&16?a.gloveBody:artImage(k+'body')),load(bits&16?a.gloveLimb:artImage(k+'limb')),load(bits&16?a.gloveFingers:artImage(k+'fingers'))]);
 if(bits&495){const c=document.createElement('canvas');c.width=parts[0].width;c.height=parts[0].height;const g=c.getContext('2d');g.drawImage(parts[0],0,0);for(const n of [1,2,4,8,32,64,128,256])if(bits&n)g.drawImage(await load(a[n]),0,0);parts[0]=await load(c.toDataURL());}return parts;
 })().catch(err=>{cache.delete(tag);throw err;}));return cache.get(tag);}
 return {images};
})();

modules.visualports=(()=>{
// G7.1: stable visual ports, independent of gameplay and save format.
// A provider is selected once, when the application is built. No network imports.
// The battle scene still owns timing, impact callbacks and choreography.
const { createHeroArt } = modules.graphic;
const { createProfileVisual } = modules.profileart;
const { createTrainingVisual } = modules.trainingvisual;
const { createKontraActor } = modules.kontraactor;
const roles=Object.freeze(['profile','hero','enemy','trainingHero','trainingEnemy']);
const contracts=Object.freeze({profile:Object.freeze(['update']),actor:Object.freeze(['equip','pose'])});
function createVisualPorts(defaults,overrides={}){
 for(const role of Object.keys(overrides))if(!roles.includes(role))throw new Error('Unknown visual role: '+role);
 const providers=Object.create(null);
 for(const role of roles){
  const provider=Object.hasOwn(overrides,role)?overrides[role]:defaults[role];
  if(typeof provider!=='function')throw new TypeError('Invalid visual provider: '+role);
  providers[role]=provider;
 }
 Object.freeze(providers);
 function mount(role,args,contract){
  const valid=instance=>instance&&contract.every(method=>typeof instance[method]==='function');
  // A provider may append DOM nodes before it fails. Restore the original layer before falling back.
  const host=args[0],children=host?Array.from(host.childNodes):[];
  try{const instance=providers[role](...args);if(valid(instance))return instance;throw new TypeError('Invalid visual contract: '+role);}
  catch(err){if(providers[role]===defaults[role])throw err;if(host)host.replaceChildren(...children);const instance=defaults[role](...args);if(!valid(instance))throw new TypeError('Invalid fallback contract: '+role);return instance;}
 }
 return Object.freeze({
  mountProfile(host){return mount('profile',[host],contracts.profile);},
  mountActor(layer,fallback,side,training=false){
   if(side!=='hero'&&side!=='enemy')throw new TypeError('Unknown actor side: '+side);
   const role=training?(side==='hero'?'trainingHero':'trainingEnemy'):side;
   return mount(role,[layer,fallback,side,training],contracts.actor);
  }
 });
}
const R10=globalThis.ISKAZHENIE_R10_GRAPHICS;
function r10Actor(layer,fallback,side,training){
 const ns='http://www.w3.org/2000/svg',make=(parent,tag,attrs={})=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));parent.append(n);return n;},set=(n,o)=>{for(const [k,v] of Object.entries(o))n.setAttribute(k,String(v));};
 const old=make(layer,'g');for(const n of [...layer.childNodes])if(n!==old)old.append(n);const legacy=training?modules.b21.actor(old,fallback,side,training):modules.paladin.actor(old,fallback,side,training);
 const root=make(layer,'g',{'data-renderer':'r10-texture-combat','display':'none'}), model=make(root,'g');
 const img=(parent)=>make(parent,'image',{preserveAspectRatio:'none'});
 function arm(parent){const shoulder=make(parent,'g'),upper=img(shoulder),elbow=make(shoulder,'g'),lower=img(elbow),wrist=make(elbow,'g'),weapon=img(wrist),hand=img(wrist);return {shoulder,upper,elbow,lower,wrist,weapon,hand};}
 function leg(parent){const hip=make(parent,'g'),thigh=img(hip),knee=make(hip,'g'),shin=img(knee),ankle=make(knee,'g'),foot=img(ankle);return {hip,thigh,knee,shin,ankle,foot};}
 const farLeg=leg(model),nearLeg=leg(model),far=arm(model),body=img(model),near=arm(model),top=img(model);let serial=0,ready=false,active=false,parts=null,desc=null,weaponId='none',gender='male';
 function legacyMode(){root.setAttribute('display','none');old.removeAttribute('display');ready=false;layer.dataset.actorEngine='legacy-fallback';}
 function put(n,d){set(n,{href:d.url,x:d.x,y:d.y,width:d.w,height:d.h});}
 function equip(skin,sex='male',w='none',extras={}){const t=++serial,e=extras&&typeof extras==='object'?extras:{};gender=sex;weaponId=w;desc=modules.weaponcatalog.resolve(w);active=true;ready=false;parts=null;root.setAttribute('display','none');old.setAttribute('display','none');layer.dataset.actorEngine='r10-loading';layer.dataset.spriteReady='false';
 Promise.all([R10.prepare(sex),desc?new Promise(ok=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>ok(null);im.src=desc.url;}):null]).then(([q,wi])=>{if(t!==serial)return;parts=R10.spriteParts(q,R10.bits(e));set(body,{href:parts.body,x:0,y:0,width:1020,height:1620});set(top,{href:parts.top,x:0,y:0,width:1020,height:1620});for(const [i,l] of [[0,farLeg],[1,nearLeg]]){const z=parts.legs[i];put(l.thigh,z.thigh);put(l.shin,z.shin);put(l.foot,z.foot);}for(const [i,a] of [[0,far],[1,near]]){const p=parts.arms[i];put(a.upper,p.upper);put(a.lower,p.lower);put(a.hand,p.palm);a.weapon.setAttribute('display','none');}if(wi){const d=desc,g=d.grip,c=document.createElement('canvas');c.width=wi.width;c.height=wi.height;const k=c.getContext('2d');k.drawImage(wi,0,0);const a=k.getImageData(0,0,c.width,c.height).data;let max=1,axis=0;for(let y=0;y<c.height;y+=2)for(let x=0;x<c.width;x+=2)if(a[(y*c.width+x)*4+3]>100){const n=(x-g[0])**2+(y-g[1])**2;if(n>max){max=n;axis=Math.atan2(y-g[1],x-g[0])*180/Math.PI;}}const scale=d.length*2.7/Math.sqrt(max),[hx,hy]=parts.arms[1].hand;set(near.weapon,{href:d.url,x:-g[0],y:-g[1],width:wi.width,height:wi.height,transform:`translate(${hx} ${hy}) rotate(${(d.restAngle||77)-axis}) scale(${scale})`,display:'inline'});}ready=true;old.setAttribute('display','none');root.removeAttribute('display');Object.assign(layer.dataset,{actorEngine:'r10-texture-combat',sex,weapon:w,skin,spriteReady:'true'});}).catch(err=>{if(t===serial){layer.dataset.actorEngine='r10-error';layer.dataset.spriteReady='false';console.error('R10 texture preparation failed',err);}});
 }
 const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
 function pose(p,ground){if(!ready)return {x:p.x,y:ground,scale:1,shadow:1};const v=p.visual||{},fall=v.fall||0,lift=v.lift||0,lean=fall?-78*fall:clamp(7+(v.lean??p.lean??0)*.46,-18,24),f=gender==='female'?.143:.149;
 // Two-bone leg IK: both soles share the same floor. Leg angles derive from actual R10 anchors.
 const rad=Math.PI/180,deg=180/Math.PI,rot=(node,angle,pivot)=>set(node,{transform:`rotate(${angle} ${pivot[0]} ${pivot[1]})`});
 const crouch=fall?0:60+Math.max(0,(v.squash||0)*115);const floor=1510-crouch;
 set(root,{transform:`translate(${p.x} ${ground-lift-12*fall}) rotate(${fall?lean:0}) scale(${p.facing===-1?-1:1} 1)`});set(model,{transform:`scale(${f*.74} ${f}) translate(-510 ${-floor})`});
 for(const [i,l] of [[0,farLeg],[1,nearLeg]]){const z=parts.legs[i],h=z.hip,k=z.knee,n=z.ankle;
 const A=Math.hypot(k[0]-h[0],k[1]-h[1]),B=Math.hypot(n[0]-k[0],n[1]-k[1]);
 const stride=fall?0:(i===0? -42:56)+clamp((i===0?(p.backLeg??12):(p.frontLeg??-13))*-2,-65,65);
 const tx=n[0]+stride-h[0],ty=n[1]-crouch-h[1],d=clamp(Math.hypot(tx,ty),Math.abs(A-B)+1,A+B-1);
 const alpha=Math.atan2(ty,tx)-Math.acos(clamp((A*A+d*d-B*B)/(2*A*d),-1,1));
 const beta=Math.atan2(ty-A*Math.sin(alpha),tx-A*Math.cos(alpha));
 const a1=(alpha-Math.atan2(k[1]-h[1],k[0]-h[0]))*deg,a2=(beta-Math.atan2(n[1]-k[1],n[0]-k[0]))*deg;
 rot(l.hip,a1,h);rot(l.knee,a2-a1,k);rot(l.ankle,-a2,n);}
 // Upper body turns toward the opponent; arms stay attached to anatomical sockets.
 const twist=fall?0:lean*.45;rot(body,twist,[510,760]);rot(top,twist,[510,760]);
 for(const [i,a] of [[0,far],[1,near]]){const z=parts.arms[i],ang=fall?0:i===1?clamp((p.frontArm??-35)*.72-13,-145,24):clamp((p.backArm??24)*.22-34,-95,30),bend=fall?0:i===1?clamp((p.frontFore??-65)*.55,-76,30):clamp((p.backFore??-32)*.65-24,-85,24);set(a.shoulder,{transform:`rotate(${twist} 510 760) rotate(${ang} ${z.s[0]} ${z.s[1]})`});rot(a.elbow,bend,z.e);}

 Object.assign(layer.dataset,{motion:v.id||'idle',ground:String(ground),fall:String(fall),actorEngine:'r10-texture-combat'});return {x:p.x,y:ground,scale:1+fall*.3,shadow:1};}
 return {equip,pose};
}

function arsenalProfile(host){
 // B20.3.2: fitting is a separate frontal renderer. It never uses the combat pose or its eligibility gate.
 const old=host.querySelector('svg');old.style.display='none';
 const canvas=document.createElement('canvas');canvas.className='front-fitting';canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Персонаж спереди в текущей экипировке');host.append(canvas);
 const pause=document.createElement('button');pause.className='ge-motion';pause.type='button';host.append(pause);
 const pal=modules.paladin, {artImage}=modules.graphic;
 const image=document.createElement('img');image.className='p01-profile-image';image.alt='Небесный паладин';image.hidden=true;host.append(image);
 const nav=document.createElement('div');nav.className='p01-view-nav';nav.hidden=true;host.append(nav);
 let look=null,active=false,full=false,paused=false,raf=0,serial=0,key='',parts=null,index=0,lastSrc='',lastChapter=0;
 const ctx=canvas.getContext('2d'),body=document.createElement('canvas');body.width=1020;body.height=1620;const b=body.getContext('2d');
 const outfit=document.createElement('canvas');outfit.width=1380;outfit.height=1710;const g=outfit.getContext('2d');b.scale(3,3);g.scale(3,3);b.imageSmoothingQuality=g.imageSmoothingQuality="high";
 const cache=new Map();const load=url=>{if(!url)return Promise.resolve(null);if(!cache.has(url))cache.set(url,new Promise(ok=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>ok(null);im.src=url;}));return cache.get(url);};const f=k=>load(artImage(k));
 const template=Object.freeze({"schema":"fitting-standard-5","canvas":[340,540],"headCenter":[170,53],"neck":[170,93],"shoulders":[[109,108],[231,108]],"belt":[170,226],"wrists":[[86,250],[254,250]],"grip":[88,269],"knees":[[121,350],[219,350]],"feet":[[99,496],[241,496]],"ground":501,"cape":[170,89],"weaponAngle":77,"helmetBox":[125,0,90,104]});
 host.dataset.fittingTemplate=template.schema;
 const theme=id=>id?.startsWith('p01_')?'conquest':(/^(survivor|hunger|death|war|conquest)_/.exec(id||'')?.[1]||'survivor');
 const armorTheme=id=>({vaultArmor:'hunger',reaperArmor:'hunger',mistArmor:'death',deathArmor:'death',warArmor:'war',marshalArmor:'war',crownArmor:'conquest',sovereignArmor:'conquest',p01_armor:'conquest'})[id];
 const baseKey=l=>l.sex+'_legacy0';
 const torsoKey=l=>{const id=l.equipment?.armor;return armorTheme(id)||l.sex+'_legacy'+({lightArmor:1,tacticalArmor:2,aegisArmor:3}[id]||0);};
 const slotKey=(l,slot)=>{const id=l.equipment?.[slot];return id?theme(id):baseKey(l);};
 function fit(c,im,x,y,w,h){if(!im)return;const r=Math.min(w/im.width,h/im.height);c.drawImage(im,x+(w-im.width*r)/2,y+(h-im.height*r)/2,im.width*r,im.height*r);}
 function info(im,d){if(!im||!d)return null;const tmp=document.createElement('canvas');tmp.width=im.width;tmp.height=im.height;const c=tmp.getContext('2d');c.drawImage(im,0,0);const a=c.getImageData(0,0,tmp.width,tmp.height).data;let far=0,fx=d.grip[0],fy=d.grip[1];for(let y=0;y<tmp.height;y+=2)for(let x=0;x<tmp.width;x+=2)if(a[(y*im.width+x)*4+3]>100){const ds=(x-d.grip[0])**2+(y-d.grip[1])**2;if(ds>far){far=ds;fx=x;fy=y;}}return {angle:Math.atan2(fy-d.grip[1],fx-d.grip[0]),distance:Math.sqrt(far)||1};}
 const refined=(id,slot)=>{if(!id||id.startsWith('p01_'))return null;const k=slot==='torso'?armorTheme(id):theme(id);return ['war','conquest'].includes(k)?'r5_'+k+'_'+slot:null;};
 const r7Geometry=Object.freeze({"male":{"w":975,"h":2298,"x":65.49597,"y":16.09274,"scale":0.21370968,"grip":[87.29,281.09]},"female":{"w":813,"h":2223,"x":76.94844,"y":15.58105,"scale":0.22155132,"grip":[99.55,279.23]}});
 function compose(q){const e=look.equipment||{};b.clearRect(0,0,340,540);if(q.r10){b.save();b.scale(1/3,1/3);R10.draw(b,q.r10,R10.bits(e));b.restore();}else{const a=q.anatomy,reg=r7Geometry[look.sex];for(const name of ['head','neck','torso','upper_arms','forearms','hands','legs','feet'])if(a[name])b.drawImage(a[name],reg.x,reg.y,reg.w*reg.scale,reg.h*reg.scale);}const draw=im=>{if(im)b.drawImage(im,0,0,340,540);};
 if(e.legs&&(!q.r10||!R10.mapped(e.legs)))draw(q.legs);if(e.feet&&(!q.r10||!R10.mapped(e.feet)))draw(q.feet);if(e.armor&&(!q.r10||!R10.mapped(e.armor)))draw(q.torso);if(e.hands&&(!q.r10||!R10.mapped(e.hands)))draw(q.hands);if(e.head&&(!q.r10||!R10.mapped(e.head)))draw(q.head);if(e.accessory==='b214_optic'&&!q.head&&!R10.mapped(e.head))draw(q.optic);}
 // The garment has a stationary shoulder yoke, a rear panel, and front shoulder folds.
 const capeSpecs=Object.freeze({war_backpack:{w:222,h:365,y:88,front:65},death_backpack:{w:244,h:366,y:86,front:64},conquest_backpack:{w:244,h:374,y:85,front:63},p01_cape:{w:246,h:386,y:83,front:65}});
 function drape(im,x,y,w,h,t,mirror=false){if(!im)return;g.save();if(mirror){g.translate(x+w,0);g.scale(-1,1);x=0;}const n=24;for(let i=0;i<n;i++){const sy=i*im.height/n,sh=im.height/n,dy=i*h/n;const f=i/(n-1);const shift=paused?0:Math.sin(t/1450+f*1.1)*3*f*f;g.drawImage(im,0,sy,im.width,Math.min(sh+0.6,im.height-sy),x+shift,y+dy,w,Math.min(h/n+0.65,h-dy));}g.restore();}
 function rearCape(q,e,t){const p=capeSpecs[e.backpack];if(!p||!q.back)return false;const cx=template.neck[0];drape(q.back,cx-p.w/2,p.y,p.w,p.h,t);
 if(e.backpack==='war_backpack'&&q.capeSide){ // anchor the fabric at the actual shoulder sockets, not the neck center
  const left=template.shoulders[0][0],right=template.shoulders[1][0],w=112,h=365;
  drape(q.capeSide,right-32,101,w,h,t);drape(q.capeSide,left-w+32,101,w,h,t,true);
 }return true;}
 function frontCape(q,e){const p=capeSpecs[e.backpack];if(!p||!q.back)return;
  if(e.backpack==='war_backpack'&&q.capeCollar){g.save();g.beginPath();g.rect(71,86,198,66);g.clip();g.drawImage(q.capeCollar,71,81,198,91);g.restore();}
  else{ // expose only the shoulder yoke and outer folds; the chest plate stays visible
   g.save();g.beginPath();g.moveTo(67,83);g.lineTo(273,83);g.lineTo(273,153);g.lineTo(235,143);g.lineTo(208,112);g.lineTo(132,112);g.lineTo(105,143);g.lineTo(67,153);g.closePath();g.clip();g.drawImage(q.back,170-p.w/2,p.y,p.w,p.h);g.restore();}
  // Restore the head and neck in front of the garment, regardless of helmet selection.
  g.save();g.beginPath();g.rect(125,0,90,94);g.clip();g.drawImage(body,0,0,340,540);g.restore();
 }
 let lastOutfitParts=null;function drawOutfit(t){const q=parts,e=look.equipment||{};if(q===lastOutfitParts&&!capeSpecs[e.backpack])return;lastOutfitParts=q;g.clearRect(0,0,460,570);g.save();g.translate(60,0);
 if(e.backpack==='b214_pack'&&q.techPack)g.drawImage(q.techPack,0,0,340,540);else if(q.back&&!rearCape(q,e,t)&&theme(e.backpack)==='survivor')fit(g,q.back,63,82,210,220);
 g.drawImage(body,0,0,340,540);
 frontCape(q,e);
 if(q.weapon&&q.info&&q.desc){const [hx,hy]=r7Geometry[look.sex].grip,grip=q.desc.grip,angle=(q.desc.restAngle??template.weaponAngle)*Math.PI/180,sz=Math.min(176,Math.max(64,q.desc.length))/q.info.distance;const axis=q.info.angle;host.dataset.gripProfile=q.desc.profile;host.dataset.weaponRenderLength=String(q.desc.length);g.save();g.translate(hx,hy);g.rotate(angle-axis);g.scale(sz,sz);g.drawImage(q.weapon,-grip[0],-grip[1]);g.restore();
 // Foreground fingers are taken from the same frontal hand texture, drawn over the handle only.
 // This is a registered 2D composite, not a newly drawn anatomical grip.
 if(q.gripOverlay){g.drawImage(q.gripOverlay,0,0,340,540);}else{g.save();g.beginPath();g.ellipse(hx-1,hy-3,10,13,-.08,0,Math.PI*2);g.clip();g.drawImage(body,0,0,340,540);g.restore();}}
 if(q.back&&e.backpack==='hunger_backpack')fit(g,q.back,218,218,43,53);
 if(q.accessory&&e.accessory!=='b214_optic'){if(['death_accessory','conquest_ring','p01_ring'].includes(e.accessory))fit(g,q.accessory,246,253,18,18);else if(e.accessory==='death_lantern')fit(g,q.accessory,219,251,40,65);else if(e.accessory==='survivor_accessory')fit(g,q.accessory,113,220,43,44);else fit(g,q.accessory,150,106,40,48);}
 g.restore();}
 function paint(t){if(!active||full||!parts)return;const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;const dpr=Math.min(devicePixelRatio||1,3),w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";ctx.clearRect(0,0,w,h);const zoom=host.dataset.camera==='portrait',sc=zoom?Math.min(w/245,h/295):Math.min(w/440,h/600),ox=w/2-230*sc,oy=zoom?4*sc:Math.max(14*sc,(h-540*sc)/2-12*sc);drawOutfit(t);ctx.save();ctx.translate(ox,oy);ctx.scale(sc,sc);/* R7 neutral fitting: no artificial floor shadow. */
 // Soft breathing anchored at the feet; sword and fingers move together, cape has independent sway.
 const breath=paused?0:Math.sin(t*Math.PI/2000)*.005;ctx.translate(230,template.ground);ctx.scale(1+breath*.4,1+breath);ctx.translate(-230,-template.ground);ctx.drawImage(outfit,0,0,460,570);ctx.restore();host.dataset.idleFrame=String(Math.floor(t/83)%48);host.dataset.b214='3x-compositor';host.dataset.texturePipeline=parts.r10?'r10.5.1-shared-textures':'b2155-r7-native-layers';}
 function stop(){if(raf)cancelAnimationFrame(raf);raf=0;}
 function tick(t){raf=0;if(!active||full||paused||document.hidden)return;paint(t);raf=requestAnimationFrame(tick);}function start(){if(active&&!full&&!paused&&!document.hidden&&!raf)raf=requestAnimationFrame(tick);}
 function renderP01(){if(!active||!full)return;const a=pal.assets[pal.views[index]],src=paused?a.still:a.idle;if(lastSrc!==src){lastSrc=src;image.src=src;}image.classList.toggle('zoom',host.dataset.camera==='portrait');[...nav.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)));}
 pal.names.forEach((name,i)=>{const el=document.createElement('button');el.type='button';el.textContent=['Фронт','¾','Профиль','Спина'][i];el.title=name;el.onclick=()=>{index=i;renderP01();};nav.append(el);});
 async function prepare(l,id){const e=l.equipment||{},k=baseKey(l),desc=modules.weaponcatalog.resolve(l.weapon);const hk=slotKey(l,'hands'),rt=refined(e.armor,'torso'),rl=refined(e.legs,'legs'),rf=refined(e.feet,'feet'),rh=refined(e.hands,'hands');
 const names=['head','neck','torso','upper_arms','forearms','hands','legs','feet'];
 const [baseParts,torso,legs,feet,hands,head,back,accessory,weapon,capeSide,capeCollar,gripOverlay,optic,techPack]=await Promise.all([
 Promise.all(names.map(n=>f('r7_'+l.sex+'_'+n))),e.armor==='b214_vest'?f('b214_'+l.sex+'_vest'):e.armor?f(rt||'r4_'+torsoKey(l)+'_torso'):null,e.legs?f(rl||'std_'+slotKey(l,'legs')+'_legs'):null,e.feet?f(rf||'std_'+slotKey(l,'feet')+'_feet'):null,e.hands?f(rh||((['war','hunger','death','conquest'].includes(hk)?'r4_':'std_')+hk+'_hands')):null,e.head?f('r4_head_'+e.head):null,e.backpack?f('wear_'+e.backpack):null,e.accessory?f('wear_'+e.accessory):null,desc?load(desc.url):null,e.backpack==='war_backpack'?f('wear_war_cape_side'):null,e.backpack==='war_backpack'?f('wear_war_cape_collar'):null,rh?f('r5_'+hk+'_grip'):null,e.accessory==='b214_optic'?f('b214_'+l.sex+'_optic'):null,e.backpack==='b214_pack'?f('b214_'+l.sex+'_pack'):null]);
 const r10=await R10.prepare(l.sex);if(id!==serial)return;const anatomy=Object.fromEntries(names.map((n,i)=>[n,baseParts[i]]));parts={r10,anatomy,torso,legs,feet,hands,head,back,accessory,weapon,capeSide,capeCollar,gripOverlay,optic,techPack,refinedLegs:!!rl,refinedHands:!!rh,desc,info:info(weapon,desc)};compose(parts);host.dataset.geAppearance=key;host.dataset.geReady=baseParts.every(Boolean)?'true':'false';host.dataset.baseParts=String(baseParts.filter(Boolean).length);host.dataset.baseSex=l.sex;host.dataset.fittingHelmet=(head||e.head&&R10.mapped(e.head)&&r10)?e.head:'none';host.dataset.fittingWeapon=weapon?l.weapon:'none';host.dataset.gripAnchor=r7Geometry[l.sex].grip.join(',');paint(performance.now());start();}
 function redraw(){if(full)renderP01();else paint(paused?0:performance.now());}
 pause.textContent='Пауза';pause.onclick=()=>{paused=!paused;pause.textContent=paused?'Оживить':'Пауза';pause.setAttribute('aria-pressed',String(paused));stop();redraw();start();};
 window.addEventListener('resize',redraw);document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();if(full){image.removeAttribute('src');lastSrc='';}}else{redraw();start();}});
 image.onerror=()=>{if(active&&full&&!paused){paused=true;pause.textContent='Оживить';lastSrc='';renderP01();}};
 return {update(l,visible){active=visible;look=l;const nextFull=false;if(nextFull&&!full)index=0;full=nextFull;host.dataset.p01=String(full);image.hidden=nav.hidden=!full||!active;canvas.hidden=full||!active;
 const ch=Math.max(1,Math.min(5,l.chapter||1));if(ch!==lastChapter){lastChapter=ch;const bg=artImage(['','city','battle_grainvault','battle_necropolis','battle_arsenal','battle_citadel'][ch]);host.style.setProperty('--fitting-bg',`url("${bg}")`);host.dataset.chapter=String(ch);}
 if(!active){stop();image.removeAttribute('src');lastSrc='';return;}if(full){stop();key='';parts=null;serial++;host.dataset.geReady='true';renderP01();return;}if(lastSrc){image.removeAttribute('src');lastSrc='';}const next=JSON.stringify([l.sex,l.armor,l.weapon,l.equipment]);if(next!==key){key=next;parts=null;host.dataset.geReady='loading';ctx.clearRect(0,0,canvas.width,canvas.height);prepare(l,++serial);}else{redraw();start();}},reframe:redraw};
}
const legacy=Object.freeze({profile:arsenalProfile,hero:createProfileVisual,enemy:createProfileVisual,trainingHero:createProfileVisual,trainingEnemy:createProfileVisual});
// Add only tested adapters here; keep the legacy provider for other roles.
function r12ArenaActor(layer,fallback,side,training){
 const actor=modules.kontraactor.createKontraActor(layer,fallback,side,training);
 return {equip(skin,sex='male',weapon='none',extras={}){const e=extras&&typeof extras==='object'?extras:{};actor.equip('unarmored',sex,weapon,{...e,__r12side:true});layer.dataset.arenaPoseSource='B21.5.5-R7';layer.dataset.arenaEquipmentBits=String(globalThis.ISKAZHENIE_R10_GRAPHICS.bits(e));},pose(p,ground){const f=actor.pose(p,ground);layer.dataset.arenaPoseSource='B21.5.5-R7';return f;}};
}
const visualPorts=createVisualPorts(legacy,{hero:r12ArenaActor,trainingEnemy:createTrainingVisual,trainingHero:r10Actor});
return { createVisualPorts, visualPorts };

})();
modules.weaponmotion=(()=>{
 // Presentation only: normalized curves use the existing impact clock.
 const {keys}=modules.art;
 const profiles=Object.freeze({
  unarmed:{label:'Рукопашная',reach:58,wind:.34,follow:.23,effect:'impact',up:[[0,16,-38,-16,0],[0,0,0,0,0],[0,4,-10,-3,0]],center:[[0,24,-25,-10,0],[0,0,0,0,0],[0,-7,21,7,0]],down:[[0,-42,34,16,0],[0,0,0,0,0],[0,-9,20,7,0]]},
  knife:{label:'Короткий клинок',reach:42,wind:.42,follow:.20,effect:'pierce',up:[[0,17,-45,-13,0],[0,12,-42,-17,0],[0,3,-8,-2,0]],center:[[0,24,-17,-7,0],[0,-9,7,5,0],[0,-9,24,8,0]],down:[[0,-34,21,9,0],[0,-38,50,19,0],[0,-6,17,5,0]]},
  blade:{label:'Рубящий клинок',reach:0,wind:.59,follow:.32,effect:'cut',up:[[0,35,-68,-39,0],[0,46,-72,-40,0],[0,9,-14,-5,0]],center:[[0,-42,24,12,0],[0,-68,43,22,0],[0,-11,18,9,0]],down:[[0,-69,45,28,0],[0,-65,78,43,0],[0,-11,24,14,0]]},
  blunt:{label:'Дробящее оружие',reach:7,wind:.72,follow:.43,effect:'impact',up:[[0,48,-64,-28,0],[0,65,-55,-22,0],[0,13,-17,-6,0]],center:[[0,-62,31,17,0],[0,-74,40,26,0],[0,-14,23,10,0]],down:[[0,-88,48,28,0],[0,-100,86,50,0],[0,-19,30,12,0]]},
  axe:{label:'Тяжёлый замах',reach:-4,wind:.84,follow:.58,effect:'heavy',up:[[0,66,-72,-33,0],[0,88,-64,-28,0],[0,18,-23,-8,0]],center:[[0,-83,40,24,0],[0,-101,49,36,0],[0,-20,31,16,0]],down:[[0,-105,55,35,0],[0,-116,92,60,0],[0,-23,36,17,0]]}
 });
 function family(id){if(id==='knife')return 'knife';const f=modules.weaponcatalog.catalog[id]?.family;return f==='wood'?'blunt':Object.hasOwn(profiles,f)?f:'blade';}
 function sample(id,direction,t,c,reduced=false){
  const name=family(id),p=profiles[name],d=Object.hasOwn(p,direction)?direction:'center',a=p[d],gain=reduced?.55:1;
  const curve=v=>keys(t,[[0,v[0]],[c*p.wind,v[1]],[c,v[2]],[c+(1-c)*p.follow,v[3]],[1,v[4]]]);
  const approach=keys(t,[[0,0],[c*.44,0],[c,1],[c+(1-c)*.24,.85],[1,0]]);
  return {id:'weapon-'+name+'-'+d,arm:curve(a[0])*gain,blade:curve(a[1])*gain,lean:curve(a[2])*gain,squash:curve([0,.025,-.04,-.012,0])*gain,lift:0,reach:p.reach*approach,effect:p.effect};
 }
 return Object.freeze({family,sample,label:id=>profiles[family(id)].label});
})();
modules.enemymotion=(()=>{
 const {keys}=modules.art;
 const styles=Object.freeze({
scavenger:{"attack":[0,-12,24,-14,0],"lean":[0,9,-21,8,0],"squash":[0,-0.17,0.08,-0.03,0],"lift":[0,0,15,3,0],"hit":[12,-27,-0.11,4],"dodge":[-12,-31,10],"fall":1.1},stalker:{"attack":[0,44,-58,-19,0],"lean":[0,-12,22,2,0],"squash":[0,0.03,-0.05,0,0],"lift":[0,5,8,0,0],"hit":[25,-24,-0.05,5],"dodge":[38,-27,8],"fall":0.9},carapace:{"attack":[0,-55,36,13,0],"lean":[0,-13,28,12,0],"squash":[0,0.04,-0.1,-0.04,0],"lift":[0,0,0,0,0],"hit":[-12,-8,-0.04,0],"dodge":[-8,-10,0],"fall":0.7},ravager:{"attack":[0,25,-36,-13,0],"lean":[0,18,-22,14,0],"squash":[0,-0.15,0.11,-0.04,0],"lift":[0,0,27,6,0],"hit":[28,-29,-0.12,8],"dodge":[-20,-30,16],"fall":1.1},hollow:{"attack":[0,30,-38,-20,0],"lean":[0,-7,16,6,0],"squash":[0,0.03,-0.035,0,0],"lift":[0,0,3,0,0],"hit":[35,-24,-0.09,2],"dodge":[23,-25,3],"fall":1},abomination:{"attack":[0,-85,63,26,0],"lean":[0,-20,33,12,0],"squash":[0,0.065,-0.14,-0.045,0],"lift":[0,0,0,0,0],"hit":[-20,-14,-0.06,0],"dodge":[-12,-17,0],"fall":0.8},nightmare:{"attack":[0,65,-68,-33,0],"lean":[0,-22,20,-7,0],"squash":[0,0.08,0.04,0,0],"lift":[0,13,27,13,0],"hit":[48,-28,0.03,10],"dodge":[46,-30,18],"fall":0.9},herald:{"attack":[0,-65,49,22,0],"lean":[0,-13,26,9,0],"squash":[0,0.025,-0.05,0,0],"lift":[0,4,8,2,0],"hit":[22,-17,-0.04,2],"dodge":[20,-21,4],"fall":0.85},
starved:{"attack":[0,26,-48,-22,0],"lean":[0,-9,20,7,0],"squash":[0,0.03,-0.05,0,0],"lift":[0,0,4,0,0],"hit":[30,-23,-0.08,2],"dodge":[23,-27,4],"fall":1},grainhound:{"attack":[0,20,-42,-14,0],"lean":[0,20,-24,8,0],"squash":[0,-0.17,0.12,-0.04,0],"lift":[0,0,24,7,0],"hit":[25,-31,-0.1,7],"dodge":[-22,-34,14],"fall":1.1},huskwalker:{"attack":[0,-62,43,16,0],"lean":[0,-12,23,10,0],"squash":[0,0.04,-0.09,-0.03,0],"lift":[0,0,0,0,0],"hit":[-11,-9,-0.04,0],"dodge":[-8,-10,0],"fall":0.8},soulleech:{"attack":[0,59,-65,-29,0],"lean":[0,-17,18,-6,0],"squash":[0,0.06,0.03,0,0],"lift":[0,10,22,10,0],"hit":[45,-26,0.03,8],"dodge":[40,-28,16],"fall":0.9},faminekeeper:{"attack":[0,-76,53,24,0],"lean":[0,-17,29,12,0],"squash":[0,0.055,-0.12,-0.04,0],"lift":[0,0,0,0,0],"hit":[-16,-11,-0.055,0],"dodge":[-11,-15,0],"fall":0.8},famine:{"attack":[0,-74,57,32,0],"lean":[0,-15,26,10,0],"squash":[0,0.035,-0.07,0,0],"lift":[0,5,12,4,0],"hit":[-24,-15,-0.045,4],"dodge":[23,-18,8],"fall":0.85},
mourner:{"attack":[0.0,26.4,-33.44,-17.6,0.0],"lean":[0,-7,16,6,0],"squash":[0,0.03,-0.035,0,0],"lift":[0,0,3,0,0],"hit":[35,-24,-0.09,2],"dodge":[23,-25,3],"fall":1},gravehound:{"attack":[0.0,23.12,-33.3,-12.03,0.0],"lean":[0,18,-22,14,0],"squash":[0,-0.15,0.11,-0.04,0],"lift":[0,0,27,6,0],"hit":[28,-29,-0.12,8],"dodge":[-20,-30,16],"fall":1.1},ossuary:{"attack":[0.0,-53.35,34.92,12.61,0.0],"lean":[0,-13,28,12,0],"squash":[0,0.04,-0.1,-0.04,0],"lift":[0,0,0,0,0],"hit":[-12,-8,-0.04,0],"dodge":[-8,-10,0],"fall":0.7},veil:{"attack":[0.0,59.89,-65.98,-29.44,0.0],"lean":[0,-17,18,-6,0],"squash":[0,0.06,0.03,0,0],"lift":[0,10,22,10,0],"hit":[45,-26,0.03,8],"dodge":[40,-28,16],"fall":0.9},gravekeeper:{"attack":[0.0,-80.56,56.18,25.44,0.0],"lean":[0,-17,29,12,0],"squash":[0,0.055,-0.12,-0.04,0],"lift":[0,0,0,0,0],"hit":[-16,-11,-0.055,0],"dodge":[-11,-15,0],"fall":0.8},death:{"attack":[0.0,-71.83,54.14,24.31,0.0],"lean":[0,-13,26,9,0],"squash":[0,0.025,-0.05,0,0],"lift":[0,4,8,2,0],"hit":[22,-17,-0.04,2],"dodge":[20,-21,4],"fall":0.85},
 sentinel:{attack:[0,-43,59,28,0],lean:[0,-10,18,9,0],squash:[0,-.015,-.07,-.02,0],lift:[0,0,0,0,0],hit:[-38,-24,-.08,0],dodge:[18,-24,0],fall:1},
 raider:{attack:[0,23,-29,-9,0],lean:[0,18,-17,10,0],squash:[0,-.18,.13,-.04,0],lift:[0,0,24,9,0],hit:[21,-34,-.15,5],dodge:[-18,-35,12],fall:1.1},
 bulwark:{attack:[0,-78,52,24,0],lean:[0,-17,32,13,0],squash:[0,.045,-.14,-.04,0],lift:[0,0,0,0,0],hit:[-17,-11,-.045,0],dodge:[-12,-13,0],fall:.72},
 reaper:{attack:[0,58,-67,-34,0],lean:[0,-21,15,-8,0],squash:[0,.065,.05,0,0],lift:[0,12,22,12,0],hit:[46,-27,.035,9],dodge:[45,-31,17],fall:.9},
 ...{"famine":{"attack":[0,72,-75,-35,0],"lean":[0,-12,16,6,0],"squash":[0,0.03,-0.035,0,0],"lift":[0,0,7,0,0],"hit":[24,-15,-0.04,3],"dodge":[27,-18,8],"fall":0.8},"death":{"attack":[0,48,-62,-30,0],"lean":[0,-18,12,-9,0],"squash":[0,0.04,0.05,0,0],"lift":[0,18,29,14,0],"hit":[40,-22,0.035,9],"dodge":[44,-29,19],"fall":0.9},"war":{"attack":[0,-85,63,29,0],"lean":[0,-17,27,12,0],"squash":[0,0.05,-0.1,-0.04,0],"lift":[0,0,0,0,0],"hit":[-12,-11,-0.04,0],"dodge":[-12,-13,0],"fall":0.72},"conquest":{"attack":[0,-25,44,10,0],"lean":[0,-8,22,8,0],"squash":[0,0.02,-0.05,0,0],"lift":[0,0,4,0,0],"hit":[22,-19,-0.045,2],"dodge":[30,-24,5],"fall":0.85}}
 });
 const b16Styles=Object.freeze({"scavenger":{"attack":[0,-13,22,-9,0],"lean":[0,9,-21,8,0],"squash":[0,-0.17,0.08,-0.03,0],"lift":[0,0,15,3,0],"hit":[12,-27,-0.11,4],"dodge":[-12,-31,10],"fall":1.1},"stalker":{"attack":[0,42,-43,-18,0],"lean":[0,-12,22,2,0],"squash":[0,0.03,-0.05,0,0],"lift":[0,5,8,0,0],"hit":[25,-24,-0.05,5],"dodge":[38,-27,8],"fall":0.9},"carapace":{"attack":[0,-45,35,13,0],"lean":[0,-13,28,12,0],"squash":[0,0.04,-0.1,-0.04,0],"lift":[0,0,0,0,0],"hit":[-12,-8,-0.04,0],"dodge":[-8,-10,0],"fall":0.7},"ravager":{"attack":[0,37,-48,-19,0],"lean":[0,18,-22,14,0],"squash":[0,-0.15,0.11,-0.04,0],"lift":[0,0,27,6,0],"hit":[28,-29,-0.12,8],"dodge":[-20,-30,16],"fall":1.1}});
 const b17Styles=Object.freeze({"famine":{"attack":[0,-36,35,13,0],"lean":[0,-12,16,6,0],"squash":[0,0.03,-0.035,0,0],"lift":[0,0,7,0,0],"hit":[12,-15,-0.04,3],"dodge":[15,-18,8],"fall":0.8},"death":{"attack":[0,-20,24,10,0],"lean":[0,-18,12,-9,0],"squash":[0,0.04,0.05,0,0],"lift":[0,18,29,14,0],"hit":[10,-22,0.035,9],"dodge":[12,-29,19],"fall":0.9},"war":{"attack":[0,-48,42,19,0],"lean":[0,-17,27,12,0],"squash":[0,0.05,-0.1,-0.04,0],"lift":[0,0,0,0,0],"hit":[-12,-11,-0.04,0],"dodge":[-12,-13,0],"fall":0.72},"conquest":{"attack":[0,-14,19,8,0],"lean":[0,-8,22,8,0],"squash":[0,0.02,-0.05,0,0],"lift":[0,0,4,0,0],"hit":[9,-19,-0.045,2],"dodge":[12,-24,5],"fall":0.85}});
 const b18Styles=Object.freeze({"hollow":{"attack":[0,-21,26,10,0],"lean":[0,-9,18,4,0],"squash":[0,-0.02,0.04,0,0],"lift":[0,0,3,0,0],"hit":[8,-18,-0.045,2],"dodge":[10,-22,5],"fall":0.9},"abomination":{"attack":[0,-25,19,10,0],"lean":[0,-14,22,10,0],"squash":[0,0.035,-0.065,0,0],"lift":[0,0,0,0,0],"hit":[-8,-10,-0.04,0],"dodge":[-7,-9,0],"fall":0.72},"nightmare":{"attack":[0,10,-16,-8,0],"lean":[0,9,-21,8,0],"squash":[0,-0.1,0.075,-0.02,0],"lift":[0,5,21,5,0],"hit":[8,-21,-0.07,5],"dodge":[-10,-25,10],"fall":1.1},"herald":{"attack":[0,-26,24,12,0],"lean":[0,-10,14,6,0],"squash":[0,0.025,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[10,-15,-0.03,4],"dodge":[10,-18,8],"fall":0.85}});
 const b182Styles=Object.freeze({"scavenger":{"attack":[0,-12,24,7,0],"lean":[0,9,-14,5,0],"squash":[0,-0.09,0.055,-0.02,0],"lift":[0,0,14,3,0],"hit":[10,-19,-0.06,3],"dodge":[-10,-21,8],"fall":1},"stalker":{"attack":[0,-27,34,11,0],"lean":[0,-8,14,5,0],"squash":[0,0.018,-0.025,0,0],"lift":[0,2,6,0,0],"hit":[15,-17,-0.035,3],"dodge":[16,-22,5],"fall":0.9},"carapace":{"attack":[0,-34,30,13,0],"lean":[0,-10,20,7,0],"squash":[0,0.02,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[8,-10,-0.025,0],"dodge":[7,-12,0],"fall":0.72},"ravager":{"attack":[0,-36,38,12,0],"lean":[0,-7,19,3,0],"squash":[0,-0.04,0.04,-0.01,0],"lift":[0,0,19,5,0],"hit":[17,-21,-0.055,5],"dodge":[16,-24,11],"fall":1.05},"abomination":{"attack":[0,-30,26,12,0],"lean":[0,-10,18,8,0],"squash":[0,0.035,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[8,-10,-0.03,0],"dodge":[6,-12,0],"fall":0.75},"hollow":{"attack":[0,-24,35,15,0],"lean":[0,-8,17,5,0],"squash":[0,0.025,-0.03,0,0],"lift":[0,1,6,1,0],"hit":[14,-18,-0.045,2],"dodge":[15,-23,5],"fall":0.95}});
 const b183Styles=Object.freeze({"sentinel":{"attack":[0,-25,32,12,0],"lean":[0,-7,14,4,0],"squash":[0,0.015,-0.025,0,0],"lift":[0,0,2,0,0],"hit":[12,-18,-0.045,2],"dodge":[10,-19,4],"fall":0.95},"raider":{"attack":[0,-12,22,6,0],"lean":[0,10,-16,6,0],"squash":[0,-0.08,0.055,-0.02,0],"lift":[0,0,16,5,0],"hit":[10,-24,-0.06,5],"dodge":[-12,-25,10],"fall":1.05},"bulwark":{"attack":[0,-32,33,12,0],"lean":[0,-12,19,7,0],"squash":[0,0.025,-0.045,0,0],"lift":[0,0,0,0,0],"hit":[7,-10,-0.03,0],"dodge":[8,-12,0],"fall":0.72},"reaper":{"attack":[0,-22,27,10,0],"lean":[0,-11,15,-5,0],"squash":[0,0.03,0.025,0,0],"lift":[0,10,23,10,0],"hit":[12,-21,-0.025,8],"dodge":[12,-24,14],"fall":0.9}});
 const b184Styles=Object.freeze({"carrionmaw":{"attack":[0,-11,22,6,0],"lean":[0,9,-14,5,0],"squash":[0,-0.08,0.06,-0.02,0],"lift":[0,0,14,4,0],"hit":[9,-19,-0.06,3],"dodge":[-10,-21,8],"fall":1},"huskwalker":{"attack":[0,-27,28,12,0],"lean":[0,-10,18,8,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[8,-10,-0.03,0],"dodge":[6,-12,0],"fall":0.75},"locust":{"attack":[0,8,-17,-5,0],"lean":[0,7,-13,4,0],"squash":[0,-0.06,0.04,-0.01,0],"lift":[0,3,13,4,0],"hit":[8,-16,-0.05,3],"dodge":[-8,-19,8],"fall":1},"grainhound":{"attack":[0,-10,17,7,0],"lean":[0,7,-12,5,0],"squash":[0,-0.04,0.06,-0.02,0],"lift":[0,0,5,0,0],"hit":[6,-14,-0.04,0],"dodge":[8,-15,2],"fall":0.8},"withered":{"attack":[0,-25,26,10,0],"lean":[0,-7,14,5,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,0,3,0,0],"hit":[10,-15,-0.035,2],"dodge":[9,-18,4],"fall":0.9},"soulleech":{"attack":[0,-24,31,11,0],"lean":[0,-9,15,3,0],"squash":[0,-0.025,0.035,0,0],"lift":[0,14,29,10,0],"hit":[13,-20,-0.035,8],"dodge":[12,-22,14],"fall":0.9}});
 const b185Styles=Object.freeze({"nightmare":{"attack":[0,-11,23,6,0],"lean":[0,9,-14,5,0],"squash":[0,-0.08,0.06,-0.02,0],"lift":[0,0,15,4,0],"hit":[9,-19,-0.06,3],"dodge":[-10,-21,8],"fall":1},"herald":{"attack":[0,-13,15,6,0],"lean":[0,-6,12,4,0],"squash":[0,0.015,-0.025,0,0],"lift":[0,0,3,0,0],"hit":[8,-13,-0.03,2],"dodge":[9,-16,4],"fall":0.9},"starved":{"attack":[0,-26,33,12,0],"lean":[0,-8,17,5,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,0,5,0,0],"hit":[12,-18,-0.045,2],"dodge":[11,-19,4],"fall":0.95},"dustwalker":{"attack":[0,-32,37,11,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[11,-18,-0.035,2],"dodge":[10,-20,4],"fall":0.9},"faminekeeper":{"attack":[0,-25,27,10,0],"lean":[0,-10,18,8,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[8,-10,-0.03,0],"dodge":[6,-12,0],"fall":0.75},"emptypriest":{"attack":[0,-13,15,6,0],"lean":[0,-6,12,4,0],"squash":[0,0.015,-0.025,0,0],"lift":[0,0,3,0,0],"hit":[8,-13,-0.03,2],"dodge":[9,-16,4],"fall":0.9},"hungerknight":{"attack":[0,-25,27,10,0],"lean":[0,-10,18,8,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[8,-10,-0.03,0],"dodge":[6,-12,0],"fall":0.75}});
 const b186Styles=Object.freeze({"mourner":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9},"gravehound":{"attack":[0,-11,19,6,0],"lean":[0,9,-14,5,0],"squash":[0,-0.08,0.06,-0.02,0],"lift":[0,0,14,4,0],"hit":[8,-19,-0.06,3],"dodge":[-8,-21,8],"fall":1},"ossuary":{"attack":[0,-16,21,8,0],"lean":[0,-10,18,8,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[6,-10,-0.03,0],"dodge":[5,-12,0],"fall":0.75},"veil":{"attack":[0,-13,19,7,0],"lean":[0,-7,11,3,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,10,19,6,0],"hit":[7,-18,-0.045,7],"dodge":[9,-19,10],"fall":0.95},"gravekeeper":{"attack":[0,-16,21,8,0],"lean":[0,-10,18,8,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[6,-10,-0.03,0],"dodge":[5,-12,0],"fall":0.75},"mistwalker":{"attack":[0,-10,14,5,0],"lean":[0,-6,12,4,0],"squash":[0,0.015,-0.025,0,0],"lift":[0,0,3,0,0],"hit":[7,-13,-0.03,2],"dodge":[8,-16,4],"fall":0.9},"bonegnawer":{"attack":[0,-11,19,6,0],"lean":[0,9,-14,5,0],"squash":[0,-0.08,0.06,-0.02,0],"lift":[0,0,14,4,0],"hit":[8,-19,-0.06,3],"dodge":[-8,-21,8],"fall":1},"cryptguard":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9},"ashenveil":{"attack":[0,-13,19,7,0],"lean":[0,-7,11,3,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,10,19,6,0],"hit":[7,-18,-0.045,7],"dodge":[9,-19,10],"fall":0.95},"bellkeeper":{"attack":[0,-10,14,5,0],"lean":[0,-6,12,4,0],"squash":[0,0.015,-0.025,0,0],"lift":[0,0,3,0,0],"hit":[7,-13,-0.03,2],"dodge":[8,-16,4],"fall":0.9},"deathknight":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9}});
 const b188Styles=Object.freeze({"ironrecruit":{"attack":[0,-13,17,5,0],"lean":[0,-8,12,3,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,3,0,0],"hit":[8,-16,-0.035,2],"dodge":[8,-17,4],"fall":0.9},"trenchstalker":{"attack":[0,-13,17,5,0],"lean":[0,-8,12,3,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,3,0,0],"hit":[8,-16,-0.035,2],"dodge":[8,-17,4],"fall":0.9},"shrapnel":{"attack":[0,-12,16,6,0],"lean":[0,-10,15,6,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[6,-10,-0.03,0],"dodge":[5,-12,0],"fall":0.75}});
 const b187Styles=Object.freeze({"ironlegion":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9},"warbrute":{"attack":[0,-16,21,8,0],"lean":[0,-10,18,8,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[6,-10,-0.03,0],"dodge":[5,-12,0],"fall":0.75},"warhound":{"attack":[0,-11,19,6,0],"lean":[0,9,-14,5,0],"squash":[0,-0.08,0.06,-0.02,0],"lift":[0,0,14,4,0],"hit":[8,-19,-0.06,3],"dodge":[-8,-21,8],"fall":1},"bloodmarshal":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9},"siegebeast":{"attack":[0,-9,12,5,0],"lean":[0,-15,22,8,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[6,-10,-0.03,0],"dodge":[5,-12,0],"fall":0.75},"firebrand":{"attack":[0,-13,19,7,0],"lean":[0,-7,11,3,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,10,19,6,0],"hit":[7,-18,-0.045,7],"dodge":[9,-19,10],"fall":0.95}});
 const b189Styles=Object.freeze({"judicator":{"attack":[0,-12,18,6,0],"lean":[0,-7,11,3,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,10,19,6,0],"hit":[7,-18,-0.045,7],"dodge":[9,-19,10],"fall":0.95},"regent":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9},"echo":{"attack":[0,-12,18,6,0],"lean":[0,-7,11,3,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,10,19,6,0],"hit":[7,-18,-0.045,7],"dodge":[9,-19,10],"fall":0.95},"dominion":{"attack":[0,-15,21,8,0],"lean":[0,-10,18,8,0],"squash":[0,0.03,-0.05,-0.02,0],"lift":[0,0,0,0,0],"hit":[6,-10,-0.03,0],"dodge":[5,-12,0],"fall":0.75},"crownshade":{"attack":[0,-12,18,6,0],"lean":[0,-7,11,3,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,10,19,6,0],"hit":[7,-18,-0.045,7],"dodge":[9,-19,10],"fall":0.95},"whiteguard":{"attack":[0,-13,19,7,0],"lean":[0,-7,11,3,0],"squash":[0,0.015,-0.03,0,0],"lift":[0,10,19,6,0],"hit":[7,-18,-0.045,7],"dodge":[9,-19,10],"fall":0.95},"thrall":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9},"crownfang":{"attack":[0,-11,19,6,0],"lean":[0,9,-14,5,0],"squash":[0,-0.08,0.06,-0.02,0],"lift":[0,0,14,4,0],"hit":[8,-19,-0.06,3],"dodge":[-8,-21,8],"fall":1},"oathkeeper":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9},"chainwalker":{"attack":[0,-19,24,9,0],"lean":[0,-9,14,5,0],"squash":[0,0.02,-0.03,0,0],"lift":[0,0,4,0,0],"hit":[9,-18,-0.035,2],"dodge":[8,-20,4],"fall":0.9},"voidhound":{"attack":[0,-11,19,6,0],"lean":[0,9,-14,5,0],"squash":[0,-0.08,0.06,-0.02,0],"lift":[0,0,14,4,0],"hit":[8,-19,-0.06,3],"dodge":[-8,-21,8],"fall":1}});
 function attack(id,t,c,reduced=false,direction='center'){const p=b189Styles[id]||b188Styles[id]||b187Styles[id]||b186Styles[id]||b185Styles[id]||b184Styles[id]||b183Styles[id]||b182Styles[id]||b18Styles[id]||b17Styles[id]||b16Styles[id]||styles[id]||styles[modules.combat.enemyById(id)?.skin]||styles.sentinel,g=reduced?.5:1;
  const f=a=>keys(t,[[0,a[0]],[c*.58,a[1]],[c,a[2]],[c+(1-c)*.32,a[3]],[1,a[4]]])*g;
  const phase=keys(t,[[0,0],[c*.58,-.35],[c,1],[c+(1-c)*.32,.5],[1,0]]);const bias=({up:-17,center:0,down:20}[direction]??0)*phase*g*(['death','conquest','hollow','abomination','nightmare','herald'].includes(id)?.35:1);return {id:id+'-attack-'+direction,arm:f(p.attack)+bias,lean:f(p.lean)+bias*.14,squash:f(p.squash),lift:reduced?0:f(p.lift)};}
 function reaction(side,id,t,c,hit,lethal,reduced=false){
  const p=side==='hero'?styles.sentinel:b189Styles[id]||b188Styles[id]||b187Styles[id]||b186Styles[id]||b185Styles[id]||b184Styles[id]||b183Styles[id]||b182Styles[id]||b18Styles[id]||b17Styles[id]||styles[id]||styles[modules.combat.enemyById(id)?.skin]||styles.sentinel,g=reduced?.5:1;
  const a=hit?keys(t,[[0,0],[c,0],[c+(1-c)*.20,1],[1,0]]):keys(t,[[0,0],[c*.65,0],[c,1],[c+(1-c)*.44,.7],[1,0]]);
  const v=hit?p.hit:p.dodge,fall=lethal?keys(t,[[0,0],[c,0],[c+(1-c)*.2,.12],[1,1]]):0;
  return {id:lethal&&t>=c?'defeat':hit?'hit-recoil':'dodge',arm:v[0]*a*g,lean:v[1]*a*g,squash:(hit?v[2]:-.035)*a*g,lift:reduced?0:(hit?v[3]:v[2])*a,fall,fallTravel:side==='hero'?1:p.fall};
 }
 return Object.freeze({attack,reaction});
})();
modules.choreography=(()=>{
// G6.2: presentation-only animation channels. The original resolver, motion
// timing, damage/impact events and controller remain the source of truth.
const { keys, motionProgress, motionTiming } = modules.art;
const HERO={
 up:{id:'rising-cut',arm:[0,28,-66,-40,0],blade:[0,40,-67,-38,0],lean:[0,7,-13,-5,0],squash:[0,-.045,.025,0,0]},
 center:{id:'thrust',arm:[0,18,-15,-8,0],blade:[0,15,24,18,0],lean:[0,-5,17,9,0],squash:[0,0,-.035,-.015,0]},
 down:{id:'descending-cut',arm:[0,-69,45,28,0],blade:[0,-65,78,43,0],lean:[0,-11,24,14,0],squash:[0,.025,-.07,-.025,0]}
};
const ENEMY={
 sentinel:{id:'sentinel-slash',arm:[0,-35,54,30,0],lean:[0, -8,12,6,0],squash:[0,0,-.035,0,0],lift:[0,0,0,0,0]},
 raider:{id:'raider-pounce',arm:[0,17,-20,-6,0],lean:[0,9,-12,7,0],squash:[0,-.14,.10,-.04,0],lift:[0,0,19,5,0]},
 bulwark:{id:'bulwark-smash',arm:[0,-65,42,19,0],lean:[0,-13,28,10,0],squash:[0,.045,-.11,-.04,0],lift:[0,0,0,0,0]},
 reaper:{id:'reaper-sweep',arm:[0,48,-55,-28,0],lean:[0,-16,11,-4,0],squash:[0,.04,.025,0,0],lift:[0,8,17,9,0]}
};
function curve(t,c,values){return keys(t,[[0,values[0]],[c*.58,values[1]],[c,values[2]],[c+(1-c)*.32,values[3]],[1,values[4]]]);}
function decorateMotion(event,elapsed,m,reduced=false,clock=elapsed*2.3){
 const timing=motionTiming(event),t=motionProgress(elapsed,timing),c=timing.contact;
 const actor={...m.actor},target={...m.target};
 if(event.kind==='attack'){
  const style=event.actor==='hero'?(HERO[event.direction]??HERO.center):(ENEMY[event.enemyId]??ENEMY.sentinel);
  const f=a=>curve(t,c,a),gain=reduced?.55:1;
  actor.visual={id:style.id,arm:f(style.arm)*gain,blade:style.blade?f(style.blade)*gain:0,lean:f(style.lean)*gain,squash:f(style.squash)*gain,lift:style.lift&&!reduced?f(style.lift):0};
  if(event.actor==='hero'&&event.visualWeapon!==undefined){const {reach,effect,...visual}=modules.weaponmotion.sample(event.visualWeapon,event.direction,t,c,reduced);const lag=modules.weaponmotion.sample(event.visualWeapon,event.direction,Math.max(0,t-.035),c,reduced);
   const blend=t>c?.28*Math.sin(Math.PI*Math.min(1,(t-c)/(1-c))):0;
   // G8.2: independent, anatomically limited shoulder/elbow keyframes. The
   // closed hand and weapon remain a rigid child of the forearm.
   const dir=event.direction??'center',paths={
    up:{shoulder:[48,-56,-85],elbow:[16,-5,-25]},
    center:{shoulder:[37,-48,-61],elbow:[-50,36,8]},
    down:{shoulder:[-96,7,49],elbow:[-20,32,12]}
   },path=paths[dir]??paths.center;
   const base=modules.handrig.angles(modules.art.idlePose('hero',reduced?0:clock));
   const wind=c*.65,follow=c+(1-c)*.23,settle=c+(1-c)*.76;
   const swingCurve=(values,rest)=>keys(t,[[0,rest],[wind,values[0]*gain],[c,values[1]*gain],[follow,values[2]*gain],[settle,rest*.65],[1,rest]]);
   const shoulder=swingCurve(path.shoulder,base.shoulder),elbow=swingCurve(path.elbow,base.elbow);
   actor.x+=reach*actor.facing;
   actor.visual={...visual,id:'approach-'+dir,arm:shoulder,gripShoulder:shoulder,gripElbow:elbow,lean:visual.lean*.32,squash:visual.squash*.40,lift:0,locomotion:{t,contact:c,reduced}};}
  if(event.actor==='enemy')actor.visual=modules.enemymotion.attack(event.enemyId,t,c,reduced,event.direction);
  if(!event.visualTraining&&(!event.hit||t>=c)){
   target.visual=modules.enemymotion.reaction(event.target,event.enemyId,t,c,event.hit,event.hit&&event.hp?.[event.target]===0,reduced);
   if(target.visual.fall)target.x+=(event.target==='hero'?1:-1)*54*target.visual.fall;
  }else if(t>=c){target.visual={id:event.hit?'hit-recoil':'dodge'};}
  if(event.hit&&event.hp?.[event.target]===0){
   // Fall follows the existing impact, never precedes the final hit.
   const fall=keys(t,[[0,0],[c,0],[c+(1-c)*.20,.12],[1,1]]);
   if(t>=c&&!target.visual?.fall){target.visual={id:'defeat',fall};target.x+=(event.target==='hero'?1:-1)*54*fall;}
   const salute=keys(t,[[0,0],[c+(1-c)*.65,0],[1,.65]]);
   if(salute>0)actor.visual={...actor.visual,id:'victory',salute};
  }
 }else if(event.kind==='prepare'){
  const charge=keys(t,[[0,0],[.35,1],[.8,1],[1,.6]]);
  actor.visual={id:'bulwark-charge',arm:-65*charge,lean:-12*charge,squash:.04*charge};
 }

 if(event.actor==='hero'&&event.kind==='attack'&&modules.b21.isTest(event.visualWeapon)){
 const spec=modules.b21.specs[event.visualWeapon],q=modules.b21.motion(event.visualWeapon,event.direction,t,c,reduced);
 if(spec.grip==='two')actor.x=220;else actor.x=220+Math.max(0,actor.x-220)*.85;
 actor.visual={...actor.visual,b21:q,locomotion:null,lean:0,lift:0};
 }
 return {...m,actor,target};
}
function outcomePose(p,side,winner,elapsed,reduced=false){
 if(side!==winner){p.visual={id:'defeat',fall:1};p.x+=(side==='hero'?1:-1)*54;return p;}
 const salute=keys(Math.min(1,elapsed/240),[[0,.65],[1,1]]);
 p.visual={id:'victory',salute:reduced?salute*.6:salute};return p;
}
return { decorateMotion, outcomePose };

})();
modules.battleart=(()=>{
// G6 presentation only. Gameplay timing, motion curves, events and feedback are
// still supplied by the unchanged G5 art/combat modules.
const { svg, createRig, DURATION, motionTiming, idlePose, eventMotion, drawArena, createVfx, createFloatingFeedback } = modules.art;
const { artImage } = modules.graphic;
const { visualPorts } = modules.visualports;
const { zoneById } = modules.combat;
const { decorateMotion, outcomePose } = modules.choreography;
const ARENA_R11_ART=Object.freeze(["assets/legacy/0bd889316d1cca61979a.jpeg", "assets/legacy/a641286370374b2d6f31.jpeg", "assets/legacy/bbdec693600ba9fec11f.jpeg"]);
function drawBattleBackdrop(host,id,training){
 if(training){svg('image',{href:artImage('shelter'),width:800,height:320,preserveAspectRatio:'xMidYMid slice'},host);return;}
 const n=['silentcity','necropolis','occupied','citadel'].includes(id)?2:['street','deadfields','frontline'].includes(id)?0:1;
 svg('image',{href:ARENA_R11_ART[n],x:0,y:0,width:800,height:320,preserveAspectRatio:'xMidYMid slice','data-r11-backdrop':''},host);
}
function createScene(host,{onImpact=()=>{}}={}){
 const training=host.id==='training-stage';
 const scene=svg('svg',{viewBox:'70 24 660 296',role:'img','aria-label':'Двухмерная боевая сцена','data-graphic-stage':'B21.5.9-r12-profile-arena'},host);
 const backdrop=svg('g',{'data-zone-background':'street'},scene);drawBattleBackdrop(backdrop,'street',training);
 const screen=host.closest('[data-screen]'),toggle=screen.querySelector('.b213-toggle'),weatherButton=screen.querySelector('.b213-weather');
 const climate=document.createElement('div');climate.className='b213-weather-layer';climate.setAttribute('aria-hidden','true');screen.append(climate);
 for(let i=0;i<18;i++){const n=document.createElement('i');n.className='b213-rain';n.style.cssText=`--x:${(i*37+7)%112}%;--t:${1.05+(i%5)*.16}s;--d:-${(i*.37)%2}s`;climate.append(n);}
 for(let i=0;i<4;i++){const n=document.createElement('i');n.className='b213-drop';n.style.cssText=`--x:${[8,91,16,85][i]}%;--y:${[24,38,64,76][i]}%;--d:-${i*2.15}s`;climate.append(n);}
 const names={clear:'Ясно',rain:'Дождь',sun:'Солнце'},outdoor=['street','deadfields','silentcity','necropolis','frontline','occupied'];let zone='street',weather='clear',cinematic=false,actorScale=1;
 function setWeather(value){weather=value;climate.dataset.weather=value;screen.dataset.weather=value;weatherButton.textContent=names[value];weatherButton.setAttribute('aria-label','Погода: '+names[value]+'. Сменить');}
 function setBackdrop(id){zone=id;setWeather('clear');weatherButton.hidden=!training&&!outdoor.includes(id);syncCamera();}
 function syncCamera(){const active=!screen.hidden&&screen.dataset.cinematic==='true';cinematic=active;
 const r=host.getBoundingClientRect(),width=r.width||innerWidth,height=r.height||(active?innerHeight:innerWidth*.45);
 const H=active?800*height/Math.max(1,width):360, top=294-H*(active?.69:.79), portrait=H>800;
 actorScale=active?(portrait?Math.min(1.95,H/690):Math.min(1.16,H/320)):1;host.dataset.actorScale=String(actorScale);
 scene.setAttribute('viewBox',`0 ${top} 800 ${H}`);scene.setAttribute('preserveAspectRatio','xMidYMid meet');
 const bg=backdrop.querySelector('image');if(bg){if(training){bg.setAttribute('x',0);bg.setAttribute('y',top);bg.setAttribute('width',800);bg.setAttribute('height',H);bg.setAttribute('preserveAspectRatio','xMidYMid slice');}else{const imageH=Math.max(H,800*1672/941),imageW=imageH*941/1672;bg.setAttribute('x',(800-imageW)/2);bg.setAttribute('y',Math.min(top,Math.max(top+H-imageH,294-.69*imageH)));bg.setAttribute('width',imageW);bg.setAttribute('height',imageH);bg.setAttribute('preserveAspectRatio','xMidYMid meet');}}
 toggle.textContent=screen.dataset.cinematic==='true'?(training?'Выйти':'Свернуть'):'На весь экран';toggle.setAttribute('aria-pressed',String(screen.dataset.cinematic==='true'));document.body.classList.toggle('b213-cinematic',!!document.querySelector('[data-screen][data-cinematic="true"]:not([hidden])'));}

 toggle.addEventListener('click',()=>{screen.dataset.cinematic=String(screen.dataset.cinematic!=='true');syncCamera();});weatherButton.addEventListener('click',()=>{if(!training&&!outdoor.includes(zone))return;setWeather(['clear','sun','rain'][(['clear','sun','rain'].indexOf(weather)+1)%3]);});
 const observer=new MutationObserver(()=>{if(screen.hidden){const wanted=training?'false':'true';if(screen.dataset.cinematic!==wanted)screen.dataset.cinematic=wanted;}syncCamera();});observer.observe(screen,{attributes:true,attributeFilter:['hidden','data-cinematic']});window.addEventListener('resize',syncCamera);setBackdrop('street');syncCamera();
 const GROUND=294,shadowLayer=svg('g',{'pointer-events':'none','data-contact-shadows':''},scene),shadows={};
 for(const side of ['hero','enemy']){const g=svg('g',{'data-shadow':side},shadowLayer);svg('ellipse',{rx:54,ry:9,fill:'#10130f',opacity:.32},g);svg('ellipse',{rx:38,ry:5,fill:'#10130f',opacity:.55},g);svg('ellipse',{rx:24,ry:2.5,fill:'#090b08',opacity:.48},g);shadows[side]=g;}
 const rigs={},cameras={};for(const side of ['hero','enemy']){const camera=svg('g',{'data-b213-camera':side},scene);cameras[side]=camera;const layer=svg('g',{'data-battle-actor':side},camera);const fallback=createRig(layer,side==='hero'?'outlaw':'sentinel');if(!training)fallback.root.setAttribute('data-placeholder-rig','');rigs[side]=visualPorts.mountActor(layer,fallback,side,training);}
 function groundPose(side,p){const foot=rigs[side].pose(p,GROUND);cameras[side].dataset.groundX=String(foot.x);cameras[side].setAttribute('transform',`translate(${foot.x} ${GROUND}) scale(${actorScale}) translate(${-foot.x} ${-GROUND})`);shadows[side].setAttribute('transform',`translate(${foot.x} ${GROUND+.5}) scale(${foot.scale*actorScale} ${actorScale})`);shadows[side].setAttribute('opacity',String(foot.shadow??1));}
 const mark=svg('g',{'pointer-events':'none'},scene);const ring=svg('ellipse',{cx:580,cy:130,rx:39,ry:16,fill:'none','stroke-width':2,'stroke-dasharray':'5 5',opacity:0},mark);const fx=createVfx(scene),feedback=createFloatingFeedback(scene);

 let playing=null,raf=0,disposed=false,outcome=null,heroWeapon='basic';const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function frame(now){
 if(disposed)return;
 if(!training && !screen.hidden) window.Astra?.battle(now,playing,outcome,motionTiming,modules.art.motionProgress);
 if(playing){
 const {event,start}=playing,m=decorateMotion(event,now-start,eventMotion(event,now-start,reduced?0:now),reduced,now);
 groundPose(event.actor,m.actor);groundPose(event.target,m.target);fx.draw(event,m);
 if(m.contact&&!playing.feedbackShown){playing.feedbackShown=true;feedback.spawn(event,now);onImpact(event);}
 if(!reduced&&m.contact&&event.kind==='attack'&&event.hit&&(event.combo||event.weakness||event.actor==='enemy'&&event.enemyId==='bulwark')){const strength=event.combo?4:2;scene.style.transform=`translate(${Math.sin((now-start)*.11)*m.flash*strength}px,${Math.cos((now-start)*.15)*m.flash*strength*.5}px)`;}else scene.style.transform='';
 if(m.done){if(event.kind==='attack'&&event.hp?.[event.target]===0)outcome={winner:event.actor,start:now};playing=null;fx.hide();scene.style.transform='';}
 }else if(!host.closest('[data-screen]')?.hidden){for(const side of ['hero','enemy']){const p=idlePose(side,reduced?0:now);if(outcome)outcomePose(p,side,outcome.winner,now-outcome.start,reduced);groundPose(side,p);}}
 feedback.draw(now);raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
 return {setZone(id){if(!zoneById(id))id='street';backdrop.replaceChildren();backdrop.setAttribute('data-zone-background',id);drawBattleBackdrop(backdrop,id,training);setBackdrop(id);},hint(direction,charged){ring.setAttribute('cy',({up:108,center:173,down:255}[direction]??177));ring.setAttribute('opacity',direction&&!playing?.event?'.85':'0');ring.setAttribute('stroke',charged?'#d27460':'#e8c67e');},play(event){const visualEvent={...event,visualTraining:training,...(event.actor==='hero'&&event.kind==='attack'?{visualWeapon:heroWeapon}:{})};playing={event:visualEvent,start:performance.now()};return motionTiming(event).total;},reset(){playing=null;outcome=null;scene.style.transform='';fx.hide();feedback.reset();},equip(side,skin,weapon='basic',sex='male',extras=false,skip=false){if(side==='hero')heroWeapon=weapon;if(!skip)rigs[side].equip(skin,sex,weapon,extras);},dispose(){disposed=true;cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener('resize',syncCamera);climate.remove();scene.remove();},duration:DURATION};
}
return { createScene };

})();
modules.controllers=(()=>{
const { command, canUse, advanceCombo, startBattle, applyAction, chooseEnemyAction, patterns, labRules, zoneById, weakDirection, directionFactor, armorReduction, hitProbability, enemyById, swipeDirection } = modules.combat;
const { motionTiming, createCombatHaptics, FEEDBACK_LIFE } = modules.art;
const { createScene } = modules.battleart;
const { gearVisuals } = modules.economy;
const { currentHP, fighterFromProfile } = modules.profile;
function createBattleController({onState,onFinish}){
 const el=id=>document.getElementById(id);
 const itemButtons=[...document.querySelectorAll('[data-item]')];
 const itemNames={food:'Сухой паёк +15 HP',heal:'Аптечка +30 HP',power:'Стимулятор · 100% точность'};
 const clock=()=>Math.floor(performance.now());
 const haptics=createCombatHaptics();let shownHP=null,metrics=null,readyAt=0;
 const scene=createScene(el('arena'),{onImpact:e=>{shownHP=e.hp;haptics.play(e);render();}});
 let state=null,enemyTimer,finishTimer,gesture=null,busyUntil=0,bagOpen=false,loadingSince=null,legacyHeroArgs=null,legacyEnemyId=null,legacyHeroStarted=false,legacyEnemyStarted=false;
 function renderHaptics(){el('haptic-toggle').textContent='Вибрация: '+(haptics.enabled?'вкл':'выкл');el('haptic-toggle').setAttribute('aria-pressed',String(haptics.enabled));}
 el('haptic-toggle').addEventListener('click',()=>{haptics.toggle();renderHaptics();});renderHaptics();
 const arena=el('arena');
 const loadingNotice=document.createElement('div');loadingNotice.className='astra-loading-notice';loadingNotice.setAttribute('role','status');loadingNotice.hidden=true;arena.append(loadingNotice);
 function setBag(open){bagOpen=open;gesture=null;el('backpack-panel').hidden=!open;el('battle-stage').hidden=open;el('backpack-open').setAttribute('aria-expanded',String(open));if(state)render();}
 const arrows={up:'↑',center:'→',down:'↓'};
 function canAttack(){return loadingSince===null&&!!state&&!state.winner&&state.actor==='hero'&&clock()<state.deadline&&clock()>=Math.max(busyUntil,readyAt);}
 function render(){
 if(!state)return;
 for(const side of ['hero','enemy']){const f=state.fighters[side];el(side+'-hp').max=f.maxHp;const hp=shownHP?.[side]??f.hp;el(side+'-hp').value=hp;el(side+'-label').textContent=hp+' / '+f.maxHp+' HP · ATK '+f.attack+' · Защита '+Math.round(armorReduction(f)*100)+'%';}
 const waiting=state.actor==='hero'&&clock()<Math.max(busyUntil,readyAt);const preview=!state.winner&&state.actor==='hero'&&clock()>=busyUntil&&clock()<readyAt;
 el('status').textContent=state.winner?(clock()<busyUntil?'Завершающий удар':state.winner==='hero'?'Победа':'Поражение'):(waiting?(preview?'Приготовься':'Ответ противника'):state.actor==='hero'?'Твой ход':'Ход противника')+' · '+Math.max(0,Math.ceil((state.deadline-clock())/1000))+' с';el('weakness').dataset.preview=String(preview);
 if(loadingSince!==null)el('status').textContent='Подготовка арены';
 el('round').textContent='Ход '+state.turn;
 const cue=el('weakness');cue.hidden=true;cue.textContent='';scene.hint(null,false);
 el('combo').textContent='Комбо: '+(state.fighters.hero.combo.map(d=>arrows[d]).join(' ')||'—')+' · '+state.patterns.map(p=>p.sequence.map(d=>arrows[d]).join(' ')+' ×'+p.multiplier).join(' / ');
 if(bagOpen&&(state.winner||state.actor!=='hero'||clock()>=state.deadline)){setBag(false);return;}
 arena.dataset.ready=String(canAttack()&&!bagOpen);
 el('backpack-open').hidden=bagOpen;el('backpack-open').disabled=!canAttack();
 const f=state.fighters.hero;
 for(const b of itemButtons){const k=b.dataset.item;b.textContent=itemNames[k]+' · '+f.items[k];b.disabled=!canAttack()||!canUse(f,k);}
 el('effects').textContent=['hero','enemy'].map(side=>{const x=state.fighters[side];return (side==='hero'?'Герой: ':'Враг: ')+([x.power?'точность 100%' :'',x.guard?'щит '+x.guardLeft:''].filter(Boolean).join(', ')||'—');}).join(' | ');
 }
 function apply(a){
 if(!state||loadingSince!==null)return;const r=applyAction(state,a,clock());
 if(!r.ok)return;state=r.state;onState(state);
 const e={...r.events[0],enemyId:state.fighters.enemy.id},li=document.createElement('li');
 if(e.actor==='hero'){metrics.damage+=e.damage;if(e.combo)metrics.combos++;if(e.weakness&&e.hit)metrics.weak++;}else metrics.taken+=e.damage;
 li.textContent=(e.actor==='hero'?'Герой':'Противник')+': '+(e.kind==='prepare'?'готовит тяжёлый удар':e.kind==='timeout'?'пропуск':e.kind==='food'?'паёк +'+e.healing:e.kind==='heal'?'лечение +'+e.healing:e.kind==='power'?'усиление':e.kind==='guard'?'щит':e.blocked?'блок · 0 урона':!e.hit?'промах':(e.combo?(e.combo==='storm'?'КОМБО III · ':e.combo==='break'?'КОМБО II · ':'КОМБО I · '):'')+(e.chargedAttack?'ТЯЖЁЛЫЙ УДАР · ':'')+e.damage+' урона'+(e.armorReduction?' (броня −'+e.armorReduction+')':''));
 el('log').prepend(li);
 if(e.kind!=='timeout'){busyUntil=clock()+scene.play(e);}else shownHP=e.hp;
 readyAt=busyUntil+(!state.winner&&state.actor==='hero'&&e.enemyId==='reaper'?700:0);
 render();schedule();
 if(state.winner){const completed=state,t=motionTiming(e);finishTimer=setTimeout(()=>{if(state===completed){state=null;onFinish(completed,{...metrics});}},Math.max(0,busyUntil-clock())+Math.max(100,FEEDBACK_LIFE-(t.total-t.duration*t.contact)+80));}
 }
 function schedule(){clearTimeout(enemyTimer);if(!state||state.winner||state.actor!=='enemy')return;const id=state.id,turn=state.turn;enemyTimer=setTimeout(()=>{if(!state||state.id!==id||state.turn!==turn||state.actor!=='enemy'||state.winner)return;if(clock()>=state.deadline)apply(command(id,turn,'enemy','timeout'));else apply(chooseEnemyAction(state));},Math.max(0,busyUntil-clock())+modules.enemyai.delay(state));}
 function attack(dir){if(canAttack()&&!bagOpen)apply(command(state.id,state.turn,'hero','attack',dir));}
 const HORSEMAN_INTRO={"famine":["Голод","Земля больше не даёт жизни.","#d7ad65"],"death":["Смерть","Тишина поглощает всё.","#a8ccdf"],"war":["Война","Пепел и огонь вместо горизонта.","#e68e70"],"conquest":["Завоевание","Последняя воля мира.","#d4c0ef"]};let bossIntroTimer;function presentHorseman(id){clearTimeout(bossIntroTimer);const box=el('boss-intro'),d=HORSEMAN_INTRO[id];box.hidden=true;if(!d)return;box.style.setProperty('--boss-color',d[2]);box.querySelector('img').src=modules.graphic.artImage('boss_portrait_'+id);box.querySelector('strong').textContent=d[0];box.querySelector('p').textContent=d[1];void box.offsetWidth;box.hidden=false;bossIntroTimer=setTimeout(()=>{box.hidden=true;},1700);}
function start(profile){loadingSince=clock();arena.dataset.graphicsLoading='true';delete arena.dataset.graphicsWarning;loadingNotice.textContent='Подготовка арены…';loadingNotice.hidden=false;clearTimeout(enemyTimer);clearTimeout(finishTimer);gesture=null;busyUntil=0;readyAt=0;shownHP=null;metrics={damage:0,taken:0,combos:0,weak:0};state=null;setBag(false);scene.reset();const look=gearVisuals(profile);const foe=enemyById(profile.activeEnemy);if(!foe)throw Error('Missing enemy');const mode=window.Astra?.battleMode?.()||'legacy';legacyHeroArgs=[look.armor,look.weapon,look.sex,look.extras];legacyEnemyId=foe.id;legacyHeroStarted=mode==='legacy';legacyEnemyStarted=mode==='legacy'||mode==='hybrid'||!window.Astra?.hasOpponent?.(foe.id);scene.equip('hero',...legacyHeroArgs,!legacyHeroStarted);scene.setZone(profile.activeLocation);el('battle-location').textContent=zoneById(profile.activeLocation).name+' · Глава '+(['','I','II','III','IV','V'][modules.combat.enemyChapter(foe.id)]||'I');if(legacyEnemyStarted)scene.equip('enemy',foe.id);presentHorseman(foe.id);el('battle-hero-name').textContent=profile.name;el('enemy-name').textContent=foe.name.toUpperCase();el('enemy-level').textContent='Ур. '+foe.level;state=startBattle({id:profile.active,hero:fighterFromProfile(profile),enemy:foe.stats,now:clock(),turnMs:12000,patterns:modules.combat.patternsForEnemy(foe.id),enemyPolicy:foe.policy,rules:labRules});state.fighters.hero.hp=currentHP(profile);shownHP={hero:state.fighters.hero.hp,enemy:state.fighters.enemy.hp};el('log').replaceChildren();render();checkGraphics();}
 for(const b of itemButtons)b.addEventListener('click',()=>{if(bagOpen&&canAttack()&&canUse(state.fighters.hero,b.dataset.item)){setBag(false);apply(command(state.id,state.turn,'hero',b.dataset.item));}});
 el('backpack-open').addEventListener('click',()=>{if(canAttack()){setBag(true);}});
 el('backpack-close').addEventListener('click',()=>setBag(false));
 arena.addEventListener('pointerdown',e=>{if(!e.isPrimary||bagOpen||!canAttack())return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,battle:state.id,turn:state.turn};arena.setPointerCapture(e.pointerId);});
 arena.addEventListener('pointercancel',()=>gesture=null);
 arena.addEventListener('pointerup',e=>{const g=gesture;gesture=null;if(!state||!g||g.id!==e.pointerId||g.battle!==state.id||g.turn!==state.turn)return;const d=swipeDirection(e.clientX-g.x,e.clientY-g.y);if(d)attack(d);});
 function checkGraphics(){
  if(!state)return;
  const mode=window.Astra?.battleMode?.()||'legacy';
  if(mode==='legacy'&&!legacyHeroStarted){scene.equip('hero',...legacyHeroArgs);legacyHeroStarted=true;}
  if((mode==='legacy'||mode==='hybrid')&&!legacyEnemyStarted){scene.equip('enemy',legacyEnemyId);legacyEnemyStarted=true;}
  if(loadingSince===null)return;
  const spriteReady=side=>Array.from(arena.querySelectorAll('[data-battle-actor="'+side+'"]')).some(n=>n.dataset.spriteReady==='true'||n.dataset.actorEngine==='kontra-actor-5.0.0');
  const ready=mode==='3d'||(mode==='hybrid'&&spriteReady('enemy'))||(mode==='legacy'&&spriteReady('hero')&&spriteReady('enemy'));
  const timedOut=clock()-loadingSince>=22000;
  if(!ready&&!timedOut)return;
  // No combat command or timeout has run while waiting. Give the player the full original turn.
  state.deadline=clock()+state.turnMs;readyAt=clock()+(state.fighters.enemy.id==='reaper'?700:0);
  loadingSince=null;delete arena.dataset.graphicsLoading;loadingNotice.hidden=true;
  if(!ready){arena.dataset.graphicsWarning='true';loadingNotice.textContent='Часть графики не загрузилась';loadingNotice.hidden=false;}
  render();
 }
 setInterval(()=>{checkGraphics();if(state&&loadingSince===null&&!state.winner&&clock()>=state.deadline)apply(command(state.id,state.turn,state.actor,'timeout'));render();},100);
 return {start};
}





 function createTrainingController({isVisible,onStrike,getLook,getMastery,getAttack,onReward=()=>{}}){
  const host=document.getElementById('training-stage'),status=document.getElementById('training-hit'),scene=createScene(host),m=modules.mastery;
  const $=id=>document.getElementById(id), arrows={up:'↑',center:'→',down:'↓'}, romans=['I','II','III'];
  const select=$('weapon-test');for(const [id,d] of Object.entries(modules.weaponcatalog.catalog)){if(!modules.economy.ACTIVE_GEAR.some(k=>modules.economy.GEAR[k].slot==='weapon'&&modules.economy.GEAR[k].visual===id))continue;const option=document.createElement('option');option.value=id;option.textContent=d.label;select.append(option);}

  const b21Note=document.createElement('p');b21Note.className='b21-note';b21Note.textContent='B21.5.3 · тест анатомических профилей, трёх свайпов и хвата. Урон по манекену рассчитывается по атаке экипированного героя; выбор тестового оружия меняет только анимацию.';$('weapon-lab').append(b21Note);
  $('weapon-lab').hidden=!modules.activity.OVERDRIVE_DEV;
  let gesture=null,combo=[],busy=0,serial=0,lesson='crush',cursor=0,message='',wrong=false,appliedWeapon='equipped';
  function applyWeapon(){appliedWeapon=select.value;const look=getLook();scene.equip('hero',look.armor,select.value==='equipped'||!modules.activity.OVERDRIVE_DEV?look.weapon:select.value,look.sex,look.extras);}
  function drawLesson(){const progress=m.normalize(getMastery());$('mastery-total').textContent=m.ids.filter(id=>progress[id]===m.required).length+' / 3 освоено';const tabs=$('mastery-tabs');for(const button of tabs.children){const id=button.dataset.lesson,i=m.ids.indexOf(id);button.disabled=id!=='free'&&!m.available(progress,id);button.setAttribute('aria-pressed',String(lesson===id));button.querySelector('small').textContent=id==='free'?'Все комбо':progress[id]===m.required?'Освоено':button.disabled?'Закрыто':progress[id]+' / '+m.required;}
   const pattern=patterns.find(p=>p.id===lesson),steps=$('mastery-steps'),meter=$('mastery-meter');steps.replaceChildren();meter.hidden=!pattern;
   if(pattern){const i=m.ids.indexOf(lesson);$('mastery-info').textContent='Комбо '+romans[i]+' · ×'+pattern.multiplier+' на последнем ударе. '+(progress[lesson]===m.required?'Освоено. Можно повторять.':'Выполни комбинацию '+m.required+' раза.');meter.value=progress[lesson];for(const [n,d] of pattern.sequence.entries()){const cell=document.createElement('span');cell.textContent=arrows[d];cell.dataset.step=n<cursor?'done':n===cursor?'next':'pending';steps.append(cell);}}
   else $('mastery-info').textContent='Свободная практика: доступны все три комбинации. Прогресс уроков здесь не начисляется.';
   $('mastery-feedback').textContent=message;$('mastery-feedback').dataset.error=String(wrong);
  }
  function choose(id){if(!isVisible()||performance.now()<busy||(id!=='free'&&!m.available(m.normalize(getMastery()),id)))return;lesson=id;combo=[];cursor=0;message='';wrong=false;gesture=null;drawLesson();}
  for(const [i,id] of [...m.ids,'free'].entries()){const b=document.createElement('button');b.type='button';b.dataset.lesson=id;b.textContent=id==='free'?'Свободно':'Комбо '+romans[i];b.append(document.createElement('small'));b.addEventListener('click',()=>choose(id));$('mastery-tabs').append(b);}
  select.addEventListener('change',()=>{if(!isVisible()||performance.now()<busy){select.value=appliedWeapon;return;}gesture=null;combo=[];cursor=0;scene.reset();applyWeapon();drawLesson();});
  function reset(){gesture=null;combo=[];busy=0;serial=0;cursor=0;message='';wrong=false;const progress=m.normalize(getMastery());lesson=m.ids.find(id=>progress[id]<m.required)||'free';scene.reset();select.value='equipped';applyWeapon();scene.equip('enemy','sentinel');status.textContent='Проведи пальцем по сцене';drawLesson();}
  host.addEventListener('pointerdown',e=>{if(!isVisible()||!e.isPrimary||performance.now()<busy)return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY};host.setPointerCapture(e.pointerId);});
  host.addEventListener('pointercancel',()=>gesture=null);
  host.addEventListener('pointerup',e=>{
   const g=gesture;gesture=null;if(!g||g.id!==e.pointerId||!isVisible()||performance.now()<busy)return;const direction=swipeDirection(e.clientX-g.x,e.clientY-g.y);if(!direction)return;
   const before=m.normalize(getMastery()),drill=lesson==='free'?null:m.step(lesson,cursor,direction),next=drill?null:advanceCombo(combo,direction,patterns),match=drill?drill.match:next.match?.id??null;
   const r=onStrike(drill?.match??null);if(!r.ok)return;
   if(drill){cursor=drill.cursor;wrong=drill.wrong;message=wrong?'Неверное направление. Продолжи с подсвеченного шага.':match?(before[lesson]<m.required&&m.normalize(getMastery())[lesson]===m.required?'Комбо освоено! '+(lesson==='storm'?'Все уроки пройдены.':'Открыт следующий урок.'):'Комбо выполнено!'):'Верно. Следующий удар.';}else{combo=next.history;wrong=false;message=match?'Комбо выполнено!':'';}
   serial++;const multiplier=patterns.find(p=>p.id===match)?.multiplier??1;const damage=modules.combat.damage({attack:getAttack()},{armor:0},multiplier);const duration=scene.play({actor:'hero',target:'enemy',kind:'attack',direction,hit:true,combo:match,damage,hp:{hero:100,enemy:100}});busy=performance.now()+duration;
   status.textContent=(match?'КОМБО! · ':'')+'Удар '+serial+' · '+arrows[direction]+' · '+damage+' урона (манекен)';drawLesson();if(r.granted)onReward();
  });
  return {reset};
 }

return { createBattleController, createTrainingController };

})();
modules.inventory=(()=>{
const { gearImage } = modules.graphic;
const { svg, createRig } = modules.art;
const { CATALOG, GEAR } = modules.economy;
function bagGear(p){return p.owned.filter(id=>modules.economy.activeGear(id)&&p.equipment[GEAR[id].slot]!==id);}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function gearThumbnail(id,sex){
 const icon=el('span','menu-icon gear-icon'),img=el('img');img.alt='';img.src=gearImage(id,sex);icon.append(img);return icon;
}
function itemDetail(g){return 'Ур. '+g.level+' · '+(g.attack?'Атака +'+g.attack:g.armor?'Защита: −'+Math.round(modules.combat.armorReduction(g)*100)+'% урона':'Базовое');}
function supplyIcon(id){const host=el('span','tile-icon'),s=svg('svg',{viewBox:'0 0 64 64','aria-hidden':'true'},host);const rect=(x,y,w,h,fill,rx=3)=>svg('rect',{x,y,width:w,height:h,fill,rx,stroke:'#20231e','stroke-width':1.4},s);const path=(d,fill,stroke='#20231e')=>svg('path',{d,fill,stroke,'stroke-width':1.5,'stroke-linejoin':'round'},s);svg('ellipse',{cx:32,cy:56,rx:23,ry:4,fill:'#161914',opacity:.8},s);
 if(id==='heal'){rect(23,8,18,10,'#7f785f');rect(8,17,48,36,'#836448',5);rect(10,20,44,28,'#a47c51',3);rect(27,24,10,22,'#d7cdb5',0);rect(21,30,22,10,'#d7cdb5',0);}
 else if(id==='food'){rect(15,13,34,41,'#7e7959',5);rect(15,22,34,23,'#9b7950',1);svg('ellipse',{cx:32,cy:13,rx:17,ry:5,fill:'#b7b39d',stroke:'#393c32'},s);path('M25 29 L39 29 41 36 32 40 23 36Z','#c6bd91');}
 else if(id==='power'){path('M16 48 L11 53 9 51 15 44 34 15 41 21Z','#9a9d8d');path('M18 42 L36 14 46 21 28 49Z','#c3c4a8');path('M23 39 L37 19 42 23 28 44Z','#829c54');path('M32 13 L45 5 54 12 46 23Z','#898b77');}
 else{path('M32 6 L53 16 48 40 32 55 16 40 11 16Z','#737c73');path('M32 15 L43 21 39 38 32 46 25 38 21 21Z','#b4c5a1');}return host;}
let category='all',selected=null;
const {COSMETICS}=modules.expedition;
const hero2SlotArt={"head": "assets/ui/03cd8a73f9808a3d378f.svg", "hands": "assets/ui/9ef86ae19ce8f60f2c56.webp", "legs": "assets/ui/b177831ce566f2472862.webp", "feet": "assets/ui/087c54ea5a86dc746be4.webp"};
const heroIconPaths={"back": "<path d=\"M19 12H5m7-7-7 7 7 7\"/>", "chevron": "<path d=\"m9 6 6 6-6 6\"/>", "close": "<path d=\"m6 6 12 12M18 6 6 18\"/>", "energy": "<path d=\"m13 2-9 12h7l-1 8 10-12h-7z\"/>", "coin": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"6\"/><path d=\"M14.5 9.5a3.5 3.5 0 1 0 0 5\"/>", "weapon": "<path d=\"m3 3 6 2 11 11-4 4L5 9 3 3Zm12 12-5 5m8-8 4 4M3 21l5-5m9-9 4-4M15 5l4-2 2 4-5 5\"/>", "armor": "<path d=\"m12 3 8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3Z\"/><path d=\"m12 7 4 1.5V12c0 3-2 5-4 6-2-1-4-3-4-6V8.5L12 7Z\"/>", "accuracy": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 1v6m0 10v6M1 12h6m10 0h6\"/>", "bag": "<rect x=\"5\" y=\"6\" width=\"14\" height=\"16\" rx=\"3\"/><path d=\"M9 6V4a3 3 0 0 1 6 0v2M5 10h14M9 15h6v4H9zM3 11v7m18-7v7\"/>", "all": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/>", "aid": "<rect x=\"3\" y=\"7\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M8 7V4h8v3m-4 3v8m-4-4h8\"/>", "history": "<path d=\"M4 3h13a3 3 0 0 1 3 3v15H7a3 3 0 0 1-3-3V3Zm0 15a3 3 0 0 1 3-3h13M8 7h8m-8 4h6\"/>", "settings": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"m10 2 4 0 1 3 2 1 3-1 2 4-2 2v2l2 2-2 4-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-4 2-2v-2L2 9l2-4 3 1 2-1z\"/>", "heart": "<path d=\"M20.8 8.6c0 4.5-8.8 10-8.8 10S3.2 13.1 3.2 8.6A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.8 1.9Z\"/>"};
function heroIcon(name){const node=svg('svg',{class:'hero-icon',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});node.innerHTML=heroIconPaths[name]||heroIconPaths.all;return node;}
let heroItemArtSerial=0;
function heroSupplyArt(id){
 const host=el('span','tile-icon'),node=svg('svg',{viewBox:'0 0 64 64','aria-hidden':'true'},host),uid='heroItem'+(++heroItemArtSerial),g=n=>'url(#'+uid+n+')';
 const defs=`<defs><linearGradient id="${uid}metal" x2="1" y2=".7"><stop stop-color="#b3bab7"/><stop offset=".26" stop-color="#7e8989"/><stop offset=".67" stop-color="#394649"/><stop offset="1" stop-color="#6c7b7b"/></linearGradient><linearGradient id="${uid}cloth" x2=".8" y2="1"><stop stop-color="#999179"/><stop offset=".4" stop-color="#66604e"/><stop offset="1" stop-color="#38382f"/></linearGradient><linearGradient id="${uid}red" x2=".85" y2="1"><stop stop-color="#a67765"/><stop offset=".42" stop-color="#784d43"/><stop offset="1" stop-color="#402e2c"/></linearGradient><linearGradient id="${uid}glass" x2="1" y2=".3"><stop stop-color="#c6d6c6"/><stop offset=".4" stop-color="#779a8b"/><stop offset="1" stop-color="#385951"/></linearGradient></defs>`;
 let art='';
 if(id==='heal')art=`<path d="M23 18v-6q0-5 5-5h10q5 0 5 5v6" fill="none" stroke="#877f69" stroke-width="5"/><path d="m9 20 9-5 35 1 4 5-1 32-8 5-37-4-4-6z" fill="${g('cloth')}" stroke="#272c2b" stroke-width="1.7"/><rect x="11" y="21" width="40" height="32" rx="6" fill="${g('red')}" stroke="#2d302c" stroke-width="2"/><rect x="14" y="24" width="34" height="26" rx="4" fill="none" stroke="#c2a28b" stroke-width=".8" stroke-dasharray="2 2"/><path d="M27 27h8v8h8v7h-8v8h-8v-8h-8v-7h8z" fill="#d8d0b8" stroke="#51473a" stroke-width=".7"/><path d="m12 20 39-2m-5 35 7-5M14 22l1 5m31-3 3 2" stroke="#c4b099" opacity=".55"/>`;
 else if(id==='food')art=`<path d="m10 22 17-11 30 9-3 31-20 8-24-9z" fill="${g('cloth')}" stroke="#282d2c" stroke-width="1.6"/><path d="m10 22 24 8 23-10-30-9z" fill="#a19b83" stroke="#5d6256"/><path d="m34 30 23-10-3 31-20 8z" fill="#575447" stroke="#363e3b"/><path d="m13 26 19 6-1 20-18-6z" fill="#9d9071" stroke="#4c5145" stroke-width="1"/><path d="m17 30 11 4m-11 1 11 4m-12 5 12 4" stroke="#575341" stroke-width="1.6"/><path d="m12 48 20 7m5-24 17-8m-17 30 15-6" stroke="#b2a68a" opacity=".65"/><path d="m28 12 2 4 11 3 8-1" fill="none" stroke="#6a6b60"/>`;
 else if(id==='power')art=`<g transform="rotate(35 32 32)"><path d="M29 52h5v9h-5z" fill="${g('metal')}" stroke="#293a3b"/><path d="M25 14h13l2 5v30l-5 5h-8l-5-5V19z" fill="${g('metal')}" stroke="#243334" stroke-width="1.4"/><rect x="25" y="22" width="12" height="25" rx="2" fill="${g('glass')}" stroke="#213e3d"/><path d="M28 25v18m6-17v17" stroke="#c2d7c6" opacity=".6"/><path d="M24 7h15v9H24z" fill="#7b857d" stroke="#273431"/><path d="M21 5h21v4H21z" fill="${g('metal')}" stroke="#293433"/><path d="M29 30h5m-2.5-2.5v5" stroke="#e3e1cd" stroke-width="1.6"/><path d="M24 47h14m-13-28h12" stroke="#b1b8ae"/></g>`;
 else art=`<path d="m32 5 22 10-4 23-18 20-18-20-4-23z" fill="${g('metal')}" stroke="#263b3d" stroke-width="2"/><path d="m32 12 15 7-3 17-12 14-12-14-3-17z" fill="${g('glass')}" stroke="#71928c" stroke-width="1.5"/><path d="M32 17v27M22 24l10-7 10 7" fill="none" stroke="#d3e2ce" opacity=".6"/>`;
 node.innerHTML=defs+'<ellipse cx="32" cy="58" rx="24" ry="4" fill="#000" opacity=".23"/>'+art;return host;
}
function renderHeroInventory(p,ui){
 const {slots,bag,consumables,count,onEquip,onUnequip,onUse,onDispose,onBag,filters,inspector,statPanel,stats}=ui;
 const ids=bagGear(p),supplies=['food','heal','power','guard'].filter(id=>p.items[id]>0);
 const gearValue=g=>g.attack||g.armor||0;
 const gearEffect=g=>g.slot==='weapon'||g.slot==='accessory'?'Атака +'+g.attack:g.armor?'Защита +'+g.armor+'%':'Без боевого бонуса';
 const upgrade=id=>{const g=GEAR[id],old=GEAR[p.equipment[g.slot]];return gearValue(g)-(old?gearValue(old):0);};
 const canEquip=id=>DEVELOPER_BUILD||p.level>=GEAR[id].level;
 if(selected?.kind==='gear'&&!p.owned.includes(selected.id))selected=null;
 if(selected?.kind==='supply'&&!supplies.includes(selected.id))selected=null;
 if(selected?.kind==='cosmetic'&&!p.cosmetics.includes(selected.id))selected=null;
 function rerender(){renderHeroInventory(p,ui);}
 function select(kind,id){selected={kind,id};rerender();}
 function setFilter(key,showWorn=false){category=key;selected=showWorn&&p.equipment[key]?{kind:'gear',id:p.equipment[key]}:null;if(!selected)onBag();rerender();}
 const liveSlots=modules.economy.EQUIP_SLOTS;
 const layouts=[['head','Голова'],['weapon','Оружие'],['armor','Торс'],['legs','Ноги'],['hands','Руки'],['backpack','Спина'],['feet','Обувь'],['accessory','Аксессуар']];
 slots.replaceChildren(...layouts.map(([slot,label])=>{const live=liveSlots.includes(slot),id=live?p.equipment[slot]:null,g=GEAR[id],b=el('button','worn-card');b.type='button';b.dataset.slot=slot;
 b.setAttribute('aria-label',label+': '+(live?(g?.name||'пусто'):'слот в разработке'));
 const art=g?gearThumbnail(id,p.sex):el('span','empty-gear-icon');
 if(!g){if(hero2SlotArt[slot]){const img=el('img');img.src=hero2SlotArt[slot];img.alt='';art.append(img);}else art.append(heroIcon(slot==='backpack'?'bag':slot==='accessory'?'coin':slot));}
 const info=el('div','worn-info');info.append(el('span','slot-label',label));b.append(art,info);
 if(live){b.title=g?g.name+' · '+gearEffect(g):'Не надето';if(ids.some(i=>GEAR[i].slot===slot&&canEquip(i)&&upgrade(i)>0)){const dot=el('span','better-dot');dot.title='Есть доступное улучшение';b.append(dot);b.setAttribute('aria-label',b.getAttribute('aria-label')+'. Есть улучшение');}b.onclick=()=>setFilter(slot,true);}
 else{b.disabled=true;b.classList.add('reserve-slot');b.title='Слот в разработке';info.append(el('small','reserve-label','Резерв'));}return b;}));
 count.textContent=(ids.length+supplies.reduce((n,id)=>n+p.items[id],0))+' предм.';
 filters.replaceChildren(...[['all','Все','all'],['weapon','Оружие','weapon'],['armor','Броня','armor'],['supply','Расходники','aid'],['cosmetic','Аксессуары','coin']].map(([key,label,ic])=>{const b=el('button','');b.type='button';b.append(heroIcon(ic),el('span','filter-label',key==='supply'?'Припасы':key==='cosmetic'?'Аксес.':label));b.setAttribute('aria-label',label);b.title=label;b.setAttribute('aria-pressed',String(category===key));b.onclick=()=>{category=key;selected=null;rerender();};return b;}));
 bag.replaceChildren();consumables.replaceChildren();consumables.hidden=true;
 function itemData(kind,id){return kind==='gear'?GEAR[id]:kind==='supply'?CATALOG[id]:{name:COSMETICS[id]};}
 function itemArt(kind,id){if(kind==='gear')return gearThumbnail(id,p.sex);if(kind==='supply')return heroSupplyArt(id);const h=el('span','tile-icon');const a=heroIcon(id==='streetMask'?'armor':id==='dustCape'?'bag':'coin');a.style.width='48px';a.style.height='48px';h.append(a);return h;}
 function row(kind,id){const gear=kind==='gear',g=itemData(kind,id),r=el('div','hero-item');r.dataset.selected=String(selected?.kind===kind&&selected?.id===id);const open=el('button','item-open');open.type='button';open.dataset[gear?'bagItem':kind==='supply'?'supplyItem':'cosmeticItem']=id;open.setAttribute('aria-label','Выбрать: '+g.name);open.setAttribute('aria-pressed',r.dataset.selected);const copy=el('div','item-copy');copy.append(el('b','',g.name),el('small','',gear?gearEffect(g):kind==='supply'?'×'+p.items[id]:'Аксессуар'));open.append(itemArt(kind,id),copy);if(gear&&upgrade(id)>0&&canEquip(id)){const dot=el('span','better-dot');dot.title='Есть улучшение';open.append(dot);}open.onclick=()=>select(kind,id);r.append(open);return r;}
 if(category==='all'||modules.economy.EQUIP_SLOTS.includes(category)||category==='cosmetic')for(const id of ids.filter(id=>category==='all'||GEAR[id].slot===category||(category==='armor'&&['armor','head','hands','legs','feet','backpack'].includes(GEAR[id].slot))||(category==='cosmetic'&&GEAR[id].slot==='accessory')))bag.append(row('gear',id));
 if(['all','supply'].includes(category))for(const id of supplies)bag.append(row('supply',id));
 // Legacy cosmetic collection is archived in save until new assets arrive.
 if(!bag.childElementCount)bag.append(el('p','bag-empty','В этом разделе пока пусто.'));
 statPanel.replaceChildren(...[['Атака',stats.attack,'weapon'],['Защита',Math.round(modules.combat.armorReduction(stats)*100)+'%','armor'],['Точность',Math.round(stats.hitChance*100)+'%','accuracy']].map(([label,v,ic])=>{const r=el('div','fitting-stat'),copy=el('div','stat-copy');copy.append(el('span','',label),el('b','',String(v)));r.append(heroIcon(ic),copy);return r;}));
 if(!selected){if(inspector.open)inspector.close();inspector.replaceChildren();return;}if(!inspector.open)inspector.showModal();
 const {id,kind}=selected,gear=kind==='gear',g=itemData(kind,id),worn=gear&&p.equipment[g.slot]===id;const top=el('div','inspect-top'),title=el('div','inspect-title'),close=el('button','inspect-close');close.type='button';close.setAttribute('aria-label','Закрыть описание');close.append(heroIcon('close'));close.onclick=()=>{selected=null;rerender();};title.append(el('b','',g.name),el('small','',gear?({weapon:'Оружие',armor:'Торс',head:'Голова',hands:'Руки',legs:'Ноги',feet:'Обувь',backpack:'Спина',accessory:'Аксессуар'}[g.slot])+(worn?' · Надето':''):kind==='cosmetic'?'Аксессуар':'Расходник'));top.append(itemArt(kind,id),title,close);inspector.replaceChildren(top);
 if(gear){inspector.append(el('p','',gearEffect(g)+' · Уровень '+g.level));if(g.description)inspector.append(el('p','',g.description));if(!worn&&g.slot!=='backpack'){const delta=upgrade(id);inspector.append(el('p','compare-gear','При замене: '+(delta>0?'+':'')+delta+(['weapon','accessory'].includes(g.slot)?' к атаке':' п. п. защиты предмета')));}
 const action=el('button','inspect-action',worn?'Снять':canEquip(id)?'Надеть':'Требуется уровень '+g.level);action.type='button';action.disabled=!worn&&!canEquip(id);action.dataset[worn?'unequip':'equip']=worn?g.slot:id;action.onclick=()=>{selected=null;worn?onUnequip(g.slot,id):onEquip(id);};inspector.append(action);}
 else if(kind==='cosmetic'){inspector.append(el('p','','Коллекционный предмет. Пока не влияет на характеристики.'));}
 else{inspector.append(el('p','',g.description+' · В наличии: '+p.items[id]));if(['food','heal'].includes(id)){const action=el('button','inspect-action','Использовать');action.type='button';action.disabled=p.hp>=p.maxHp;action.dataset.heal=id;action.onclick=()=>{selected=null;onUse(id);};inspector.append(action);}else inspector.append(el('p','','Используется в бою.'));}
 const protectedItem=worn||(gear&&['basicBlade','lightArmor'].includes(id));
 if(protectedItem){inspector.append(el('p','bag-notice',worn?'Сними предмет перед продажей или удалением.':'Стартовый комплект защищён от удаления.'));}
 else {const price=modules.profile.resalePrice(kind,id),actions=el('div','inspect-actions');
 const sell=el('button','sell-action','Продать · '+price+' CR'),drop=el('button','discard-action','Выбросить');sell.type=drop.type='button';sell.disabled=price===0||!!p.active;drop.disabled=!!p.active;
 const act=sale=>{const amount=kind==='supply'?' (1 шт.)':'';if(!confirm((sale?'Продать «':'Выбросить «')+g.name+'»'+amount+(sale?' за '+price+' CR?':'? Вернуть предмет нельзя.')))return;selected=null;onDispose(kind,id,sale);};
 sell.onclick=()=>act(true);drop.onclick=()=>act(false);actions.append(sell,drop);inspector.append(actions);}
}
return { bagGear, gearThumbnail, renderHeroInventory, supplyIcon, heroSupplyArt, clearSelection(){selected=null;}, resetSelection(){selected=null;category='all';} };

})();
modules.app=(()=>{
const { artImage, applyTheme } = modules.graphic;
const { visualPorts } = modules.visualports;
const { progressInfo, BESTIARY, zoneById, zonesForEnemy, enemyById, enemyUnlocked } = modules.combat;
const { svg, createRig, idlePose } = modules.art;
const { CATALOG, GEAR, SHOP_CATEGORIES, gearVisuals } = modules.economy;
const { OVERDRIVE_DEV, ENERGY_MAX, ENERGY_COST, ENERGY_INTERVAL, OVERDRIVE_COOLDOWN, refreshActivity, bonusActive, grantAvailable } = modules.activity;
const { COSMETICS, GHETTO_SITES } = modules.expedition;
const { validCharacterName, loadProfile, saveProfile, buy, buyGear, equipGear, unequipGear, changeIdentity, RECOVERY, recoverHP, recoverEnergy, eat, healOutside, rest, beginExpedition, exploreExpedition, leaveExpedition, encounterBlockReason, beginEncounter, currentStats, currentHP, practice, syncEncounter } = modules.profile;
const { gearThumbnail, renderHeroInventory, supplyIcon, heroSupplyArt } = modules.inventory;
const { nextScreen } = modules.navigation;
const { createBattleController, createTrainingController } = modules.controllers;
const $=id=>document.getElementById(id);
const storage={getItem:k=>(DEVELOPER_BUILD?localStorage.getItem(k+'.b11dev'):null)??localStorage.getItem(k+'.g6')??localStorage.getItem(k+'.g5')??localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k+(DEVELOPER_BUILD?'.b11dev':'.g6'),v)};
const loaded=loadProfile(storage);
let profile=loaded.profile,screen=profile.characterCreated?'hub':'create',battleStartItems=null,battleStartLevel=1,battleSource='arena',battleZone='street',selectedEnemy=BESTIARY[0].id,storageWarning=loaded.warning;
let arenaChapter=1;
let rewardToastTimer=0;
function showRewardToast(){const toast=$('reward-toast');if(!toast)return;toast.classList.remove('show');void toast.offsetWidth;toast.classList.add('show');clearTimeout(rewardToastTimer);rewardToastTimer=setTimeout(()=>toast.classList.remove('show'),2450);}

const previewSvg=svg('svg',{viewBox:'0 0 180 252',role:'img','aria-label':'Экипированный герой'},$('hero-preview'));
svg('ellipse',{cx:86,cy:231,rx:41,ry:7,fill:'#161a14',opacity:.8},previewSvg);
const previewRig=createRig(previewSvg,'outlaw');previewRig.pose({...idlePose('hero'),x:85,y:231,frontArm:-22,frontFore:-48,weapon:65});
const heroArt=visualPorts.mountProfile($('hero-preview'));applyTheme();
const p01Quick=document.createElement('button');p01Quick.id='p01-equip-set';p01Quick.type='button';p01Quick.className='primary';p01Quick.textContent='DEV · Надеть комплект «Выживший»';p01Quick.hidden=!DEVELOPER_BUILD;$('equipment-landing').prepend(p01Quick);p01Quick.onclick=()=>{if(!DEVELOPER_BUILD||profile.active)return;let p=profile;for(const id of Object.values(modules.economy.R10_SET)){if(!p.owned.includes(id)){const r=buyGear(p,id);if(!r.ok){$('equipment-message').textContent=r.reason;return;}p=r.profile;}const e=equipGear(p,id);if(!e.ok){$('equipment-message').textContent=e.reason;return;}p=e.profile;}if(update({ok:true,profile:p},'equipment-message')){show('hub');show('profile');}};
$('portrait-view').addEventListener('click',()=>{const host=$('hero-preview'),full=host.dataset.camera==='portrait';host.dataset.camera=full?'full':'portrait';$('portrait-view').textContent=full?'Крупный план':'Весь рост';$('portrait-view').setAttribute('aria-pressed',String(full));window.dispatchEvent(new Event('resize'));});
function setHeroTab(tab,refresh=true){const bag=tab==='bag';$('hero-screen').dataset.heroTab=tab;$('hero-equip-panel').hidden=bag;$('hero-bag-panel').hidden=!bag;$('hero2-equip-jump').setAttribute('aria-pressed',String(!bag));$('hero2-bag-jump').setAttribute('aria-pressed',String(bag));if(refresh){modules.inventory.clearSelection();$('inventory-message').textContent='';renderShell();window.scrollTo(0,0);}if(!bag)window.dispatchEvent(new Event('resize'));}
$('hero2-equip-jump').onclick=()=>setHeroTab('equip');$('hero2-bag-jump').onclick=()=>setHeroTab('bag');
$('item-inspector').addEventListener('cancel',e=>{e.preventDefault();modules.inventory.clearSelection();renderShell();});
$('item-inspector').addEventListener('click',e=>{if(e.target!==$('item-inspector'))return;const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){modules.inventory.clearSelection();renderShell();}});
let previewKey='',shopCategory='food',equipmentCategory='weapon',settingsOrigin='profile';
function renderScreen(){const hud=['hub','profile','arena','chapters','shop','equipment','recovery','history','settings'].includes(screen);$('game-hud').hidden=!hud;$('hud-settings').hidden=screen==='settings';document.body.dataset.hud=hud?'on':'off';document.body.dataset.view=screen;for(const e of document.querySelectorAll('[data-screen]'))e.hidden=e.dataset.screen!==screen;$('profile-bar').hidden=screen==='create';document.querySelector('.activity-bar').hidden=screen==='create';$('home-dock').hidden=['create','hub','battle'].includes(screen);}
function renderCharacterChoice(){for(const label of document.querySelectorAll('.character-option'))label.classList.toggle('selected',label.querySelector('input').checked);}
function setupCharacterCreation(){
 for(const sex of ['male','female']){const host=$('choose-'+sex);for(const n of ['head','neck','torso','upper_arms','forearms','hands','legs','feet'])svg('image',{href:artImage('r7_'+sex+'_'+n),x:5,y:4,width:160,height:230,preserveAspectRatio:'xMidYMid meet'},host);}
 const hasProgress=profile.sequence>0||profile.wins>0||profile.losses>0||profile.xp>0||profile.credits!==100;
 $('character-name').value=hasProgress&&validCharacterName(profile.name)?profile.name:'';
 if(hasProgress){$('create-heading').textContent='Выбери внешность';$('create-description').textContent='Твой прежний прогресс, предметы и история боёв сохранятся.';$('create-confirm').textContent='СОХРАНИТЬ ПЕРСОНАЖА';}
 for(const el of document.querySelectorAll('input[name=sex]'))el.addEventListener('change',renderCharacterChoice);
 renderCharacterChoice();
 $('character-form').addEventListener('submit',e=>{e.preventDefault();if(screen!=='create'||profile.characterCreated)return;const name=$('character-name').value.trim(),sex=document.querySelector('input[name=sex]:checked')?.value;if(!validCharacterName(name)||!['male','female'].includes(sex)){$('create-error').hidden=false;$('create-error').textContent='Укажи имя от 2 до 24 символов без управляющих символов.';return;}const pristine=!hasProgress&&profile.owned.length===2&&profile.owned.includes('basicBlade')&&profile.owned.includes('lightArmor')&&Object.values(profile.equipment).every(id=>id==null||id==='basicBlade'||id==='lightArmor');profile={...profile,name,sex,characterCreated:true,...(pristine?{owned:[],equipment:Object.fromEntries(modules.economy.EQUIP_SLOTS.map(slot=>[slot,null]))}:{})};persist();show('hub');});
}

function persist(){if(!saveProfile(storage,profile))storageWarning='Локальное сохранение недоступно. Прогресс может потеряться при закрытии.';const e=$('save-warning');e.hidden=!storageWarning;e.textContent=storageWarning;}
function show(target){if(!DEVELOPER_BUILD&&target==='story'&&(!chapterStatus(profile,arenaChapter===2?2:1).complete||(screen==='chapters'&&campaignStatus(profile,arenaChapter===2?3:2).locked)))return false;const next=nextScreen(screen,target);if(next===screen&&target!==screen)return false;if(next==='settings'&&screen!=='settings')settingsOrigin=screen;screen=next;if(screen==='arena'){if(arenaChapter>1&&campaignStatus(profile,arenaChapter).locked)arenaChapter=1;if(modules.combat.enemyChapter(selectedEnemy)!==arenaChapter)selectedEnemy=BESTIARY.find(e=>modules.combat.enemyChapter(e.id)===arenaChapter).id;}if(screen==='equipment')equipmentOpen=false;if(screen==='profile'){modules.inventory.resetSelection();setHeroTab('equip',false);$('hero-preview').dataset.camera='full';$('portrait-view').textContent='Крупный план';$('portrait-view').setAttribute('aria-pressed','true');}renderScreen();if(screen==='settings'){$('edit-name').value=profile.name;$('edit-sex').value=profile.sex;$('settings-message').textContent='';}if(screen==='training')training.reset();renderShell();window.scrollTo(0,0);return true;}
function update(r,messageId){if(!r.ok){if(messageId)$(messageId).textContent=r.reason;return false;}profile=r.profile;persist();renderShell();return true;}
function rowItem(id,mode){const item=CATALOG[id],wrap=document.createElement('div');wrap.className='item-row';const icon=heroSupplyArt(id);icon.classList.add('menu-icon','supply-art');const desc=document.createElement('div'),name=document.createElement('b'),detail=document.createElement('small');name.textContent=item.name;detail.textContent=item.description+' · В запасе: '+profile.items[id];desc.append(name,detail);wrap.append(icon,desc);
 if(mode==='shop'||['heal','food'].includes(id)){const b=document.createElement('button');b.textContent=mode==='shop'?item.price+' CR':id==='food'?'Съесть':'Лечиться';b.dataset[mode==='shop'?'buy':'heal']=id;b.disabled=mode==='shop'?profile.credits<item.price:profile.items[id]===0||profile.hp>=profile.maxHp;b.addEventListener('click',()=>{const ok=update(mode==='shop'?buy(profile,id):id==='food'?eat(profile):healOutside(profile),mode==='shop'?'shop-message':'inventory-message');if(ok)$(mode==='shop'?'shop-message':'inventory-message').textContent=mode==='shop'?'Куплено: '+item.name:'Здоровье восстановлено.';});wrap.append(b);}
 return wrap;
}
function gearRow(id,mode){
 const g=GEAR[id],wrap=document.createElement('div');wrap.className='item-row';
 const icon=gearThumbnail(id,profile.sex);
 const desc=document.createElement('div'),name=document.createElement('b'),detail=document.createElement('small');name.textContent=g.name;detail.textContent='Ур. '+g.level+' · '+(g.attack?'Атака +'+g.attack:g.armor?'Защита: −'+Math.round(modules.combat.armorReduction(g)*100)+'% урона':'Базовое снаряжение');desc.append(name,detail);wrap.append(icon,desc);
 const b=document.createElement('button'),owned=profile.owned.includes(id),equipped=profile.equipment[g.slot]===id;
 if(mode==='shop'){b.textContent=owned?'Куплено':profile.level<g.level?'Ур. '+g.level:g.price+' CR';b.dataset.buyGear=id;b.disabled=owned||profile.level<g.level||profile.credits<g.price;}
 else {b.textContent=equipped?'Снять':'Надеть';b.dataset.equip=id;}
 b.addEventListener('click',()=>{const msg=mode==='shop'?'equipment-message':'inventory-message';if(update(mode==='shop'?buyGear(profile,id):equipped?unequipGear(profile,g.slot):equipGear(profile,id),msg))$(msg).textContent=(mode==='shop'?'Куплено: ':equipped?'Снято: ':'Надето: ')+g.name;});wrap.append(b);return wrap;
}
const ENEMY_LORE=Object.freeze({"sentinel":"Когда над городом открылся разлом, некоторые жители перестали узнавать близких. Искажённый — один из первых, кто утратил человеческую волю.","raider":"Хищник приспособился к пустым улицам: его тело стало низким, а передние лапы — длинными. Он охотится среди развалин, где ещё остались живые.","bulwark":"Порождение Искажения, покрытое плотными пластинами. Медленно перемещается по разрушенным кварталам и становится непреодолимой преградой для выживших.","reaper":"Возникает там, где пространство потеряло устойчивость. Вокруг него зависают обломки, а сам он словно не подчиняется тяжести.","scavenger":"Одичавший зверь, изменённый аномалией. Обходит опустевшие районы в поисках пищи и загоняет добычу в узкие переулки.","stalker":"Некогда выживший, теперь скрывает лицо под противогазом. Бесшумно следует за путниками, вооружён металлическими когтями.","carapace":"Плотные костяные пластины превратили его в живой панцирь. Занимает проходы, которые раньше служили безопасными маршрутами.","ravager":"Длинные конечности и заострённые выросты — результат необычайно быстрой мутации. Бродит по заброшенным промышленным зонам.","hollow":"В его теле разрослась чуждая ткань, похожая на щупальца. От прежней личности почти ничего не осталось.","abomination":"Носитель янтарных наростов, в которых пульсирует энергия разлома. Его появление заставляет выживших покидать целые кварталы.","nightmare":"Зверь из глубины заражённых районов. Его появление сопровождает странный шум, который разведчики слышат задолго до встречи.","herald":"Культист, первым услышавший зов из разлома. Он считает гибель старого мира началом нового и предвещает приход четырёх всадников.","starved":"Житель северных окраин, потерявший волю после гибели урожая. Бродит по полям, где уже нечего собирать.","carrionmaw":"Истощённый хищник с костяным гребнем и непропорционально длинными лапами. После гибели урожая начал охотиться на всё, что движется.","grainhound":"Гигантский червь, порождённый Голодом. Выползает из иссохшей земли и поглощает остатки живого, оставляя за собой бесплодную почву.","huskwalker":"Тяжёлое порождение Голода, покрытое янтарными вздутиями. В его теле накапливается энергия истощённых земель; он бродит возле исчезнувших запасов.","locust":"Многоногое хитиновое существо с янтарными коконами на спине. Его колонии распространяются через хранилища и уничтожают остатки припасов.","withered":"Истощённый жнец Голода. Собирает остатки зерна и всё, что ещё может насытить Великое Голодание; вооружён ржавым крюком.","soulleech":"Крылатый вампирический демон Голода. Высасывает жизненные силы из живых, оставляя лишь измождённые тени. Быстр, неуловим и вечно голоден.","faminekeeper":"Демон, охраняющий пустые зернохранилища. Подчиняется всаднику и не позволяет выжившим вернуть остатки запасов.","dustwalker":"Существо, которое стало частью пыльных бурь. Его силуэт появляется на дороге, когда ветер скрывает горизонт.","emptypriest":"Служитель Голода, проповедующий отказ от пищи и жизни. Собирает последователей среди опустевших поселений.","hungerknight":"Тяжеловооружённый страж всадника. Его доспехи напоминают сухую кору, а путь к нему усеян следами погибшего урожая.","famine":"Первый всадник, пришедший вслед за Предвестником. Несёт истощение земли и исчезновение запасов; весы стали символом его власти над жизнью.","mourner":"Тень жителя безмолвного города. Бродит по улицам, на которых остановились часы.","gravehound":"Гончая некрополя, способная находить живых в густом тумане. Охраняет дороги к мёртвым кварталам.","ossuary":"Ожившая костяная оболочка в старых доспехах. Стоит на страже входа в некрополь.","veil":"Парящий дух, появляющийся среди пустых домов. Его голос напоминает далёкий плач.","gravekeeper":"Страж праха, не покидающий последний рубеж некрополя. Хранит память о тех, кто исчез в тумане.","mistwalker":"Силуэт, странствующий между пустыми городами. Вместе с ним по улицам стелется холодный туман.","bonegnawer":"Некропольное существо, собранное из костяных пластин. Скрывается под обломками старых строений.","cryptguard":"Оживший хранитель склепов. Доспехи и обломки надгробий стали частью его тела.","ashenveil":"Неупокоенная тень, возникающая среди серого пепла. Её форма меняется при движении.","bellkeeper":"Служитель некрополя, чей звон возвещает приход Смерти. Звук разносится над безлюдными улицами.","deathknight":"Рыцарь из свиты второго всадника. Сохранил древние доспехи, но уже не принадлежит миру живых.","death":"Второй всадник. Где он проходит, затихают города и останавливаются часы. Его коса — символ окончательного покоя.","deserter":"Бывший солдат, подчинённый силе Войны. Бродит по разрушенным укреплениям в поисках нового сражения.","warhound":"Охотник из пылающих руин. Его панцирь покрыт раскалёнными пластинами, а огненная грива видна сквозь дым задолго до появления зверя.","ironrecruit":"Закованный в сталь воин первых рядов армии Войны. Длинное копьё и потемневшие доспехи напоминают о его прежней службе.","firebrand":"Крылатая охотница Войны. Огненные прожилки в перепончатых крыльях освещают её путь среди дыма и пепла.","trenchstalker":"Бывший рейдер, переживший огненные бури Мёртвого арсенала. Носит самодельное огненное оружие и прячется среди обгоревших укреплений.","shrapnel":"Демон, чьи доспехи срослись с осколками металла из разрушенных укреплений. Раскалённые лезвия на его руках напоминают об оружии, оставшемся на полях сражений.","siegebeast":"Осадный демон, выкованный в огне Мёртвого арсенала. Его огромный молот предназначен для разрушения ворот и укреплений.","bloodmarshal":"Каратель легиона Войны. Носит маску под алым капюшоном и управляет тяжёлым крюком на цепи, напоминая армии о цене неповиновения.","ironlegion":"Тяжёлый штурмовик Войны. Закован в раскалённую броню; его секира стала символом дисциплины демонического легиона.","warbrute":"Одержимый яростью боец Войны. Тяжёлые цепи и раскалённые наручи сдерживают силу, которая превращает каждый его шаг в угрозу.","warstandard":"Знаменосец, за которым движутся демонические легионы. Его знамя видно даже сквозь дым.","war":"Третий всадник. Превращает руины мира в бесконечное поле сражения; его появление сопровождают пепел и огонь.","thrall":"Порабощённый житель захваченных земель. Его цепи и маска служат знаком утраченной свободы.","crownfang":"Бронированная гончая охраняет подступы к цитадели. Золотые пластины и герб на попоне выдают её принадлежность гарнизону.","oathkeeper":"Рыцарь связал себя клятвой последнему всаднику. Его меч и щит несут единую печать подчинения.","echo":"Покорительница обращает чужие мысли в послушное эхо приказов всадника. За её спокойным обликом скрывается аномальная воля.","chainwalker":"Цепник патрулирует дороги между захваченными поселениями. Крюк и цепи стали его отличительным знаком.","dominion":"Закованный в тяжёлые доспехи надзиратель. Щит с печатью короны и булава напоминают о неумолимости нового порядка.","crownshade":"Культист отказался от собственной воли ради служения короне. Фиолетовые сферы вокруг его рук отражают силу аномалии.","voidhound":"Аномальный зверь, покрытый фиолетовыми кристаллами. Он охотится на тех, кто пытается покинуть захваченные земли.","whiteguard":"Крылатая стражница Белой цитадели, облачённая в золото и пурпур. Её посох увенчан символом власти Завоевания.","judicator":"Инквизитор цитадели несёт печать последнего всадника. Его посох служит проводником приказов, которым подчиняются захваченные земли.","regent":"Наместник командует гарнизоном Белой цитадели. Корона на его шлеме обозначает власть, дарованную Завоеванием.","conquest":"Последний всадник. Стремится подчинить оставшийся мир единой воле; его корона стала знаком утраченной свободы."});
const openEnemyLore=new Set();
function foeRow(e,mode){
 const row=document.createElement('div');if(['famine','death','war','conquest'].includes(e.id))row.dataset.boss=e.id;row.className='foe-row'+(mode==='arena'&&selectedEnemy===e.id?' selected':'');
 const icon=document.createElement('span');icon.className='menu-icon enemy-icon';const img=document.createElement('img');img.alt=e.name;img.loading='lazy';if(['sentinel','raider','bulwark','reaper'].includes(e.id)){img.style.objectPosition='50% 40%';img.loading='lazy';}img.src=artImage('boss_portrait_'+e.id)||artImage(e.id)||artImage(e.skin);icon.append(img);row.append(icon);
 const desc=document.createElement('div'),name=document.createElement('b'),detail=document.createElement('small'),count=document.createElement('span');name.textContent=e.name+' · Ур. '+e.level;detail.textContent=e.description+' HP '+e.stats.hp+' · Атака '+e.stats.attack+' · Защита '+Math.round(modules.combat.armorReduction(e.stats)*100)+'% · Точность '+Math.round(e.stats.hitChance*100)+'%';count.className='foe-count';count.textContent='Бои: '+(profile.kills[e.id]+profile.enemyLosses[e.id])+' · Победы: '+profile.kills[e.id]+' · Поражения: '+profile.enemyLosses[e.id];desc.append(name,detail,count);const lore=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('p');lore.className='foe-lore';lore.dataset.lore=e.id;summary.textContent='О существе';text.textContent=ENEMY_LORE[e.id];lore.append(summary,text);lore.open=openEnemyLore.has(e.id);lore.addEventListener('toggle',()=>{if(lore.open)openEnemyLore.add(e.id);else openEnemyLore.delete(e.id);});desc.append(lore);row.append(desc);
 if(mode==='arena'){const b=document.createElement('button');b.dataset.enemy=e.id;b.textContent=selectedEnemy===e.id?'Выбран':'Выбрать';b.disabled=selectedEnemy===e.id;b.addEventListener('click',()=>{if(enemyUnlocked(profile,e.id)){selectedEnemy=e.id;renderShell();}});row.append(b);}
 return row;
}
function formatActivityTime(ms){const secs=Math.max(0,Math.ceil(ms/1000));return [Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(x=>String(x).padStart(2,'0')).join(':');}
function renderActivity(){
 const now=Date.now(),a=profile.activity,active=bonusActive(a,now),available=grantAvailable(a,now),clock=Math.max(now,a.clock);
 $('energy-label').textContent='Энергия '+a.energy+' / '+ENERGY_MAX;$('hero-energy').textContent=a.energy+' / '+ENERGY_MAX;$('hero-credits').textContent=profile.credits;const heroHpTop=$('hero-health-top');if(heroHpTop)heroHpTop.textContent=currentHP(profile)+' / '+currentStats(profile).hp+' HP';$('hero-boost').hidden=!active;$('hero-boost').textContent=active?'OVERDRIVE активно · '+formatActivityTime(a.bonusUntil-clock):'';
 $('shelter-energy').textContent=a.energy+' / '+ENERGY_MAX;$('shelter-credits').textContent=profile.credits;$('shelter-hp').textContent=currentHP(profile)+' / '+currentStats(profile).hp;$('shelter-boost').hidden=!active;$('shelter-boost').textContent=active?'OVERDRIVE · '+formatActivityTime(a.bonusUntil-clock):'';$('legacy-expedition').hidden=!profile.expedition;
 $('hud-overdrive-time').textContent=active?formatActivityTime(a.bonusUntil-clock):'Не активен';$('hud-hp').textContent=currentHP(profile)+' / '+currentStats(profile).hp;$('hud-energy').textContent=a.energy+' / '+ENERGY_MAX;$('hud-credits').textContent=String(profile.credits)+' CR';$('energy-meter').value=a.energy;
 $('sc-fill').style.width=(100*a.energy/ENERGY_MAX)+'%'; $('sc-next').textContent=a.energy===ENERGY_MAX?'Полный запас':'Следующая +1 через '+formatActivityTime(a.energyAt+ENERGY_INTERVAL-clock); $('sc-overdrive').textContent=active?'OVERDRIVE '+formatActivityTime(a.bonusUntil-clock):'OVERDRIVE · не активен'; $('sc-name').textContent=profile.name; $('sc-level').textContent='Уровень '+profile.level; $('sc-credits').textContent=profile.credits+' CR'; $('sc-hp').textContent=currentHP(profile)+' / '+currentStats(profile).hp+' HP';
 $('energy-next').textContent=a.energy===ENERGY_MAX?'Полный запас':'Следующая +1 через '+formatActivityTime(a.energyAt+ENERGY_INTERVAL-clock);
 $('overdrive-label').hidden=!active&&!(profile.active&&profile.activeBoost);
 $('overdrive-label').textContent=active?'OVERDRIVE '+formatActivityTime(a.bonusUntil-clock):'OVERDRIVE · до конца боя';
 $('arena-energy').textContent=(DEVELOPER_BUILD?'DEV · без расхода энергии':'Стоимость боя: '+ENERGY_COST+' энергии')+(active?' · Overdrive усиливает героя':'');
 const reason=encounterBlockReason(profile,selectedEnemy,now);
 $('start-battle').disabled=!!reason;
 if(screen==='result'){const id=$('result-repeat').dataset.enemy||selectedEnemy,block=encounterBlockReason(profile,id,now);$('result-repeat').disabled=!!block;$('result-repeat-note').textContent=block||('Повтор: '+enemyById(id).name+' · '+(DEVELOPER_BUILD?'без расхода энергии':ENERGY_COST+' энергии')+(active?' · Overdrive активен':'') );}

 $('start-battle').textContent=DEVELOPER_BUILD?'Начать бой':profile.hp<=0?'Нет здоровья':(!active&&a.energy<ENERGY_COST?'Недостаточно энергии':'Начать бой');
 $('arena-block').hidden=!reason;
 $('arena-block').textContent=reason+(!active&&a.energy<ENERGY_COST&&profile.hp>0?' До следующего боя: '+formatActivityTime(a.energyAt+(ENERGY_COST-a.energy)*ENERGY_INTERVAL-clock):'');
 $('arena-rest').hidden=profile.hp!==0||!!profile.active;
 $('arena-training').hidden=active||a.energy>=ENERGY_COST||!!profile.active;
 $('arena-hint').textContent='Еда: '+profile.items.food+' · Аптечки: '+profile.items.heal+' · Стимуляторы: '+profile.items.power;
 $('training-status').textContent=OVERDRIVE_DEV?'Режим разработки · тест награды':active?'Активен: '+formatActivityTime(a.bonusUntil-clock):available?'Доступен':'Следующий шанс через '+formatActivityTime(a.lastGrant+OVERDRIVE_COOLDOWN-clock);
 $('exp-start').disabled=profile.hp<=0||!!profile.active||!!profile.expedition||(!active&&a.energy<ENERGY_COST);
 $('exp-start').textContent='Начать вылазку · '+ENERGY_COST+' энергии'+(active?' · Overdrive активен':'');
 $('exp-fight').disabled=profile.hp<=0||!!profile.active||(!active&&a.energy<ENERGY_COST);
 $('exp-fight').textContent='Вступить в бой · '+ENERGY_COST+' энергии'+(active?' · Overdrive активен':'');
 if(screen==='recovery')renderRecovery();
}
function refreshLocalActivity(){const previous=profile.activity,now=Date.now(),next=refreshActivity(previous,now),expired=bonusActive(previous,previous.clock)!==bonusActive(next,now);profile={...profile,activity:next};if(previous.energy!==next.energy||expired)persist();return expired;}
function renderExpedition(){
 const exp=profile.expedition;
 $('exp-start').hidden=!!exp;$('exp-active').hidden=!exp;
 $('exp-leave').textContent=exp?'Завершить вылазку и вернуться':'‹ В убежище';
 if(!exp)return;
 $('exp-progress').textContent='Исследовано: '+exp.visited.length+' / '+GHETTO_SITES.length;
 $('exp-message').textContent=exp.message;
 $('exp-fight').hidden=!exp.pending;
 $('exp-sites').replaceChildren(...GHETTO_SITES.map(s=>{
 const b=document.createElement('button'),name=document.createElement('b'),detail=document.createElement('small'),mark=document.createElement('i');
 b.className='exp-site';b.dataset.site=s.id;name.textContent=s.name;detail.textContent=s.description;mark.textContent=exp.visited.includes(s.id)?'✓':'›';b.append(name,detail,mark);
 b.disabled=!!exp.pending||exp.visited.includes(s.id)||profile.hp<=0;b.addEventListener('click',()=>{if(screen==='expedition'){if(update(exploreExpedition(profile,s.id),'exp-error'))$('exp-error').textContent='';}});return b;
 }));
}
function renderHistory(){
 $('history-total').textContent=profile.wins+profile.losses;$('history-wins').textContent=profile.wins;$('history-losses').textContent=profile.losses;
 const rows=BESTIARY.map(e=>({name:e.name,wins:profile.kills[e.id],losses:profile.enemyLosses[e.id]}));
 if(profile.unassignedLosses)rows.push({name:'Неизвестный (0.1)',wins:0,losses:profile.unassignedLosses});
 $('history-rows').replaceChildren(...rows.map(e=>{const tr=document.createElement('tr');for(const [i,v] of [e.name,e.wins+e.losses,e.wins,e.losses].entries()){const td=document.createElement('td');td.textContent=v;if(i===2)td.className='history-win';if(i===3)td.className='history-loss';tr.append(td);}return tr;}));
 $('history-note').hidden=!profile.unassignedLosses;$('history-note').textContent='В версии 0.1 поражения сохранялись только общим числом. Эти бои нельзя достоверно распределить по противникам.';
}
function renderArenaSelection(){
 const foe=enemyById(selectedEnemy),stats=currentStats(profile),pool=zonesForEnemy(foe.id);
 $('arena-player').textContent='Ты: '+currentHP(profile)+' / '+stats.hp+' HP · Атака '+stats.attack+' · Защита '+Math.round(modules.combat.armorReduction(stats)*100)+'%';
 $('zone-detail').textContent='Места боя: '+pool.map(z=>z.name).join(' / ')+'. '+(pool.some(z=>z.medChance)?'В клинике: 25% шанс найти аптечку после победы.':'');
 $('selected-enemy').textContent=foe.name+' · Награда: '+foe.reward.credits+' CR / '+foe.reward.xp+' XP';
}
function renderRecovery(){const a=profile.activity,missing=Math.min(RECOVERY.energyAmount,ENERGY_MAX-a.energy);$('recovery-hp').textContent='Здоровье: '+profile.hp+' / '+profile.maxHp+' HP (без Overdrive)';$('recovery-energy').textContent='Энергия: '+a.energy+' / '+ENERGY_MAX;$('recover-hp').disabled=profile.hp===0||profile.hp>=profile.maxHp||profile.credits<RECOVERY.hpCost;$('recover-hp').textContent='+'+Math.min(RECOVERY.hpAmount,profile.maxHp-profile.hp)+' HP · '+RECOVERY.hpCost+' CR';$('recover-emergency').hidden=profile.hp!==0;$('recover-energy').disabled=missing===0||profile.credits<RECOVERY.energyCost;$('recover-energy').textContent='+'+missing+' энергии · '+RECOVERY.energyCost+' CR';}
const tradeLabels={food:'Продукты',medical:'Медикаменты',weapon:'Оружие',head:'Голова',torso:'Торс',hands:'Руки',legs:'Ноги',feet:'Обувь',backpack:'Спинные модули',accessory:'Аксессуары'};
const equipmentDescriptions={weapon:'Временное оружие выжившего.',head:'Тактические шлемы, маски и визоры R10.',torso:'Полевая одежда и бронежилеты R10.',hands:'Тактические перчатки.',legs:'Тактические брюки.',feet:'Походные ботинки.',backpack:'Новые спинные модули ещё не готовы.',accessory:'Новые импланты и аксессуары ещё не готовы.'};
let equipmentOpen=false,arsenalChapter=0;
function itemChapter(g){return g.level>=50?5:g.level>=40?4:g.level>=30?3:g.level>=20?2:1;}
const chapterLabels=['Все','Убежище','Голод','Смерть','Война','Завоевание','Реликвии P01'];
const a08Boot=document.querySelector('[data-trade-tab=feet] .gear-category-preview img');if(a08Boot)a08Boot.src="assets/legacy/e66474a226696294edcb.jpeg";
for(const slot of ['backpack','accessory']){const b=document.createElement('button');b.type='button';b.className='gear-category-card';b.dataset.tradeTab=slot;b.setAttribute('aria-pressed','false');const preview=document.createElement('span');preview.className='gear-category-preview';const im=document.createElement('img');im.alt='';im.src=gearThumbnail(slot==='backpack'?'survivor_backpack':'hunger_accessory','male').querySelector('img').src;preview.append(im);const title=document.createElement('b');title.textContent=tradeLabels[slot];b.append(preview,title);document.querySelector('.gear-category-grid').append(b);}
for(const tab of document.querySelectorAll('.gear-category-card')){const note=document.createElement('small');note.className='a08-cat-state';const slot=tab.dataset.tradeTab,rep={weapon:'pulseBlade',torso:'aegisArmor',head:'r10_helmet',hands:'survivor_hands',legs:'survivor_legs',feet:'survivor_feet'}[slot];note.textContent=rep?'В продаже':'В разработке';const im=tab.querySelector('.gear-category-preview img');if(im&&rep)im.src=modules.graphic.gearImage(rep,'male');else if(im)im.remove();tab.append(note);}
function a08El(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
const a08SupplyImages={"food": "assets/legacy/5ee4a845fc455028b4c7.jpeg", "heal": "assets/legacy/a9f9d414b7af992ac658.jpeg", "power": "assets/legacy/0a50e3e1fddd8b7728cf.jpeg"};
function a08TradeCard(id,kind){
 const isGear=kind==='gear',g=isGear?GEAR[id]:CATALOG[id],card=a08El('article','a08-item'),art=a08El('div','a08-art'),image=isGear?gearThumbnail(id,profile.sex):heroSupplyArt(id);
 if(!isGear&&a08SupplyImages[id]){const img=a08El('img');img.src=a08SupplyImages[id];img.alt='';image.replaceChildren(img);}art.append(image);card.append(art,a08El('h3','',g.name));if(isGear)card.append(a08El('small','arsenal-origin',id.startsWith('b214_')?'B21.4 · Технологии Искажения':id.startsWith('p01_')?'Реликвии P01 · Небесный паладин':'Глава '+['','I','II','III','IV','V'][itemChapter(g)]+' · '+chapterLabels[itemChapter(g)]));if(isGear&&id.startsWith('p01_')&&g.slot!=='weapon')card.append(a08El('small','a08-meta','Полный облик P01 доступен с комплектом и лазерным мечом.'));
 let blocked=false,action='',message=isGear?'equipment-message':'shop-message';
 if(isGear){
  const old=GEAR[profile.equipment[g.slot]],owned=profile.owned.includes(id),equipped=profile.equipment[g.slot]===id,armor=!['weapon','accessory'].includes(g.slot);
  const before=modules.economy.equippedStats(profile),after=modules.economy.equippedStats({...profile,equipment:{...profile.equipment,[g.slot]:id}});
  const value=armor?Math.round(modules.combat.armorReduction(after)*100):after.attack,prev=armor?Math.round(modules.combat.armorReduction(before)*100):before.attack,delta=value-prev;
  card.append(a08El('p','a08-effect',g.slot==='backpack'?'Без боевого бонуса':armor?'Защита предмета: '+g.armor+'%':'Атака предмета: +'+g.attack),a08El('span','a08-meta',(DEVELOPER_BUILD?'DEV · без требования уровня':'Требуется ур. '+g.level)));
  const comp=a08El('div','a08-compare');comp.append(a08El('span','','Сейчас: '+(old?.name||'не надето')));const stat=a08El('b','',(armor?'Защита ':'Атака ')+prev+' → '+value+(armor?'%':'')+' ('+(delta>0?'+':'')+delta+(armor?' п.п.':'')+')');stat.dataset.change=delta>0?'up':delta<0?'down':'same';comp.append(stat);card.append(comp);
  card.append(a08El('span','a08-price',owned?(equipped?'Надето':'В рюкзаке'):(DEVELOPER_BUILD?'DEV · бесплатно':g.price+' CR')));
  action=owned?(equipped?'Надето':'Куплено'):DEVELOPER_BUILD?'Получить':profile.level<g.level?'Нужен ур. '+g.level:profile.credits<g.price?'Не хватает CR':'Купить';blocked=owned||(!DEVELOPER_BUILD&&(profile.level<g.level||profile.credits<g.price))||!!profile.active;
 }else{card.append(a08El('p','a08-effect',g.description),a08El('span','a08-meta','В рюкзаке: '+profile.items[id]+' шт.'),a08El('span','a08-price',DEVELOPER_BUILD?'DEV · бесплатно':g.price+' CR'));action=DEVELOPER_BUILD?'Получить':profile.credits<g.price?'Не хватает CR':'Купить';blocked=(!DEVELOPER_BUILD&&profile.credits<g.price)||!!profile.active;}
 const button=a08El('button','a08-purchase',action);button.type='button';button.dataset[isGear?'buyGear':'buy']=id;button.disabled=blocked;button.addEventListener('click',()=>{if(update(isGear?buyGear(profile,id):buy(profile,id),message))$(message).textContent='Куплено: '+g.name;});card.append(button);return card;
}
function renderShop(){
 const id=screen==='equipment'?'equipment':'shop',category=id==='shop'?shopCategory:equipmentCategory;
 $(id+'-credits').textContent=profile.credits;
 const section=document.querySelector('[data-screen="'+id+'"]');
 for(const tab of section.querySelectorAll('[data-trade-tab]'))tab.setAttribute('aria-pressed',String((id==='shop'||equipmentOpen)&&tab.dataset.tradeTab===category));
 const list=$(id+'-items');let rows=[];
 if(id==='shop'){$(id+'-category-title').textContent=tradeLabels[category];rows=SHOP_CATEGORIES[category].ids.map(item=>a08TradeCard(item,'supply'));}
 else { $('equipment-landing').hidden=equipmentOpen;$('equipment-catalog').hidden=!equipmentOpen;if(!equipmentOpen)return;
 $('equipment-category-title').textContent=tradeLabels[category];$('equipment-category-copy').textContent=equipmentDescriptions[category];
 if(['weapon','torso','head','hands','legs','feet','backpack','accessory'].includes(category)){
 const filter=document.createElement('div');filter.className='arsenal-chapters';for(let i=0;i<chapterLabels.length;i++){const b=document.createElement('button');b.type='button';b.textContent=chapterLabels[i];b.setAttribute('aria-pressed',String(i===arsenalChapter));b.onclick=()=>{arsenalChapter=i;renderShop();};filter.append(b);}const prev=section.querySelector('.arsenal-chapters');if(prev)prev.remove();list.before(filter);
 rows=SHOP_CATEGORIES.gear.ids.filter(item=>GEAR[item].slot===(category==='torso'?'armor':category)&&(!arsenalChapter||(arsenalChapter===6?item.startsWith('p01_'):!item.startsWith('p01_')&&itemChapter(GEAR[item])===arsenalChapter))).sort((a,b)=>GEAR[a].level-GEAR[b].level).map(item=>a08TradeCard(item,'gear'));
 }else section.querySelector('.arsenal-chapters')?.remove();
 }
 if(rows.length)list.replaceChildren(...rows);else{const empty=document.createElement('div');empty.className='trade-empty';empty.textContent='Раздел готов. Предметы появятся после подключения соответствующего слота экипировки.';list.replaceChildren(empty);}
}
for(const tab of document.querySelectorAll('[data-trade-tab]'))tab.addEventListener('click',()=>{const id=tab.closest('[data-screen]').dataset.screen;if(screen!==id)return;if(id==='shop')shopCategory=tab.dataset.tradeTab;else{equipmentCategory=tab.dataset.tradeTab;equipmentOpen=true;}$(id+'-message').textContent='';renderShop();if(id==='equipment')window.scrollTo(0,0);});
$('equipment-category-back').addEventListener('click',()=>{equipmentOpen=false;$('equipment-message').textContent='';renderShop();window.scrollTo(0,0);});

const CHAPTER_LORE=[["Убежище","Искажение превратило город в руины. За стенами убежища бродят существа, которых прежде не существовало.","Исследуй улицы и узнай, почему в подземном переходе появился Предвестник.","Предвестник повержен. По радио приходит сигнал: запасы исчезают, а на северной дороге видели всадника."],["Голод","Земля перестала давать урожай. На северной дороге появился первый всадник, и его демоны пожирают саму жизнь.","Пройди мёртвые поля и зернохранилище, чтобы найти источник бедствия.","Голод повержен. Запасы возвращаются, но восточные города замолкают один за другим."],["Смерть","На востоке остановились часы, улицы окутаны туманом. Второй всадник пришёл за пережившими Голод.","Пройди безмолвный город и некрополь.","Тишина отступила. На горизонте видны огни горящих городов."],["Война","Руины стали линией фронта. Третий всадник собирает армию, и её знамена видны сквозь дым.","Пройди выжженный фронт и мёртвый арсенал, чтобы остановить его легион.","Война повержена. Из-за гор доносится единый приказ: склонить головы перед новой короной."],["Завоевание","Последний всадник подчиняет уцелевшие города. Его крепость возвышается над землёй, где чужая воля вытесняет собственную.","Пройди захваченный город и Белую цитадель.","Последний всадник повержен. Мир ещё не исцелён, но люди впервые могут выбирать своё будущее."]];
const CHAPTER_ROMAN=['','I','II','III','IV','V'];
const chapterLoreState={},chapterEpilogueState={};
const LORE_ILLUSTRATIONS={"clinic":"assets/legacy/31d5d40c95571741c680.webp","tunnel":"assets/legacy/40d5b7be3745b34fc49f.webp","famine_0":"assets/legacy/81738c640d61c4f88ca1.webp","famine_1":"assets/legacy/6bc632d6867b907f3796.webp","famine_2":"assets/legacy/6327947d45804e0d5bb3.webp","famine_3":"assets/legacy/6193bc74d21c12e2a3fe.webp"};
const LORE_SCENES={"1":[["city","День Искажения","Над городом возник разлом, и привычный мир рухнул.","Улицы стали опасны; связь и снабжение оборвались."],["shelter","Последнее убежище","Уцелевшие собрались за укреплёнными стенами.","Припасы и безопасные места стали редкостью."],["clinic","Разрушенная клиника","После катаклизма медпункт за пределами убежища опустел.","Лекарства приходится искать среди руин."],["tunnel","Подземный переход","В тоннелях появились существа, которых раньше не существовало.","Следы Предвестника ведут в глубину города."]],"2":[["famine_0","Мёртвые поля","Посевы погибли, а земля высохла и потрескалась.","Новый урожай невозможен, продовольствие становится дефицитом."],["famine_1","Последнее зернохранилище","Даже уцелевшее зерно начало портиться.","Убежища потеряли основной запас продовольствия."],["famine_2","Пустые рынки","Прилавки опустели, караваны перестали прибывать.","Выжившие вынуждены покидать безопасные зоны в поисках еды."],["famine_3","Первый всадник","На северной дороге замечен всадник среди мёртвых полей.","Вместе с ним появились демоны, пожирающие саму жизнь."]],"3":[["battle_silentcity","Безмолвный город","На востоке остановились часы, а улицы затянуло туманом.","Радиосвязь исчезла, разведчики теряют ориентиры."],["battle_necropolis","Некрополь","Среди заброшенных руин появились порождения Смерти.","Путь к источнику тумана охраняют новые демоны."]],"4":[["battle_frontline","Выжженный фронт","Руины городов превратились в поле сражения.","Дороги разрушены, убежища отрезаны друг от друга."],["battle_arsenal","Мёртвый арсенал","Война собрала легион среди военных развалин.","Остатки техники и укреплений перешли под контроль всадника."]],"5":[["battle_occupied","Захваченный город","Уцелевшие поселения начали подчиняться единому приказу.","Люди теряют право самостоятельно решать свою судьбу."],["battle_citadel","Белая цитадель","Над захваченными землями возвысилась крепость последнего всадника.","Цитадель стала центром власти Завоевания."]]};
function renderLoreScenes(id,open){
 const host=$('chapter-prologue-scenes');
 if(!open)return;
 if(host.dataset.chapter===String(id))return;
 const cards=(LORE_SCENES[id]||[]).map(([key,title,event,impact])=>{
  const fig=document.createElement('figure');fig.className='lore-scene';
  const img=document.createElement('img');img.src=LORE_ILLUSTRATIONS[key]||artImage(key);img.alt=title;img.decoding='async';
  const caption=document.createElement('figcaption'),heading=document.createElement('b'),what=document.createElement('p'),effect=document.createElement('p');
  heading.textContent=title;what.textContent=event;effect.textContent=impact;
  caption.append(heading,what,effect);fig.append(img,caption);return fig;
 });host.replaceChildren(...cards);host.dataset.chapter=String(id);
}
function renderChapterPrologue(){const id=arenaChapter,d=CHAPTER_LORE[id-1],open=!!chapterLoreState[id],complete=chapterStatus(profile,id).complete,ep=!!chapterEpilogueState[id]&&complete;$('chapter-prologue-toggle').setAttribute('aria-expanded',String(open));$('chapter-prologue-panel').hidden=!open;$('chapter-prologue-toggle').querySelector('.lore-button-label').textContent=open?'Скрыть пролог':'Пролог';renderLoreScenes(id,open);$('chapter-prologue-caption').textContent='ГЛАВА '+CHAPTER_ROMAN[id]+' · ПРОЛОГ';$('chapter-prologue-title').textContent=d[0];$('chapter-prologue-text-1').textContent=d[1];$('chapter-prologue-text-2').textContent=d[2];$('chapter-epilogue-row').hidden=!complete;$('chapter-epilogue-toggle').setAttribute('aria-expanded',String(ep));$('chapter-epilogue-panel').hidden=!ep;$('chapter-epilogue-text').textContent=complete?d[3]:'';}
function chapterStatus(p,id=1){const pool=BESTIARY.filter(e=>modules.combat.enemyChapter(e.id)===id),defeated=pool.filter(e=>(p.kills?.[e.id]||0)>0).length;return {defeated,total:pool.length,complete:pool.length>0&&defeated===pool.length,boss:(p.kills?.[({1:'herald',2:'famine',3:'death',4:'war',5:'conquest'})[id]]||0)>0};}
function renderChapter(){const id=arenaChapter,c=chapterStatus(profile,id),r=CHAPTER_ROMAN[id],name=CHAPTER_LORE[id-1][0];$('arena-chapter-caption').textContent='Глава '+r+' · '+name;$('arena-foe-heading').textContent='Противники · Глава '+r;$('chapter-arc-label').textContent='СЮЖЕТ · ГЛАВА '+r;$('chapter-progress').textContent='Побеждено: '+c.defeated+' / '+c.total;$('chapter-progress-bar').max=c.total;$('chapter-progress-bar').value=c.defeated;$('chapter-state-title').textContent=name+(c.complete?' · глава пройдена':'');$('chapter-objective').textContent=c.complete?'Все противники побеждены. Эпилог доступен.':'Победи каждого противника хотя бы один раз. Финальная цель — '+['','Предвестник','Голод','Смерть','Война','Завоевание'][id]+'.';$('chapter-story-open').hidden=true;renderChapterPrologue();}

const CAMPAIGN_LEVELS=Object.freeze([1,20,30,40,50]);
function campaignStatus(p,id){const c=chapterStatus(p,id),level=CAMPAIGN_LEVELS[id-1],eligible=id===1||DEVELOPER_BUILD||(p.level>=level&&Array.from({length:id-1},(_,i)=>i+1).every(n=>chapterStatus(p,n).complete));return eligible?{locked:false,label:c.complete?'Глава пройдена · 12 / 12':'Доступно · '+c.defeated+' / '+c.total+' противников'}:{locked:true,label:'Откроется с '+level+' уровня',detail:'После завершения предыдущих глав'};}
function renderCampaign(){for(let id=1;id<=5;id++){const state=campaignStatus(profile,id),card=$('campaign-card-'+id),status=$('campaign-status-'+id),lock=$('campaign-lock-'+id),enter=$('campaign-enter-'+id);card.dataset.locked=String(state.locked);lock.hidden=!state.locked;status.textContent=state.label;if(state.detail){const small=document.createElement('small');small.textContent=state.detail;status.append(small);}enter.hidden=state.locked;}}
function renderCampaignStory(){const second=arenaChapter===2;$('story-first').hidden=second;$('story-second').hidden=!second;const deathOpen=!campaignStatus(profile,3).locked;$('death-enter').hidden=!deathOpen;$('death-story-status').textContent=deathOpen?'Восточная дорога открыта.':'Откроется с 30 уровня после завершения главы II.';const open=!campaignStatus(profile,2).locked;$('famine-prologue').hidden=!open;$('famine-story-title').textContent=open?'Голод · пролог открыт':'Голод · закрыто';$('famine-story-status').textContent=open?'Северная дорога открыта. Найди причину исчезновения припасов.':'Откроется с 20 уровня после завершения первой главы.';$('famine-enter').hidden=!open;}

function renderShell(){
 if(screen==='chapters')renderCampaign();if(screen==='story')renderCampaignStory();
 refreshLocalActivity();renderActivity();
 $('balance').textContent=profile.credits+' CR';$('profile-hp').textContent=currentHP(profile)+' / '+currentStats(profile).hp+' HP';
 $('rest').hidden=profile.hp!==0;
 $('selected-enemy').textContent='Противник: '+enemyById(selectedEnemy).name;
 if(screen==='arena'){renderChapter();renderArenaSelection();$('arena-list').replaceChildren(...BESTIARY.filter(e=>modules.combat.enemyChapter(e.id)===arenaChapter).sort((a,b)=>a.level-b.level).map(e=>foeRow(e,'arena')));}
 if(screen==='expedition')renderExpedition();
 if(screen==='bestiary')$('bestiary-list').replaceChildren(...BESTIARY.map(e=>foeRow(e,'bestiary')));
 const pr=progressInfo(profile.xp),stats=currentStats(profile);
 $('profile-name').textContent=profile.name;$('profile-level').textContent='Уровень '+profile.level;
 $('hero-name-heading').textContent=profile.name;$('hero-level').textContent='Уровень '+profile.level;
 $('xp-label').textContent=pr.max?'Опыт '+profile.xp+' XP':'Опыт '+pr.current+' / '+pr.required;$('hero-next').textContent=pr.max?'МАКС.':'Ур. '+(profile.level+1);const heroHp=currentHP(profile);$('hero-health').textContent=heroHp+' / '+stats.hp+' HP';$('hero-condition').textContent=heroHp<=0?'Нет здоровья':heroHp<stats.hp*.3?'На пределе':heroHp<stats.hp?'Ранен':'Готов';$('hero-condition').dataset.wounded=String(heroHp<stats.hp);
 $('xp-bar').max=pr.max?1:pr.required;$('xp-bar').value=pr.max?1:pr.current;$('sc-xp-progress').max=pr.max?1:pr.required;$('sc-xp-progress').value=pr.max?1:pr.current;
 $('combat-stats').textContent='Атака '+stats.attack+' · Защита '+Math.round(modules.combat.armorReduction(stats)*100)+'% · Точность '+Math.round(stats.hitChance*100)+'%';
 const look=gearVisuals(profile),key=look.armor+'/'+look.weapon+'/'+look.sex;if(key!==previewKey){previewRig.equip(look.armor.startsWith('b19_')?'aegis':look.armor,look.sex);previewRig.equipWeapon(['basic','pulse','arc','none'].includes(look.weapon)?look.weapon:'basic');previewKey=key;} const fitting = screen==='profile' && $('hero-screen').dataset.heroTab!=='bag';
 const view = fitting ? 'profile' : screen==='profile' ? 'bag' : screen;
 const legacyPreview = visible => heroArt.update({...look,chapter:arenaChapter},visible);
 if(window.Astra){Astra.present(view,look,profile.activeEnemy,profile.activeLocation,legacyPreview);if(screen==='arena')Astra.prewarm(look,selectedEnemy);else if(screen==='expedition'&&profile.expedition?.pending)Astra.prewarm(look,profile.expedition.pending.enemy);}
 else legacyPreview(fitting); $('hub-attack').textContent='АТАКА '+stats.attack;$('hub-armor').textContent='БРОНЯ '+stats.armor;$('hub-xp').textContent='ОПЫТ '+pr.current+'/'+pr.required;
 $('stats').textContent='Победы: '+profile.wins+' · Поражения: '+profile.losses;
 if(screen==='history')renderHistory();
 if(screen==='shop'||screen==='equipment')renderShop();
 if(screen==='profile')renderHeroInventory(profile,{stats,health:currentHP(profile),filters:$('bag-filters'),inspector:$('item-inspector'),statPanel:$('fitting-stats'),slots:$('equipped-slots'),bag:$('gear-inventory'),consumables:$('inventory-list'),count:$('bag-gear-count'),onBag:()=>{setHeroTab('bag',false);window.scrollTo(0,0);},onDispose:(kind,id,sale)=>{if(screen!=='profile')return;const price=modules.profile.resalePrice(kind,id);if(update(modules.profile.disposeItem(profile,kind,id,sale),'inventory-message'))$('inventory-message').textContent=sale?'Предмет продан: +'+price+' CR':'Предмет выброшен.';},onEquip:id=>{if(screen==='profile'&&update(equipGear(profile,id),'inventory-message'))$('inventory-message').textContent='Надето: '+GEAR[id].name;},onUnequip:(slot,id)=>{if(screen==='profile'&&update(unequipGear(profile,slot),'inventory-message'))$('inventory-message').textContent='В рюкзаке: '+GEAR[id].name;},onUse:id=>{if(screen==='profile'&&update(id==='food'?eat(profile):healOutside(profile),'inventory-message'))$('inventory-message').textContent='Здоровье восстановлено.';}});
}
const training=createTrainingController({isVisible:()=>screen==='training',getLook:()=>gearVisuals(profile),getMastery:()=>profile.mastery,getAttack:()=>modules.profile.fighterFromProfile(profile).attack,onReward:showRewardToast,onStrike:(lessonMatch)=>{const r=practice(profile,Date.now(),Math.random,lessonMatch);if(r.ok)update(r);return r;}});
const battle=createBattleController({onState:s=>{if(!update(syncEncounter(profile,s)))throw Error('Local battle settlement rejected');},onFinish:(s,metrics)=>{
 $('result-title').dataset.win=String(s.winner==='hero');$('result-damage').textContent=metrics.damage;$('result-taken').textContent=metrics.taken;$('result-combos').textContent=metrics.combos;
 $('result-title').textContent=s.winner==='hero'?'Победа':'Поражение';
 const foe=enemyById(s.fighters.enemy.id);
 $('result-detail').textContent=foe.name+' · здоровье '+currentHP(profile)+' / '+currentStats(profile).hp;
 $('result-reward').textContent=s.winner==='hero'?'Награда: +'+foe.reward.credits+' CR · +'+foe.reward.xp+' XP':'Награда: 0 CR · 0 XP';
 const used=['food','heal','power','guard'].map(k=>battleStartItems[k]-s.fighters.hero.items[k]).reduce((a,b)=>a+b,0);
 $('result-items').textContent='Израсходовано предметов: '+used;
 $('result-level').textContent=profile.level>battleStartLevel?'Новый уровень: '+profile.level:'';const found=profile.items.heal-s.fighters.hero.items.heal;$('result-location').textContent='Место боя: '+(zoneById(battleZone)?.name||'Город')+(found>0?' · Найдено: аптечка +'+found:'');
 if(battleSource==='expedition'&&s.winner==='hero'&&profile.expedition)$('result-reward').textContent+=' · '+profile.expedition.message;
 $('result-return').dataset.nav=battleSource;$('result-return').textContent=battleSource==='expedition'?'Вернуться к вылазке':'Выбрать противника';$('result-repeat').hidden=battleSource!=='arena';$('result-repeat').dataset.enemy=foe.id;
 const wonChapter=modules.combat.enemyChapter(foe.id),complete=s.winner==='hero'&&chapterStatus(profile,wonChapter).complete&&profile.kills[foe.id]===1;$('chapter-result').hidden=!complete;if(complete){const el=$('chapter-result');el.querySelector('small').textContent='ГЛАВА '+CHAPTER_ROMAN[wonChapter]+' ЗАВЕРШЕНА';el.querySelector('h2').textContent=CHAPTER_LORE[wonChapter-1][0];el.querySelector('p').textContent='Все 12 противников побеждены. Эпилог доступен в главе.';el.querySelector('button').hidden=true;}
 show('result');
}});
$('chapter-prologue-toggle').addEventListener('click',()=>{chapterLoreState[arenaChapter]=!chapterLoreState[arenaChapter];renderChapterPrologue();});$('chapter-prologue-close').addEventListener('click',()=>{chapterLoreState[arenaChapter]=false;renderChapterPrologue();$('chapter-prologue-toggle').scrollIntoView({block:'nearest'});});$('chapter-epilogue-toggle').addEventListener('click',()=>{chapterEpilogueState[arenaChapter]=!chapterEpilogueState[arenaChapter];renderChapterPrologue();});
$('death-enter').addEventListener('click',()=>{if(screen==='story'&&!campaignStatus(profile,3).locked){arenaChapter=3;selectedEnemy='mourner';show('arena');}});
 $('famine-enter').addEventListener('click',()=>{if(screen==='story'&&!campaignStatus(profile,2).locked){arenaChapter=2;selectedEnemy='starved';show('arena');}});
for(const b of document.querySelectorAll('[data-nav]'))b.addEventListener('click',()=>{if(b.id.startsWith('campaign-enter-')){const id=Number(b.id.split('-').pop());if(campaignStatus(profile,id).locked)return;arenaChapter=id;selectedEnemy=BESTIARY.find(e=>modules.combat.enemyChapter(e.id)===id).id;chapterLoreState[id]=false;chapterEpilogueState[id]=false;}if(['shop','equipment'].includes(b.dataset.nav))$(b.dataset.nav+'-message').textContent='';if(b.dataset.nav==='profile')$('inventory-message').textContent='';show(b.id==='settings-back'?settingsOrigin:b.dataset.nav);});
$('rest').addEventListener('click',()=>update(rest(profile)));
$('legacy-expedition-leave').addEventListener('click',()=>{if(screen==='hub'&&profile.expedition&&confirm('Завершить старую вылазку? Уже полученные награды и предметы сохранятся.'))update(leaveExpedition(profile));});
$('recover-hp').addEventListener('click',()=>{if(screen==='recovery'&&update(recoverHP(profile),'recovery-message'))$('recovery-message').textContent='Здоровье восстановлено.';});
$('recover-emergency').addEventListener('click',()=>{if(screen==='recovery'&&update(rest(profile),'recovery-message'))$('recovery-message').textContent='Экстренное лечение завершено.';});
$('recover-energy').addEventListener('click',()=>{if(screen==='recovery'&&update(recoverEnergy(profile),'recovery-message'))$('recovery-message').textContent='Энергия восстановлена.';});
$('dev-panel').hidden=!DEVELOPER_BUILD;
function devChange(fn){if(!DEVELOPER_BUILD||screen!=='settings'||profile.active)return;const next=fn(profile);if(!modules.profile.validProfile(next)){$('dev-message').textContent='Некорректное состояние профиля';return;}profile=next;persist();renderShell();$('dev-message').textContent='Применено';}
$('dev-set-level').addEventListener('click',()=>devChange(p=>{const level=Math.max(1,Math.min(modules.combat.MAX_LEVEL,Math.trunc(Number($('dev-level').value)||1))),xp=modules.combat.xpThreshold(level),maxHp=modules.combat.baseStats(level).hp;return {...p,level,xp,maxHp,hp:maxHp};}));
$('dev-refill').addEventListener('click',()=>devChange(p=>({...p,hp:p.maxHp,activity:{...refreshActivity(p.activity,Date.now()),energy:ENERGY_MAX}})));
$('dev-supply').addEventListener('click',()=>devChange(p=>({...p,credits:Math.min(Number.MAX_SAFE_INTEGER,p.credits+100000),items:Object.fromEntries(Object.keys(CATALOG).map(k=>[k,Math.max(99,p.items[k])]))})));
$('dev-gear').addEventListener('click',()=>devChange(p=>({...p,owned:[...new Set([...p.owned,...modules.economy.ACTIVE_GEAR])]})));
$('settings-form').addEventListener('submit',e=>{e.preventDefault();if(screen==='settings'&&update(changeIdentity(profile,$('edit-name').value.trim(),$('edit-sex').value),'settings-message'))$('settings-message').textContent='Изменения сохранены.';});
$('export-profile').addEventListener('click',()=>{if(screen!=='settings'||profile.active)return;const url=URL.createObjectURL(new Blob([JSON.stringify(profile,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='iskazhenie-save.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);});
$('import-profile').addEventListener('change',async e=>{const file=e.target.files?.[0];e.target.value='';if(!file||screen!=='settings'||profile.active)return;try{if(file.size>1000000)throw Error('Файл слишком большой');const raw=await file.text();if(screen!=='settings'||profile.active)return;const imported=loadProfile({getItem:()=>raw});if(!imported.profile.characterCreated||imported.warning.includes('повреждено'))throw Error('Некорректное сохранение');if(!confirm('Заменить текущего героя на '+imported.profile.name+'?'))return;profile=imported.profile;if(arenaChapter>1&&campaignStatus(profile,arenaChapter).locked){arenaChapter=1;selectedEnemy='sentinel';}storageWarning=imported.warning;persist();renderShell();$('edit-name').value=profile.name;$('edit-sex').value=profile.sex;$('settings-message').textContent='Сохранение загружено.';}catch(err){$('settings-message').textContent='Импорт не выполнен: '+err.message;}});
$('arena-rest').addEventListener('click',()=>{if(screen==='arena')update(rest(profile),'arena-block');});
$('arena-training').addEventListener('click',()=>{if(screen==='arena'){show('hub');show('training');}});
function enterBattle(enemy,source,message){const r=beginEncounter(profile,enemy);if(!update(r,message))return;battleSource=source;battleZone=profile.activeLocation;battleStartItems={...profile.items};battleStartLevel=profile.level;show('battle');battle.start(profile);}
$('start-battle').addEventListener('click',()=>{if(screen==='arena')enterBattle(selectedEnemy,'arena','arena-hint');});
$('result-repeat').addEventListener('click',()=>{if(screen!=='result')return;const id=$('result-repeat').dataset.enemy;if(encounterBlockReason(profile,id))return;selectedEnemy=id;if(show('arena'))enterBattle(id,'arena','arena-hint');});
$('exp-start').addEventListener('click',()=>{if(screen==='expedition'&&update(beginExpedition(profile),'exp-error'))$('exp-error').textContent='';});
$('exp-fight').addEventListener('click',()=>{if(screen==='expedition'&&profile.expedition?.pending)enterBattle(profile.expedition.pending.enemy,'expedition','exp-error');});
$('exp-leave').addEventListener('click',()=>{if(screen!=='expedition')return;if(profile.expedition&&!update(leaveExpedition(profile),'exp-error'))return;$('exp-error').textContent='';show('hub');});
if(screen==='create')setupCharacterCreation();renderScreen();persist();renderShell();
setInterval(()=>{const expired=refreshLocalActivity();if(expired)renderShell();else renderActivity();},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderShell();});

})();
})();
