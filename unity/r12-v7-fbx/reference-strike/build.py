from pathlib import Path
import gzip, hashlib, io, re, tarfile, time, uuid

here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-upright'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        void ApplyHeroStep(float p){','        void ApplyHeroStep(float p,bool attacking){')
rep('''            var swing=forward*(.33f*lead)+Vector3.up*lift;
            var drive=forward*(.015f+.17f*body)+Vector3.up*(.031f*(1f-body)-.093f*body);''','''            float resume=StepRamp(StepPhase(p,.78f,1f));
            float idle=attacking?Mathf.Max(1f-StepRamp(StepPhase(p,.025f,.18f)),resume):1f;
            float age=(float)((attacking?start+(now-start)*resume:now)*.001);
            float sway=Mathf.Sin(age*1.52f)*idle;
            float crossSway=Mathf.Sin(age*1.17f+.55f)*idle;
            float microTime=Mathf.Repeat(age,5.6f);
            float microOut=StepPhase(microTime,1.9f,2.24f),microIn=StepPhase(microTime,3.8f,4.14f);
            float adjust=StepRamp(microOut)*(1f-StepRamp(microIn))*idle;
            float adjustLift=(StepLift(microOut)+StepLift(microIn))*idle;
            // Small, intermittent footing adjustment in idle; rear target stays planted.
            var swing=forward*(.38f*lead+.047f*adjust)+Vector3.up*(lift+.029f*adjustLift);
            var side=Vector3.Cross(Vector3.up,forward);
            var drive=forward*(.014f+.20f*body+.025f*sway)+side*(.021f*crossSway)
                +Vector3.up*(.020f*(1f-body)-.124f*body-.008f*Mathf.Abs(sway));''')
rep('            float yaw=heroTurnSign*(-8f*HeroCoil(p)+9f*HeroUnwind(p));','            float yaw=heroTurnSign*(-10f*HeroCoil(p)+12f*HeroUnwind(p));')
rep('                    ApplyHeroStep(heroPhase);','                    ApplyHeroStep(heroPhase,heroAttacks);')
a=s.index('        void ApplyReferenceTorso')
b=s.index('        void ApplyFoeIdle',a)
s=s[:a]+'''        void ApplyReferenceTorso(float p,float idleAmount){
            if(!heroStage||!foeStage||!heroSpine||!heroChest||!heroNeck)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float coil=HeroCoil(p),release=HeroUnwind(p),load=HeroLoad(p);
            float neutral=1f-Mathf.Max(coil,release,load);
            var leanAxis=Vector3.Cross(Vector3.up,forward);
            float seconds=(float)(now*.001);
            float breathe=Breath(seconds,3.52f,.42f)*idleAmount*neutral;
            float settle=Mathf.Sin(seconds*.84f+.42f)*idleAmount*neutral;
            if(heroShoulderL&&heroShoulderR){
                var shoulders=(heroShoulderL.position+heroShoulderR.position)*.5f-heroSpine.position;
                if(shoulders.sqrMagnitude>1e-5f){
                    // Match the side-on reference silhouette without moving the lower-body targets.
                    float pitch=7f+15f*load+4f*release+1.15f*breathe;
                    float actual=Mathf.Atan2(Vector3.Dot(shoulders,forward),Vector3.Dot(shoulders,Vector3.up))*Mathf.Rad2Deg;
                    TurnWorld(heroSpine,leanAxis,Mathf.Clamp(pitch-actual,-27f,27f));
                }
            }
            TurnWorld(heroSpine,forward,.85f*settle);
            TurnWorld(heroChest,Vector3.up,heroTurnSign*(-15f*coil+15f*release)+.7f*settle);
            TurnWorld(heroNeck,Vector3.up,heroTurnSign*(10f*coil-11f*release));
            TurnWorld(heroNeck,leanAxis,-4.2f*load-.9f*breathe);
        }
'''+s[b:]
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
prior2=hashlib.sha256((here.parent/'unity-duel-hero-step/DuelPreview.cs').read_bytes()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallSurvivorStance.cs').read_text()
installer=old.replace('InstallSurvivorStance','InstallReferenceStrike').replace('Apply Survivor Stance','Apply Reference Strike').replace('Survivor Stance','Reference Strike').replace('SurvivorStanceUpdate','ReferenceStrikeUpdate').replace('before-survivor-stance','before-reference-strike').replace('DuelPreview.survivor-stance.staged','DuelPreview.reference-strike.staged').replace('verified Lunge Joint Fix or Survivor Step base','verified Survivor Stance or Survivor Step base')
for key,value in [('Before',before),('Alternate',prior2),('After',after)]:
    installer=re.sub(fr'const string {key}="[^"]+";',f'const string {key}="{value}";',installer)
(here/'InstallReferenceStrike.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallReferenceStrike.cs':installer.encode(),'Assets/Iskazhenie/ReferenceStrikeUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Reference_Strike.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-reference-strike-v1:'+path).hex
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
