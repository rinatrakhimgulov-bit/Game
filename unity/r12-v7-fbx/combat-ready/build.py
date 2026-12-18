from pathlib import Path
import gzip, hashlib, io, re, tarfile, time, uuid

here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-focus'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        Transform heroShoulderL,heroShoulderR;','        Transform heroShoulderL,heroShoulderR,heroElbowR,heroWristR;')
rep('            heroShoulderL=Bone(hero,"upperarm_l");heroShoulderR=Bone(hero,"upperarm_r");','''            heroShoulderL=Bone(hero,"upperarm_l");heroShoulderR=Bone(hero,"upperarm_r");
            heroElbowR=Bone(hero,"lowerarm_r");heroWristR=Bone(hero,"hand_r");''')
rep('            var drive=forward*(.014f+.20f*body+.025f*sway)+side*(.021f*crossSway)','            var drive=forward*(.014f+.20f*body+.025f*sway-.027f*HeroCoil(p))+side*(.021f*crossSway)')
rep('            float yaw=heroTurnSign*(-10f*HeroCoil(p)+12f*HeroUnwind(p));','            float yaw=heroTurnSign*(-12f*HeroCoil(p)+15f*HeroUnwind(p));')
rep('            Pose(hero,heroAttacks&&evt.Combo!=null&&centerCombo?centerCombo:centerSlash,heroAttacks?p:0);','            Pose(hero,heroAttacks&&evt.Combo!=null&&centerCombo?centerCombo:centerSlash,heroAttacks?HeroClipPhase(p):0f);')
rep('                    ApplyReferenceTorso(heroPhase,heroAttacks?GuardEnvelope(p):attack ? .35f:1f);','''                    ApplyReferenceTorso(heroPhase,heroAttacks?GuardEnvelope(p):attack ? .35f:1f);
                    ApplyReadyArms(heroPhase);''')
