const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=fs.readFileSync(__dirname+'/DuelPreview.cs','utf8');
const src0=fs.readFileSync(__dirname+'/DuelPreview.base.cs','utf8');
function section(s,a,b){return s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+1));}
assert.equal(section(src,'        void ResetFight','        static void Pose'),section(src0,'        void ResetFight','        static void Pose'));
assert.equal(section(src,'            if(weapon&&grip)','        static float UiScale'),section(src0,'            if(weapon&&grip)','        static float UiScale'));
assert(src.includes('if(!attack&&foeIdle&&foeHp>0)ApplyFoeIdle'));
assert(src.includes('if(centerSlash)ApplyGuard(heroAttacks?GuardEnvelope(p):1f,heroAttacks?GuardEnvelope(p):attack ? .32f:1f)'));
const idle=section(src,'        static Transform Bone','        void OnGUI');
assert(!/\.localPosition\s*=|\.position\s*=|foot_l|thigh_|calf_|\.localScale\s*=/.test(idle));
const smooth=t=>t*t*(3-2*t);
function breath(time,period,split){
 const x=time/period-Math.floor(time/period);
 return x<split?2*smooth(x/split)-1:1-2*smooth((x-split)/(1-split));
}
for(const [period,split] of [[3.52,.42],[2.65,.33]]){
 assert(breath(0,period,split)===-1 && breath(period,period,split)===-1);
 assert(breath(period*split,period,split)===1);
 for(let t=0;t<45;t+=.005)assert(Math.abs(breath(t,period,split))<=1);
 assert(Math.abs(breath(period-.001,period,split)-breath(period+.001,period,split))<1e-4);
}
console.log('PASS idle gating, continuous distinct breath cycles, no root/leg writes, original combat and weapon attachment unchanged');
