from pathlib import Path
import gzip, hashlib, io, re, tarfile, time, uuid

here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-lunge-fix'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        int framedWidth,framedHeight;', '''        int framedWidth,framedHeight;
        Vector3 heroRestRoot,heroRestL,heroRestR,heroRestPoleL,heroRestPoleR;
        Quaternion heroRestLRotation,heroRestRRotation;
        float heroRestFlexL,heroRestFlexR;
        Transform[] heroLowerBones;
        Vector3[] heroLowerPositions;
        Quaternion[] heroLowerRotations;
        bool heroStepReady;''')
rep('            InitFoeStep();\n            ResetFight();','            InitFoeStep();\n            InitHeroStep();\n            ResetFight();')
rep('            if(foeStepReady&&foeStage)foeStage.position=foeRestRoot;','''            if(foeStepReady&&foeStage)foeStage.position=foeRestRoot;
            if(heroStepReady&&heroStage)heroStage.position=heroRestRoot;''')
rep('            if(centerSlash)ApplyWeightShift(heroAttacks?GuardEnvelope(p):1f);','''            if(centerSlash){
                if(heroAttacks&&heroStepReady)ApplyHeroStep(p);
                else ApplyWeightShift(heroAttacks?GuardEnvelope(p):1f);
            }''')
a=original.index('        void InitFoeStep')
b=original.index('        static float StepPhase',a)
init=original[a:b]
init=init[init.index('            foeStepReady='):]
a=init.index('            foeStepReady=')
b=init.index('            if(!foeStepReady)return;',a)
init=init[:a]+'''            heroStepReady=heroStage&&centerSlash&&heroPelvis&&legL&&kneeL&&footL&&legR&&kneeR&&footR;
'''+init[b:]
a=original.index('        void ApplyFoeStep')
b=original.index('        static float KneeAngle',a)
step=original[a:b]
def heroize(code):
    for old,new in [('foeLegL','legL'),('foeLegR','legR'),('foeKneeL','kneeL'),('foeKneeR','kneeR'),('foeFootL','footL'),('foeFootR','footR'),
        ('heroStage','opponentStage'),('foeStage','heroStage'),('opponentStage','foeStage'),('foeRest','heroRest'),('foeStepReady','heroStepReady'),
        ('foeLower','heroLower'),('ApplyFoeStep','ApplyHeroStep'),('PlanFoeStep','PlanHeroStep'),('Pose(foe,foeIdle,0);','Pose(hero,centerSlash,0);'),
        ('Bone(foe,"Root"),Bone(foe,"Pelvis")','Bone(hero,"Root"),heroPelvis'),
        ('Bone(foe,"Toe.L")','Bone(hero,"ball_l")'),('Bone(foe,"Toe.R")','Bone(hero,"ball_r")'),
        ('PlanScavengerKnee','PlanScavengerKnee'),('(.255f*lead)','(.28f*lead)'),('(.16f*body)','(.17f*body)'),('(.095f*body)','(.12f*body)')]:
        code=code.replace(old,new)
    return code
init='        void InitHeroStep(){\n'+heroize(init).replace('heroStepReady=foeStage','heroStepReady=heroStage')
step=heroize(step)
assert 'heroStepReady=heroStage&&centerSlash&&heroPelvis' in init and 'Pose(hero,centerSlash,0);' in init
assert 'foeStage.position-heroRestRoot' in step and 'heroStage.position=heroRestRoot+drive*scale;' in step
assert '(.28f*lead)' in step and '(.17f*body)' in step and '(.12f*body)' in step
at=s.index('        static void Pose(GameObject')
s=s[:at]+init+step+s[at:]
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallScavengerLungeFix.cs').read_text()
installer=old.replace('InstallScavengerLungeFix','InstallSurvivorStep').replace('Apply Scavenger Lunge Fix','Apply Survivor Step').replace('Scavenger Lunge','Survivor Step').replace('LungeFixUpdate','SurvivorStepUpdate').replace('before-lunge-joint-fix','before-survivor-step').replace('DuelPreview.lunge-joint-fix.staged','DuelPreview.survivor-step.staged').replace('verified Survivor Step base','verified Lunge Joint Fix base')
installer=re.sub(r'const string Before="[^"]+";',f'const string Before="{before}";',installer)
installer=re.sub(r'const string After="[^"]+";',f'const string After="{after}";',installer)
(here/'InstallSurvivorStep.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallSurvivorStep.cs':installer.encode(),'Assets/Iskazhenie/SurvivorStepUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Survivor_Step.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-survivor-step-v1:'+path).hex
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
for a,b in [('        void ResetFight','        void InitHeroStep'),('        void InitFoeStep','        void OnGUI'),('            if(weapon&&grip)','        static float UiScale')]:
    first=original.split(a,1)[1]
    old=first.split(b if b in first else '        static void Pose(GameObject',1)[0]
    assert old==s.split(a,1)[1].split(b,1)[0],a
print(dest.name,dest.stat().st_size,'base',before[:12],'updated',after[:12])
