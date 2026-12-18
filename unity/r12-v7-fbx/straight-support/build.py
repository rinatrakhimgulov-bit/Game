from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
prior=p.parent/'unity-duel-compact-stance'
source=(prior/'DuelPreview.cs').read_text()
s=source
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
assert s.count('yaw,roll,poleL,poleR,ref l,ref r')==3
s=s.replace('yaw,roll,poleL,poleR,ref l,ref r','yaw,roll,relaxed,poleL,poleR,ref l,ref r')
rep('float yaw,float roll,Vector3 poleL','float yaw,float roll,float relaxed,Vector3 poleL')
rep("""            kr=Vector3.zero;
            return PlanScavengerKnee(legL,kneeL,footL,l,poleL,heroRestFlexL,out kl)&&
                PlanScavengerKnee(legR,kneeR,footR,r,poleR,heroRestFlexR,out kr);
        }
        static void Pose""",
    """            float relaxWeight=StepRamp(Mathf.Clamp01(relaxed));
            if(relaxWeight>.0001f)FitUprightPelvis(l,r,relaxWeight);
            kr=Vector3.zero;
            return PlanScavengerKnee(legL,kneeL,footL,l,poleL,heroRestFlexL,out kl)&&
                PlanScavengerKnee(legR,kneeR,footR,r,poleR,heroRestFlexR,out kr,168f+9.5f*relaxWeight);
        }
        static float UprightHipOffset(Vector3 hip,FootGoal goal,float kneeAngle){
            var leg=hip-goal.point;
            float targetDistance2=goal.upper*goal.upper+goal.lower*goal.lower
                -2f*goal.upper*goal.lower*Mathf.Cos(kneeAngle*Mathf.Deg2Rad);
            float horizontal2=leg.x*leg.x+leg.z*leg.z;
            return Mathf.Sqrt(Mathf.Max(.035f,targetDistance2-horizontal2))-leg.y;
        }
        static float ApparentKneeAngle(Vector3 hip,FootGoal goal){
            float d2=(hip-goal.point).sqrMagnitude;
            float cosine=(goal.upper*goal.upper+goal.lower*goal.lower-d2)/(2f*goal.upper*goal.lower);
            return Mathf.Acos(Mathf.Clamp(cosine,-1f,1f))*Mathf.Rad2Deg;
        }
        void FitUprightPelvis(FootGoal l,FootGoal r,float weight){
            // Blend the bend targets, not the fourth iteration's remaining error.
            float leftTarget=Mathf.Min(Mathf.Lerp(ApparentKneeAngle(legL.position,l),153f,weight),167.5f);
            float rightTarget=Mathf.Min(Mathf.Lerp(ApparentKneeAngle(legR.position,r),175.5f,weight),167.5f+8.5f*weight);
            for(int i=0;i<4;i++){
                float dl=UprightHipOffset(legL.position,l,leftTarget);
                float dr=UprightHipOffset(legR.position,r,rightTarget);
                float rise=Mathf.Clamp((dl+dr)*.5f,-.05f,.05f);
                var hipLine=Vector3.ProjectOnPlane(legL.position-legR.position,Vector3.up);
                float span=hipLine.magnitude;
                if(span<.025f)return;
                float roll=Mathf.Clamp(Mathf.Atan2(dl-dr,span)*Mathf.Rad2Deg,-9f,9f);
                heroStage.position+=Vector3.up*rise;
                var axis=Vector3.Cross(hipLine,Vector3.up).normalized;
                heroPelvis.rotation=Quaternion.AngleAxis(roll,axis)*heroPelvis.rotation;
            }
        }
        static void Pose""")
rep('Vector3 restPole,float restFlex,out Vector3 knee){','Vector3 restPole,float restFlex,out Vector3 knee,float safeExtension=168f){')
rep('flex>Mathf.Min(168f,restFlex+25f)','flex>Mathf.Min(safeExtension,restFlex+25f)')
for a,b in [('        void LateUpdate','        static float UiScale'),('        void ApplyReferenceTorso','        void OnGUI')]:
    assert source.split(a,1)[1].split(b,1)[0]==s.split(a,1)[1].split(b,1)[0],a
(p/'DuelPreview.cs').write_text(s)
def sha(v):return hashlib.sha256(v.encode()).hexdigest()
v=(prior/'InstallCompactStance.cs').read_text().replace('InstallCompactStance','InstallStraightSupport').replace('CompactStanceUpdate','StraightSupportUpdate').replace('Compact Stance','Straight Support').replace('compact-stance','straight-support')
v=re.sub(r'const string After="[^"]+";',f'const string After="{sha(s)}";',v)
alt=(p.parent/'unity-duel-reference-grounded/DuelPreview.cs').read_text()
v=re.sub(r'static readonly string\[\] Bases=.*;', 'static readonly string[] Bases={"'+sha(source)+'","'+sha(alt)+'"};',v)
v=v.replace('not a verified Screen Stance or Direct Strike version','not a verified Compact Stance or Reference Grounded version')
(p/'InstallStraightSupport.cs').write_text(v)
paths={'Assets/Iskazhenie/Editor/InstallStraightSupport.cs':v.encode(),
       'Assets/Iskazhenie/StraightSupportUpdate/DuelPreview.txt':s.encode()}
dest=p/'ISKAZHENIE_Straight_Support.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-straight-support-v1:'+path).hex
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
