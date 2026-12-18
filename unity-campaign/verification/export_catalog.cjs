const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),source=process.argv[2]||path.join(root,'..','v7-final-drive','client','game.js');
const game=fs.readFileSync(source,'utf8');
const clip=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)));
const ctx={modules:Object.create(null),DEVELOPER_BUILD:false};vm.createContext(ctx);
vm.runInContext(clip('modules.combat=','modules.art=')+clip('modules.economy=','modules.activity='),ctx);
const {combat:C,enemyai:E,economy:Q}=ctx.modules;
const chapters=[['Убежище',1],['Голод',20],['Смерть',30],['Война',40],['Завоевание',50]].map(([name,level],i)=>({id:i+1,name,level}));
const enemies=C.BESTIARY.map(e=>({...e,chapter:C.enemyChapter(e.id),comboCount:C.patternsForEnemy(e.id).length,
  places:C.zonesForEnemy(e.id).map(z=>z.id),nativeRig:e.id==='scavenger'?'scavenger':''}));
const data={chapters,enemies,patterns:C.patterns.map(p=>({...p,sequence:p.sequence.map(d=>C.DIRECTIONS.indexOf(d))})),
 zones:C.ZONES.map(z=>({id:z.id,name:z.name,medChance:z.medChance})),
 policies:Object.entries(E.profiles).map(([id,e])=>({id,...e})),
 equipment:Object.entries(Q.GEAR).map(([id,e])=>({id,...e,chapter:chapters.findLast(c=>c.level<=e.level).id})),
 consumables:Object.entries(Q.CATALOG).map(([id,e])=>({id,...e})),slots:Q.EQUIP_SLOTS,
 rules:{...C.labRules,turnMs:12000}, source:'Astra R12 V7'
};
assert.equal(new Set(enemies.map(e=>e.id)).size,60);
assert.deepEqual(chapters.map(c=>enemies.filter(e=>e.chapter===c.id).length),[12,12,12,12,12]);
fs.writeFileSync(path.join(root,'UnityProject/Assets/IskazhenieCampaign/Resources/AstraCampaign.json'),JSON.stringify(data,null,2));
const fixtures=[];
const fixed=(id)=>C.startBattle({id,hero:{id:'outlaw',hp:188,attack:77,armor:20,hitChance:.85,items:{food:2,heal:2,power:2,guard:2}},
 enemy:C.enemyById('scavenger').stats,now:0,turnMs:12000,patterns:C.patternsForEnemy('scavenger'),enemyPolicy:'wild',rules:C.labRules});
for(let run=0;run<30;run++){
 let state=fixed('arena-'+run), steps=[],seed=1009+run;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let turn=0;turn<30&&!state.winner;turn++){
  const roll=random(),decisionRoll=random();let a;
  if(state.actor==='enemy')a=C.chooseEnemyAction(state,()=>decisionRoll);
  else{
   const kind=turn%11===2?'power':turn%11===4?'heal':turn%11===6?'guard':turn%11===8?'food':'attack';
   const avail=kind==='attack'||C.canUse(state.fighters.hero,kind);
   a=C.command(state.id,state.turn,state.actor,avail?kind:'attack',C.DIRECTIONS[(turn+run)%3]);
  }
  const now=state.lastAt+700,r=C.applyAction(state,a,now,()=>roll);assert(r.ok);
  steps.push({kind:a.kind,dir:a.direction?C.DIRECTIONS.indexOf(a.direction):0,roll,decisionRoll,actor:a.actor,expected:r.events[0],enemyDirection:a.actor==='enemy'?C.DIRECTIONS.indexOf(a.direction):-1});
  state=r.state;
 }
 fixtures.push({steps,winner:state.winner});
}
fs.writeFileSync(path.join(root,'verification/combat-oracle.json'),JSON.stringify(fixtures));
console.log('Catalog:',enemies.length,'enemies;',data.equipment.length,'equipment items;',fixtures.reduce((n,x)=>n+x.steps.length,0),'oracle actions');
