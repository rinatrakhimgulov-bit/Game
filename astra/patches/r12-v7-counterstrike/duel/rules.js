const Fight = (() => {
 const QUICK={startup:175,recovery:245,damage:18},
 HEAVY={startup:465,recovery:335,damage:32},
 RIPOSTE={startup:260,recovery:305,damage:44};
 const foeTypes=[{type:'quick',startup:520,recovery:405,damage:15,chip:4},
  {type:'heavy',startup:800,recovery:655,damage:28,chip:9},
  {type:'quick',startup:520,recovery:405,damage:15,chip:4},
  {type:'heavy',startup:740,recovery:655,damage:28,chip:9}];
 function newFight(){return {heroHP:100,foeHP:130,time:0,foeAt:660,i:0,seq:0,heroAttack:null,enemyAttack:null,lockUntil:0,guardUntil:0,guardAt:-Infinity,counterUntil:0,last:null,winner:null};}
 function conclude(s,t,kind,actor,damage,attack){
  if(actor==='hero')s.foeHP=Math.max(0,s.foeHP-damage); else s.heroHP=Math.max(0,s.heroHP-damage);
  s.last={t,kind,actor,damage,type:attack.type,hp:{hero:s.heroHP,enemy:s.foeHP}};
  attack.resolved=true;attack.result=s.last;
  if(!s.heroHP||!s.foeHP){s.winner=s.heroHP?'hero':'enemy';s.foeAt=Infinity;}
 }
 function resolveEnemy(s,t,a){
  const guard=t<=s.guardUntil&&t>=s.guardAt;
  const parry=guard&&t-s.guardAt<=180;
  const kind=parry?'parry':guard?'block':'enemyHit';
  conclude(s,t,kind,'enemy',parry?0:guard?a.chip:a.damage,a);
  if(parry){s.counterUntil=t+825;a.end=Math.max(a.end,t+895);s.foeAt=a.end+400;s.lockUntil=t;s.guardUntil=t;}
  else if(!guard){s.guardUntil=t;s.heroAttack=null;s.counterUntil=0;s.lockUntil=t+245;}
 }
 function resolveHero(s,t,a){
  const e=s.enemyAttack;
  const interrupt=e&&!e.resolved&&e.type==='quick'&&t<e.at;
  if(interrupt){
   s.enemyAttack=null;s.foeAt=t+710;
  } else if(!e||e.resolved)s.foeAt=Math.max(s.foeAt,t+360);
  conclude(s,t,a.type==='counter'?'counter':interrupt?'interrupt':'heroHit','hero',a.damage,a);
 }
 function advance(s,t){
  t=Math.max(s.time,t);
  while(!s.winner){
   const h=s.heroAttack,e=s.enemyAttack;
   const hs=h?(h.resolved?h.end:h.at):Infinity;
   const es=e?(e.resolved?e.end:e.at):Infinity;
   const next=Math.min(hs,es,s.foeAt);
   if(next>t||!Number.isFinite(next))break;
   s.time=next;
   if(es===next){
    if(e.resolved)s.enemyAttack=null;else resolveEnemy(s,next,e);
   }else if(hs===next){
    if(h.resolved)s.heroAttack=null;else resolveHero(s,next,h);
   }else{
    const a=foeTypes[s.i++%foeTypes.length],at=next+a.startup,end=at+a.recovery;
    s.enemyAttack={...a,start:next,at,end,id:++s.seq,resolved:false};
    s.foeAt=end+440;
   }
  }
  s.time=t;return s;
 }
 function input(s,command,t){
  advance(s,t); t=s.time;
  if(s.winner||s.heroAttack||t<s.lockUntil)return false;
  if(command==='guard'){
   if(t<s.guardUntil||t<s.guardAt+580)return false;
   s.guardAt=t;s.guardUntil=t+380;return true;
  }
  if(command!=='quick'&&command!=='heavy'||t<s.guardUntil)return false;
  const counter=t<s.counterUntil;
  const d=counter?RIPOSTE:command==='quick'?QUICK:HEAVY;
  if(counter)s.counterUntil=0;
  const at=t+d.startup,end=at+d.recovery;
  s.heroAttack={...d,type:counter?'counter':command,start:t,at,end,id:++s.seq,resolved:false};
  return true;
 }
 return {newFight,advance,input};
})();
if(typeof module!=='undefined')module.exports=Fight;
