from pathlib import Path
import gzip, hashlib, io, re, tarfile, time, uuid

here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-hero-step'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        bool heroStepReady;','''        bool heroStepReady;
        Transform heroShoulderL,heroShoulderR;
        float heroTurnSign=1f;''')
rep('            heroRestRoot=heroStage.position;','''            heroRestRoot=heroStage.position;
            heroShoulderL=Bone(hero,"upperarm_l");heroShoulderR=Bone(hero,"upperarm_r");
            if(heroShoulderL&&heroShoulderR&&foeStage){
                var forward=Vector3.ProjectOnPlane(foeStage.position-heroRestRoot,Vector3.up).normalized;
                var side=heroShoulderR.position-heroShoulderL.position;
                heroTurnSign=Vector3.Dot(Vector3.Cross(Vector3.up,side),forward)<0?-1f:1f;
            }''')
rep('        void ApplyHeroStep(float p){','''        static float HeroCoil(float p){return StepRamp(StepPhase(p,.025f,.195f))*(1f-StepRamp(StepPhase(p,.205f,.352f)));}
        static float HeroUnwind(float p){return StepRamp(StepPhase(p,.23f,.37f))*(1f-StepRamp(StepPhase(p,.445f,.69f)));}
        static float HeroLoad(float p){return StepRamp(StepPhase(p,.10f,(float)TurnDuel.Contact))*(1f-StepRamp(StepPhase(p,.48f,.95f)));}
        void ApplyHeroStep(float p){''')
rep('''            float body=StepRamp(StepPhase(p,.10f,(float)TurnDuel.Contact))*(1f-StepRamp(StepPhase(p,.48f,.95f)));
            var swing=forward*(.28f*lead)+Vector3.up*lift;
            var drive=forward*(.17f*body)-Vector3.up*(.12f*body);''','''            float body=HeroLoad(p);
            var swing=forward*(.33f*lead)+Vector3.up*lift;
            var drive=forward*(.015f+.17f*body)+Vector3.up*(.031f*(1f-body)-.093f*body);
            var neutralL=heroRestL+forward*(leftLeads?-.055f:.09f);
            var neutralR=heroRestR+forward*(leftLeads?.09f:-.055f);
            float yaw=heroTurnSign*(-8f*HeroCoil(p)+9f*HeroUnwind(p));''')
rep('PlanHeroStep(1f,leftLeads,swing,drive,ref l,ref r,out var kl,out var kr)','PlanHeroStep(1f,leftLeads,swing,drive,neutralL,neutralR,yaw,ref l,ref r,out var kl,out var kr)')
rep('PlanHeroStep(mid,leftLeads,swing,drive,ref l,ref r,out _,out _)','PlanHeroStep(mid,leftLeads,swing,drive,neutralL,neutralR,yaw,ref l,ref r,out _,out _)')
rep('PlanHeroStep(low,leftLeads,swing,drive,ref l,ref r,out kl,out kr)','PlanHeroStep(low,leftLeads,swing,drive,neutralL,neutralR,yaw,ref l,ref r,out kl,out kr)')
rep('''            var l=new FootGoal(legL,kneeL,footL) { rotation=heroRestLRotation };''','''            heroPelvisRestRotation=heroPelvis.rotation;
            var l=new FootGoal(legL,kneeL,footL) { rotation=heroRestLRotation };''')
rep('        bool heroStepReady;','        bool heroStepReady;\n        Quaternion heroPelvisRestRotation;')
rep('''                    heroStage.position=heroRestRoot;
                    return;''','''                    heroStage.position=heroRestRoot;
                    heroPelvis.rotation=heroPelvisRestRotation;
                    return;''')
rep('''        bool PlanHeroStep(float scale,bool leftLeads,Vector3 swing,Vector3 drive,
            ref FootGoal l,ref FootGoal r,out Vector3 kl,out Vector3 kr){
            heroStage.position=heroRestRoot+drive*scale;
            l.point=heroRestL+(leftLeads?swing*scale:Vector3.zero);
            r.point=heroRestR+(!leftLeads?swing*scale:Vector3.zero);''','''        bool PlanHeroStep(float scale,bool leftLeads,Vector3 swing,Vector3 drive,
            Vector3 neutralL,Vector3 neutralR,float yaw,ref FootGoal l,ref FootGoal r,out Vector3 kl,out Vector3 kr){
            heroStage.position=heroRestRoot+drive*scale;
            heroPelvis.rotation=Quaternion.AngleAxis(yaw*scale,Vector3.up)*heroPelvisRestRotation;
            l.point=neutralL+(leftLeads?swing*scale:Vector3.zero);
            r.point=neutralR+(!leftLeads?swing*scale:Vector3.zero);''')
