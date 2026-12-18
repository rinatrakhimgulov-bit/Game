const A=require('node:assert/strict');
const fs=require('node:fs');
const before=fs.readFileSync(__dirname+'/../unity-duel-idle/DuelPreview.cs','utf8');
const after=fs.readFileSync(__dirname+'/DuelPreview.cs','utf8');
const section=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+1));
A.equal(section(after,'        void ResetFight','        static void Pose'),section(before,'        void ResetFight','        static void Pose'));
A.equal(section(after,'        void ApplyFoeIdle','        void OnGUI'),section(before,'        void ApplyFoeIdle','        void OnGUI'));
A.equal(section(after,'            if(weapon&&grip)','        static float UiScale'),section(before,'            if(weapon&&grip)','        static float UiScale'));
const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), mul=(a,s)=>a.map(x=>x*s);
const dot=(a,b)=>a.reduce((r,x,i)=>r+x*b[i],0), len=a=>Math.hypot(...a);
function solve(hip,foot,knee,c1,c2){
 const v=sub(foot,hip), d=len(v);
 if(d>=c1+c2-.00005||d<=Math.abs(c1-c2)+.00005)return null;
 const n=mul(v,1/d), u=sub(knee,hip), pole=sub(u,mul(n,dot(u,n)));
 if(len(pole)<1e-5)return null;
 const a=(c1*c1-c2*c2+d*d)/(2*d), h=Math.sqrt(Math.max(0,c1*c1-a*a));
 return add(add(hip,mul(n,a)),mul(pole,h/len(pole)));
}
let frames=0,worst=0,fallback=0;
for(const sign of [-1,1]) for(const ext of [.10,.135,.16]){
 const h=[.133*sign,.92,0], k=[.14*sign,.55,ext], f=[.21*sign,.262,sign===1?.26:-.24];
 const c1=len(sub(k,h)),c2=len(sub(f,k));
 for(let n=0;n<360;n++){
  const t=n/60,x=2*Math.PI*t/5.6;
  const delta=[.023*Math.sin(x),-.009+.005*Math.cos(2*x),.033*Math.sin(x+.46)];
  let a=add(h,delta),b=solve(a,f,k,c1,c2);
  if(!b){
   fallback++;let low=0,high=1;
   for(let i=0;i<9;i++){
    const m=(low+high)/2,tgt=add(h,mul(delta,m));
    if(solve(tgt,f,k,c1,c2))low=m;else high=m;
   }
   a=add(h,mul(delta,low));b=solve(a,f,k,c1,c2);
  }
  A(b,'unreachable stance');frames++;
  worst=Math.max(worst,Math.abs(c1-len(sub(a,b))),Math.abs(c2-len(sub(b,f))));
 }
}
A(worst<1e-9);
for(const s of ['FootGoal','PlanKnee','CommitLeg','foot.rotation=goal.rotation','ApplyWeightShift(heroAttacks?GuardEnvelope(p):1f);'])A(after.includes(s),s);
console.log('PASS',frames,'two-link test frames; leg length residual',worst,'limited',[fallback]);
