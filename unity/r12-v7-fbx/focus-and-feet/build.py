from pathlib import Path
import gzip, hashlib, io, re, tarfile, time, uuid

here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-reference-strike'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        float heroTurnSign=1f;', '''        float heroTurnSign=1f;
        Vector3 heroFaceDirectionLocal;''')
rep('''            heroRestFlexR=KneeAngle(legR.position,kneeR.position,footR.position);
            heroLowerBones=''', '''            heroRestFlexR=KneeAngle(legR.position,kneeR.position,footR.position);
            CalibrateHeroFocusAndFeet();
            heroLowerBones=''')
rep('''            if(weapon&&grip)weapon.SetPositionAndRotation(grip.position,grip.rotation);''','''            ApplyHeroFocus(heroAttacks?p:0f);
            if(weapon&&grip)weapon.SetPositionAndRotation(grip.position,grip.rotation);''')
at=s.index('        void ApplyFoeIdle')
s=s[:at]+'''        void CalibrateHeroFocusAndFeet(){
            if(!foeStage||!heroStage)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroRestRoot,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            var toeL=Bone(hero,"ball_l");var toeR=Bone(hero,"ball_r");
            if(!toeL||!toeR)return;
            var aimL=Vector3.ProjectOnPlane(toeL.position-footL.position,Vector3.up).normalized;
            var aimR=Vector3.ProjectOnPlane(toeR.position-footR.position,Vector3.up).normalized;
            var face=(aimL+aimR).normalized;
            if(Vector3.Dot(face,forward)<.5f)face=forward;
            if(heroNeck)heroFaceDirectionLocal=heroNeck.InverseTransformDirection(face);
            if(aimL.sqrMagnitude<.1f||aimR.sqrMagnitude<.1f)return;
            bool leftLeads=Vector3.Dot(heroRestL-heroRestR,forward)>=0f;
            var neutralL=heroRestL+forward*(leftLeads?-.055f:.09f);
            var neutralR=heroRestR+forward*(leftLeads ? .09f:-.055f);
            var midpoint=(neutralL+neutralR)*.5f;
            var desiredL=leftLeads?forward:Vector3.ProjectOnPlane(midpoint-neutralL,Vector3.up).normalized;
            var desiredR=!leftLeads?forward:Vector3.ProjectOnPlane(midpoint-neutralR,Vector3.up).normalized;
            float limitL=leftLeads?26f:19f,limitR=leftLeads?19f:26f;
            float yawL=Mathf.Clamp(Vector3.SignedAngle(aimL,desiredL,Vector3.up),-limitL,limitL);
            float yawR=Mathf.Clamp(Vector3.SignedAngle(aimR,desiredR,Vector3.up),-limitR,limitR);
            heroRestLRotation=Quaternion.AngleAxis(yawL,Vector3.up)*heroRestLRotation;
            heroRestRRotation=Quaternion.AngleAxis(yawR,Vector3.up)*heroRestRRotation;
            // Keep the intended knee side in the same family as the toe direction.
            heroRestPoleL=Quaternion.AngleAxis(.48f*yawL,Vector3.up)*heroRestPoleL;
            heroRestPoleR=Quaternion.AngleAxis(.48f*yawR,Vector3.up)*heroRestPoleR;
        }
        void ApplyHeroFocus(float p){
            if(!heroNeck||!foeHeadIdle||!foeChestIdle||heroHp<=0||heroFaceDirectionLocal.sqrMagnitude<.1f)return;
            float prepared=HeroCoil(p),strike=HeroUnwind(p);
            var target=Vector3.Lerp(foeHeadIdle.position,foeChestIdle.position,.20f+.31f*prepared+.16f*strike);
            var direction=target-heroNeck.position;
            if(direction.sqrMagnitude<.015f)return;
            var current=heroNeck.TransformDirection(heroFaceDirectionLocal);
            var delta=Quaternion.FromToRotation(current,direction.normalized);
            heroNeck.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,36f)*heroNeck.rotation;
        }
'''+s[at:]
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
prior2=hashlib.sha256((here.parent/'unity-duel-upright/DuelPreview.cs').read_bytes()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallReferenceStrike.cs').read_text()
installer=old.replace('InstallReferenceStrike','InstallFocusAndFeet').replace('Apply Reference Strike','Apply Focus and Feet').replace('Reference Strike','Focus and Feet').replace('ReferenceStrikeUpdate','FocusAndFeetUpdate').replace('before-reference-strike','before-focus-and-feet').replace('DuelPreview.reference-strike.staged','DuelPreview.focus-and-feet.staged').replace('verified Survivor Stance or Survivor Step base','verified Reference Strike or Survivor Stance base')
for key,value in [('Before',before),('Alternate',prior2),('After',after)]:
    installer=re.sub(fr'const string {key}="[^"]+";',f'const string {key}="{value}";',installer)
(here/'InstallFocusAndFeet.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallFocusAndFeet.cs':installer.encode(),'Assets/Iskazhenie/FocusAndFeetUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Focus_and_Feet.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-focus-and-feet-v1:'+path).hex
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
