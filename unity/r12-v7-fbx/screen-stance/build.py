from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
prior=p.parent/'unity-duel-direct-strike'
source=(prior/'DuelPreview.cs').read_text()
s=source
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        Vector3 heroRelaxedPoleL,heroRelaxedPoleR;','''        Vector3 heroRelaxedPoleL,heroRelaxedPoleR;
        Vector3 heroSupportRollAxis;
        float heroSupportOpenYaw;''')
rep('''                +Vector3.up*(-.003f*(1f-body)-.074f*body-.005f*Mathf.Abs(sway));''',
    '''                +Vector3.up*(-.003f*(1f-body)-.074f*body-.005f*Mathf.Abs(sway)+.008f*(1f-lead));''')
rep('''            float yaw=heroTurnSign*(15f*HeroUnwind(p));
            // Lead foot turns in the air. The rear pivots around its planted anchor.
            float relaxed=1f-lead;''',
    '''            // Turn the hips with the planted right boot, not the boot by itself.
            // These offsets are exactly zero in the existing impact pose.
            float relaxed=1f-lead;
            float yaw=heroTurnSign*(15f*HeroUnwind(p))+heroSupportOpenYaw*relaxed;
            float roll=3.2f*relaxed;
            // Lead foot turns in the air. The rear pivots around its planted anchor.''')
assert s.count('yaw,poleL,poleR,ref l,ref r')==3
s=s.replace('yaw,poleL,poleR,ref l,ref r','yaw,roll,poleL,poleR,ref l,ref r')
rep('float yaw,Vector3 poleL,Vector3 poleR,ref FootGoal l','float yaw,float roll,Vector3 poleL,Vector3 poleR,ref FootGoal l')
rep('''            heroPelvis.rotation=Quaternion.AngleAxis(yaw*scale,Vector3.up)*heroPelvisRestRotation;''',
    '''            heroPelvis.rotation=Quaternion.AngleAxis(roll*scale,heroSupportRollAxis)
                *Quaternion.AngleAxis(yaw*scale,Vector3.up)*heroPelvisRestRotation;''')
a=s.index('            // Left/front aims at the opponent; rear stays pointed into the stance.')
b=s.index('            heroRelaxedLRotation=',a)
s=s[:a]+'''            // The right boot (weapon side) faces the player, not the midpoint
            // between the fighters or the projection between the two feet.
            var cameraForward=duelCamera?duelCamera.transform.forward:Vector3.forward;
            var screen=Vector3.ProjectOnPlane(-cameraForward,Vector3.up).normalized;
            if(screen.sqrMagnitude<.1f)screen=Vector3.Cross(forward,Vector3.up).normalized;
            var relaxedYawL=Mathf.Clamp(Vector3.SignedAngle(aimL,forward,Vector3.up),-30f,30f);
            var relaxedYawR=Mathf.Clamp(Vector3.SignedAngle(aimR,screen,Vector3.up),-44f,44f);
            heroSupportOpenYaw=Mathf.Clamp(Vector3.SignedAngle(forward,screen,Vector3.up),-90f,90f)*(12f/90f);
            var hipLateral=Vector3.ProjectOnPlane(legL.position-legR.position,Vector3.up).normalized;
            heroSupportRollAxis=Vector3.Cross(hipLateral,Vector3.down).normalized;
            if(heroSupportRollAxis.sqrMagnitude<.1f)heroSupportRollAxis=forward;
'''+s[b:]
rep('TurnWorld(heroChest,Vector3.up,heroTurnSign*(-13f*neutral+19f*release)+.7f*settle);',
    'TurnWorld(heroChest,Vector3.up,heroTurnSign*(-13f*neutral+19f*release)+.9f*heroSupportOpenYaw*neutral+.7f*settle);')
rep("""            var direction=target-heroNeck.position;
            if(direction.sqrMagnitude<.015f)return;
            var current=heroNeck.TransformDirection(heroFaceDirectionLocal);
            var delta=Quaternion.FromToRotation(current,direction.normalized);
            heroNeck.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,33f)*heroNeck.rotation;""",
    """            var direction=target-heroNeck.position;
            if(direction.sqrMagnitude<.015f)return;
            float openAtRest=1f-Mathf.Max(strike,HeroLoad(p));
            // Stay on the opponent in yaw; keep the chin slightly lowered at rest.
            float floorLook=Vector3.ProjectOnPlane(direction,Vector3.up).magnitude*.08f;
            direction-=Vector3.up*(Mathf.Max(0f,direction.y+floorLook)*openAtRest);
            var current=heroNeck.TransformDirection(heroFaceDirectionLocal);
            var delta=Quaternion.FromToRotation(current,direction.normalized);
            heroNeck.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,33f+12f*openAtRest)*heroNeck.rotation;""")
for a,b in [('        void LateUpdate','        static float UiScale'),('        void InitFoeStep','        void ApplyReferenceTorso'),
            ('        void PoseHeroDirect','        void CalibrateHeroFocusAndFeet'),('        void ApplyFoeIdle','        void OnGUI')]:
    assert source.split(a,1)[1].split(b,1)[0]==s.split(a,1)[1].split(b,1)[0],a
(p/'DuelPreview.cs').write_text(s)
def sha(v):return hashlib.sha256(v.encode()).hexdigest()
v=(prior/'InstallDirectStrike.cs').read_text().replace('InstallDirectStrike','InstallScreenStance').replace('DirectStrikeUpdate','ScreenStanceUpdate').replace('Direct Strike','Screen Stance').replace('direct-strike','screen-stance')
v=re.sub(r'const string After="[^"]+";',f'const string After="{sha(s)}";',v)
v=re.sub(r'static readonly string\[\] Bases=.*;', 'static readonly string[] Bases={"'+sha(source)+'"};',v)
v=v.replace('not a verified supported version','not the verified Direct Strike version')
(p/'InstallScreenStance.cs').write_text(v)
paths={'Assets/Iskazhenie/Editor/InstallScreenStance.cs':v.encode(),
       'Assets/Iskazhenie/ScreenStanceUpdate/DuelPreview.txt':s.encode()}
dest=p/'ISKAZHENIE_Screen_Stance.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-screen-stance-v1:'+path).hex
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
