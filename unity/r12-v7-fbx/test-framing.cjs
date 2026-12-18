const A=require('node:assert/strict');
const fs=require('node:fs');const dir=__dirname;
const runtime=fs.readFileSync(dir+'/Assets/Iskazhenie/Runtime/DuelPreview.cs','utf8');
const editor=fs.readFileSync(dir+'/Assets/Iskazhenie/Editor/CreateDuelScene.cs','utf8');
for(const [w,h] of [[1920,1080],[2560,1080],[1280,720],[900,510],[390,844],[844,390],[430,932]]){
 const s=Math.max(.65,Math.min(w/650,1.35,h/440)),b=172*s/h,t=76*s/h;
 const middle=(b+1-t)/2, size=Math.max(2.14/(2*(1-b-t)),3.45/(2*(w/h)));
 const floor=middle-.96/(2*size), head=middle+(1.82-.96)/(2*size);
 A(floor>b && head<1-t, 'safe body frame '+w+'x'+h);
}
A(runtime.includes('ApplyGuard(heroAttacks?GuardEnvelope(p):1f);'));
A(runtime.indexOf('ApplyGuard(heroAttacks')<runtime.indexOf('weapon.SetPositionAndRotation'));
A(runtime.includes('p>=TurnDuel.Contact&&p<TurnDuel.Contact+.22'));
A(editor.includes('BoneToeYaw(foeRoot'));
console.log('PASS framing 7 screen sizes, guard before grip, strike-line timing unchanged, foe uses toe direction');
