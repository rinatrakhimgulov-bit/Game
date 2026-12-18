from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
prior=p.parent/'unity-duel-straight-support'
source=(prior/'DuelPreview.cs').read_text()
s=source
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('''            InitFoeStep();
            InitHeroStep();''','''            InitFoeStep();
            ApplyRightBootVariant();
            InitHeroStep();''')
pos=s.index('        void ResetFight()')
s=s[:pos]+r'''        void ApplyRightBootVariant(){
            if(!hero)return;
            foreach(var renderer in hero.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                var original=renderer.sharedMesh;
                if(!original)continue;
                string key=original.name.Replace('/','_').Replace('\\','_')+"_"+original.vertexCount;
                var variant=Resources.Load<Mesh>("IskazhenieBootHand/"+key);
                if(variant&&variant.vertexCount==original.vertexCount)renderer.sharedMesh=variant;
            }
        }
'''+s[pos:]
rep('''                    ApplyReferenceTorso(heroPhase,heroAttacks?GuardEnvelope(p):attack ? .35f:1f);
                    if(heroAttacks)ApplyReadyArms(heroPhase);''','''                    ApplyReferenceTorso(heroPhase,heroAttacks?GuardEnvelope(p):attack ? .35f:1f);
                    RestLeftArm(heroPhase);
                    if(heroAttacks)ApplyReadyArms(heroPhase);''')
pos=s.index('        void ApplyReadyArms')
s=s[:pos]+'''        void RestLeftArm(float p){
            if(!heroShoulderL||!heroShoulderR||!leftHand||!heroStage||!foeStage)return;
            float settled=1f-StepRamp(StepPhase(p,.015f,.22f));
            settled=Mathf.Max(settled,StepRamp(StepPhase(p,.73f,.98f)));
            if(settled<=.0001f)return;
            var arm=leftHand.position-heroShoulderL.position;
            if(arm.sqrMagnitude<.01f)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            var outward=Vector3.ProjectOnPlane(heroShoulderL.position-heroShoulderR.position,Vector3.up).normalized;
            var relaxed=(-Vector3.up+.07f*forward+.09f*outward).normalized;
            var delta=Quaternion.FromToRotation(arm,relaxed);
            // Turn at the shoulder; keep the local elbow, hand and fingers from the clip.
            heroShoulderL.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,21f*settled)*heroShoulderL.rotation;
        }
'''+s[pos:]
for a,b in [('        void ApplyHeroStep','        void LateUpdate'),('        void InitFoeStep','        void ApplyReferenceTorso'),('        void ApplyReadyArms','        void OnGUI')]:
    assert source.split(a,1)[1].split(b,1)[0]==s.split(a,1)[1].split(b,1)[0],a
(p/'DuelPreview.cs').write_text(s)
def sha(v):return hashlib.sha256(v.encode()).hexdigest()
v=(prior/'InstallStraightSupport.cs').read_text().replace('InstallStraightSupport','InstallBootAndHand').replace('StraightSupportUpdate','BootAndHandUpdate').replace('Straight Support','Boot and Hand').replace('straight-support','boot-hand')
v=re.sub(r'const string After="[^"]+";',f'const string After="{sha(s)}";',v)
alt=(p.parent/'unity-duel-compact-stance/DuelPreview.cs').read_text()
v=re.sub(r'static readonly string\[\] Bases=.*;', 'static readonly string[] Bases={"'+sha(source)+'","'+sha(alt)+'"};',v)
v=v.replace('not a verified Compact Stance or Reference Grounded version','not a verified Straight Support or Compact Stance version')
v=v.replace('                string backup=','                BakeRightBoot.Build();\n                string backup=')
(p/'InstallBootAndHand.cs').write_text(v)
paths={'Assets/Iskazhenie/Editor/InstallBootAndHand.cs':v.encode(),
       'Assets/Iskazhenie/Editor/BakeRightBoot.cs':(p/'BakeRightBoot.cs').read_bytes(),
       'Assets/Iskazhenie/BootAndHandUpdate/DuelPreview.txt':s.encode()}
dest=p/'ISKAZHENIE_Boot_And_Hand.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-boot-hand-v1:'+path).hex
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
print(dest.name,dest.stat().st_size,sha(source)[:12],sha(s)[:12])