rep('''            if(centerSlash){
                if(heroAttacks&&heroStepReady)ApplyHeroStep(p);
                else ApplyWeightShift(heroAttacks?GuardEnvelope(p):1f);
            }
            if(centerSlash)ApplyGuard(heroAttacks?GuardEnvelope(p):1f,heroAttacks?GuardEnvelope(p):attack ? .32f:1f);''','''            if(centerSlash){
                if(heroStepReady){
                    float heroPhase=heroAttacks?p:0f;
                    ApplyHeroStep(heroPhase);
                    ApplyReferenceTorso(heroPhase,heroAttacks?GuardEnvelope(p):attack ? .35f:1f);
                }else {
                    ApplyWeightShift(heroAttacks?GuardEnvelope(p):1f);
                    ApplyGuard(heroAttacks?GuardEnvelope(p):1f,heroAttacks?GuardEnvelope(p):attack ? .32f:1f);
                }
            }''')
at=s.index('        void ApplyFoeIdle')
s=s[:at]+'''        void ApplyReferenceTorso(float p,float idleAmount){
            if(!heroStage||!foeStage||!heroSpine||!heroChest||!heroNeck)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float coil=HeroCoil(p), release=HeroUnwind(p), load=HeroLoad(p);
            float neutral=1f-Mathf.Max(coil,release,load);
            var leanAxis=Vector3.Cross(Vector3.up,forward);
            float sign=heroTurnSign;
            if(heroShoulderL&&heroShoulderR){
                var shoulders=(heroShoulderL.position+heroShoulderR.position)*.5f-heroSpine.position;
                if(shoulders.sqrMagnitude>1e-5f){
                    var upright=Quaternion.FromToRotation(shoulders,Vector3.up+forward*.028f);
                    heroSpine.rotation=Quaternion.RotateTowards(Quaternion.identity,upright,14f*neutral)*heroSpine.rotation;
                }
            }
            float seconds=(float)(now*.001);
            float breathe=Breath(seconds,3.52f,.42f)*idleAmount*neutral;
            float settle=Mathf.Sin(seconds*.84f+.42f)*idleAmount*neutral;
            TurnWorld(heroSpine,leanAxis,4.0f*load+3.1f*release+1.25f*breathe);
            TurnWorld(heroChest,Vector3.up,sign*(-14f*coil+13f*release)+.7f*settle);
            TurnWorld(heroChest,leanAxis,2.4f*release+.85f*breathe);
            TurnWorld(heroNeck,Vector3.up,sign*(10f*coil-11f*release));
            TurnWorld(heroNeck,leanAxis,-3.4f*load-.8f*breathe);
        }
'''+s[at:]
s=s.replace('leftLeads?.09f','leftLeads ? .09f')
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
prior2=hashlib.sha256((here.parent/'unity-duel-lunge-fix/DuelPreview.cs').read_bytes()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallSurvivorStep.cs').read_text()
installer=old.replace('InstallSurvivorStep','InstallSurvivorStance').replace('Apply Survivor Step','Apply Survivor Stance').replace('Survivor Step','Survivor Stance').replace('SurvivorStepUpdate','SurvivorStanceUpdate').replace('before-survivor-step','before-survivor-stance').replace('DuelPreview.survivor-step.staged','DuelPreview.survivor-stance.staged').replace('verified Lunge Joint Fix base','verified Lunge Joint Fix or Survivor Step base')
installer=re.sub(r'const string Before="[^"]+";',f'const string Before="{before}";\n        const string Alternate="{prior2}";',installer)
installer=re.sub(r'const string After="[^"]+";',f'const string After="{after}";',installer)
installer=installer.replace('if(before!=Before)','if(before!=Before&&before!=Alternate)')
(here/'InstallSurvivorStance.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallSurvivorStance.cs':installer.encode(),'Assets/Iskazhenie/SurvivorStanceUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Survivor_Stance.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-survivor-stance-v1:'+path).hex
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
    first=original.split(a,1)[1]
    old=first.split(b if b in first else '        void ApplyFoeIdle',1)[0]
    assert old==s.split(a,1)[1].split(b,1)[0],a
print(dest.name,dest.stat().st_size,'base options',before[:12],prior2[:12],'updated',after[:12])