rep('            TurnWorld(heroChest,Vector3.up,heroTurnSign*(-15f*coil+15f*release)+.7f*settle);','            TurnWorld(heroChest,Vector3.up,heroTurnSign*(-6f*neutral-16f*coil+17f*release)+.7f*settle);')
at=s.index('        void CalibrateHeroFocusAndFeet')
s=s[:at]+'''        static float HeroClipPhase(float p){
            // Preserve the actual strike pose at contact (.37); delay and accelerate the weapon after body preload.
            if(p<.15f)return Mathf.Lerp(0f,.115f,StepPhase(p,0f,.15f));
            if(p<.235f)return Mathf.Lerp(.115f,.198f,StepPhase(p,.15f,.235f));
            if(p<.30f)return Mathf.Lerp(.198f,.265f,StepPhase(p,.235f,.30f));
            if(p<.37f)return Mathf.Lerp(.265f,.37f,StepPhase(p,.30f,.37f));
            if(p<.48f)return Mathf.Lerp(.37f,.49f,StepPhase(p,.37f,.48f));
            if(p<.75f)return Mathf.Lerp(.49f,.78f,StepPhase(p,.48f,.75f));
            return Mathf.Lerp(.78f,1f,StepPhase(p,.75f,1f));
        }
        void ApplyReadyArms(float p){
            if(!heroStage||!foeStage||!heroShoulderL||!heroShoulderR||!leftElbow||!leftHand||!heroElbowR||!heroWristR)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            var side=(heroShoulderR.position-heroShoulderL.position).normalized;
            if(forward.sqrMagnitude<.1f||side.sqrMagnitude<.1f)return;
            float coil=HeroCoil(p),load=HeroLoad(p),release=HeroUnwind(p);
            float calm=1f-Mathf.Max(coil,load,release);
            float l=Mathf.Clamp01(.84f*calm+.70f*coil);
            float free=1f-StepRamp(StepPhase(p,.235f,.312f))*(1f-StepRamp(StepPhase(p,.62f,.92f)));
            float r=Mathf.Clamp01(.86f*calm+.85f*coil)*free;
            var lead=heroShoulderL.position+forward*(.275f+.055f*coil)-Vector3.up*(.245f-.025f*coil)-side*.08f;
            var chamber=heroShoulderR.position-forward*(.045f+.265f*coil)-Vector3.up*(.365f-.16f*coil)+side*(.09f+.015f*coil);
            SetArmWrist(heroShoulderL,leftElbow,leftHand,lead,-side,l);
            SetArmWrist(heroShoulderR,heroElbowR,heroWristR,chamber,side,r);
        }
        static void SetArmWrist(Transform upper,Transform elbow,Transform wrist,Vector3 wanted,Vector3 outward,float weight){
            if(weight<.0002f)return;
            var shoulder=upper.position;var oldElbow=elbow.position;var originalWrist=wrist.position;
            var originalWristRotation=wrist.rotation;
            float a=Vector3.Distance(shoulder,oldElbow),b=Vector3.Distance(oldElbow,originalWrist);
            if(a<.03f||b<.03f)return;
            var span=Vector3.Lerp(originalWrist,wanted,weight)-shoulder;
            if(span.sqrMagnitude<1e-6f)return;
            var axis=span.normalized;
            float min=Mathf.Sqrt(Mathf.Max(0,a*a+b*b-2*a*b*Mathf.Cos(55f*Mathf.Deg2Rad)));
            float max=Mathf.Sqrt(Mathf.Max(0,a*a+b*b-2*a*b*Mathf.Cos(151f*Mathf.Deg2Rad)));
            float d=Mathf.Clamp(span.magnitude,min,max);
            var pole=Vector3.ProjectOnPlane(oldElbow-shoulder+outward*(.10f*weight)-Vector3.up*(.05f*weight),axis);
            if(pole.sqrMagnitude<1e-6f)return;
            float along=(a*a-b*b+d*d)/(2*d);
            float reach=Mathf.Sqrt(Mathf.Max(0,a*a-along*along));
            var newElbow=shoulder+axis*along+pole.normalized*reach;
            var newWrist=shoulder+axis*d;
            upper.rotation=Quaternion.FromToRotation(elbow.position-shoulder,newElbow-shoulder)*upper.rotation;
            elbow.rotation=Quaternion.FromToRotation(wrist.position-elbow.position,newWrist-elbow.position)*elbow.rotation;
            wrist.rotation=Quaternion.RotateTowards(wrist.rotation,originalWristRotation,46f*weight);
        }
'''+s[at:]
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
prior2=hashlib.sha256((here.parent/'unity-duel-reference-strike/DuelPreview.cs').read_bytes()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallFocusAndFeet.cs').read_text()
installer=old.replace('InstallFocusAndFeet','InstallCombatReady').replace('Apply Focus and Feet','Apply Combat Ready').replace('Focus and Feet','Combat Ready').replace('FocusAndFeetUpdate','CombatReadyUpdate').replace('before-focus-and-feet','before-combat-ready').replace('DuelPreview.focus-and-feet.staged','DuelPreview.combat-ready.staged').replace('verified Reference Strike or Survivor Stance base','verified Focus and Feet or Reference Strike base')
for key,value in [('Before',before),('Alternate',prior2),('After',after)]:
    installer=re.sub(fr'const string {key}="[^"]+";',f'const string {key}="{value}";',installer)
(here/'InstallCombatReady.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallCombatReady.cs':installer.encode(),'Assets/Iskazhenie/CombatReadyUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Combat_Ready.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-combat-ready-v1:'+path).hex
        d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;d.mode=0o755;tar.addfile(d)
        add(tar,g+'/pathname',path.encode());add(tar,g+'/asset.meta',f'fileFormatVersion: 2\nguid: {g}\n'.encode())
        add(tar,g+'/asset',data)
with tarfile.open(dest,mode='r:gz') as tar:
    found={}
    for m in tar.getmembers():
        if m.name.endswith('/pathname'):
            name=tar.extractfile(m).read().decode()
            found[name]=tar.extractfile(m.name.split('/')[0]+'/asset').read()
    assert found==paths
assert before!=after
for a,b in [('        void ResetFight','        void InitHeroStep'),('        void InitFoeStep','        void ApplyReferenceTorso'),('        void ApplyFoeIdle','        void OnGUI'),('            if(weapon&&grip)','        static float UiScale')]:
    assert original.split(a,1)[1].split(b,1)[0]==s.split(a,1)[1].split(b,1)[0],a
print(dest.name,dest.stat().st_size,'base options',before[:12],prior2[:12],'updated',after[:12])
