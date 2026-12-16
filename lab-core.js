"use strict";(()=>{const modules=Object.create(null),DEVELOPER_BUILD=true;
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

window.LabR12=modules;})();