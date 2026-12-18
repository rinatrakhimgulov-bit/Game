from pathlib import Path
import gzip, hashlib, io, tarfile, time, uuid

here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-idle'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        int framedWidth,framedHeight;','''        int framedWidth,framedHeight;
        Transform heroPelvis,legL,kneeL,footL,legR,kneeR,footR;''')
rep('            ResetFight();\n        }','''            heroPelvis=Bone(hero,"pelvis");
            legL=Bone(hero,"thigh_l");kneeL=Bone(hero,"calf_l");footL=Bone(hero,"foot_l");
            legR=Bone(hero,"thigh_r");kneeR=Bone(hero,"calf_r");footR=Bone(hero,"foot_r");
            ResetFight();
        }''')
rep('            if(centerSlash)ApplyGuard(','''            if(centerSlash)ApplyWeightShift(heroAttacks?GuardEnvelope(p):1f);
            if(centerSlash)ApplyGuard(''')
at=s.index('        void ApplyFoeIdle')
s=s[:at]+'''        struct FootGoal {
            public Vector3 point,knee;
            public Quaternion rotation;
            public float upper,lower;
            public FootGoal(Transform leg,Transform shin,Transform foot) {
                point=foot.position; knee=shin.position; rotation=foot.rotation;
                upper=Vector3.Distance(leg.position,knee); lower=Vector3.Distance(knee,point);
            }
        }
        static bool PlanKnee(Vector3 hip,FootGoal goal,out Vector3 knee){
            knee=Vector3.zero;
            var span=goal.point-hip; float d=span.magnitude;
            if(d<=Mathf.Abs(goal.upper-goal.lower)+.00005f||d>=goal.upper+goal.lower-.00005f)return false;
            var axis=span/d;
            var pole=Vector3.ProjectOnPlane(goal.knee-hip,axis);
            if(pole.sqrMagnitude<1e-10f)return false;
            float along=(goal.upper*goal.upper-goal.lower*goal.lower+d*d)/(2*d);
            float bend=Mathf.Sqrt(Mathf.Max(0,goal.upper*goal.upper-along*along));
            knee=hip+axis*along+pole.normalized*bend;
            return true;
        }
        static void CommitLeg(Transform leg,Transform shin,Transform foot,FootGoal goal,Vector3 knee){
            leg.rotation=Quaternion.FromToRotation(shin.position-leg.position,knee-leg.position)*leg.rotation;
            shin.rotation=Quaternion.FromToRotation(foot.position-shin.position,goal.point-shin.position)*shin.rotation;
            foot.rotation=goal.rotation;
        }
        void ApplyWeightShift(float amount){
            if(amount<.001f||!heroStage||!foeStage||!heroPelvis||!legL||!kneeL||!footL||!legR||!kneeR||!footR)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            var side=Vector3.Cross(Vector3.up,forward);
            float seconds=(float)(now*.001);
            float phase=2f*Mathf.PI*seconds/5.6f;
            var shift=(side*(.023f*Mathf.Sin(phase))+
                forward*(.033f*Mathf.Sin(phase+.46f))+
                Vector3.up*(-.009f+.005f*Mathf.Cos(2f*phase)))*amount;
            // Keep the sampled foot targets in world coordinates, including each sole orientation.
            // If either leg cannot reach, use less pelvis displacement; never drag a foot to fit.
            var l=new FootGoal(legL,kneeL,footL); var r=new FootGoal(legR,kneeR,footR);
            var original=heroPelvis.position;
            heroPelvis.position=original+shift;
            Vector3 kl=Vector3.zero, kr=Vector3.zero;
            if(!(PlanKnee(legL.position,l,out kl)&&PlanKnee(legR.position,r,out kr))){
                float low=0f, high=1f;
                for(int i=0;i<9;i++){
                    float mid=(low+high)*.5f;
                    heroPelvis.position=original+shift*mid;
                    if(PlanKnee(legL.position,l,out _)&&PlanKnee(legR.position,r,out _))low=mid;
                    else high=mid;
                }
                heroPelvis.position=original+shift*low;
                if(!(PlanKnee(legL.position,l,out kl)&&PlanKnee(legR.position,r,out kr))){
                    heroPelvis.position=original;
                    return;
                }
            }
            CommitLeg(legL,kneeL,footL,l,kl);CommitLeg(legR,kneeR,footR,r,kr);
        }
'''+s[at:]
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallLivingIdle.cs').read_text()
import re
installer=old.replace('InstallLivingIdle','InstallWeightShift').replace('Apply Living Idle','Apply Weight Shift').replace('Living Idle','Weight Shift').replace('IdleUpdate','WeightUpdate').replace('before-idle','before-weight-shift').replace('DuelPreview.staged','DuelPreview.weight-shift.staged').replace('verified R2 base','verified Living Idle base')
installer=re.sub(r'const string Before="[^"]+";',f'const string Before="{before}";',installer)
installer=re.sub(r'const string After="[^"]+";',f'const string After="{after}";',installer)
(here/'InstallWeightShift.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallWeightShift.cs':installer.encode(),'Assets/Iskazhenie/WeightUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Weight_Shift.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-weight-shift-v1:'+path).hex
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
print(dest.name,dest.stat().st_size,'base',before[:12],'updated',after[:12])
