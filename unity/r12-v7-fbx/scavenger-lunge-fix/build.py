from pathlib import Path
import gzip, hashlib, io, re, tarfile, time, uuid

here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-lunge'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        Vector3 foeRestRoot,foeRestL,foeRestR;','''        Vector3 foeRestRoot,foeRestL,foeRestR,foeRestPoleL,foeRestPoleR;
        float foeRestFlexL,foeRestFlexR;
        Transform[] foeLowerBones;
        Vector3[] foeLowerPositions;
        Quaternion[] foeLowerRotations;''')
rep('            foeRestLRotation=foeFootL.rotation;foeRestRRotation=foeFootR.rotation;','''            foeRestLRotation=foeFootL.rotation;foeRestRRotation=foeFootR.rotation;
            foeRestPoleL=RestKneePole(foeLegL,foeKneeL,foeFootL);
            foeRestPoleR=RestKneePole(foeLegR,foeKneeR,foeFootR);
            foeRestFlexL=KneeAngle(foeLegL.position,foeKneeL.position,foeFootL.position);
            foeRestFlexR=KneeAngle(foeLegR.position,foeKneeR.position,foeFootR.position);
            foeLowerBones=new[]{Bone(foe,"Root"),Bone(foe,"Pelvis"),foeLegL,foeKneeL,foeFootL,Bone(foe,"Toe.L"),
                foeLegR,foeKneeR,foeFootR,Bone(foe,"Toe.R")};
            foeLowerPositions=new Vector3[foeLowerBones.Length];
            foeLowerRotations=new Quaternion[foeLowerBones.Length];
            for(int i=0;i<foeLowerBones.Length;i++){
                var bone=foeLowerBones[i];
                if(!bone)continue;
                foeLowerPositions[i]=bone.localPosition;foeLowerRotations[i]=bone.localRotation;
            }''')
rep('''            float lift=.108f*StepLift(outward)+.074f*StepLift(back);''',
    '''            float lift=.077f*StepLift(outward)+.054f*StepLift(back);''')
rep('''            var swing=forward*(.35f*lead)+Vector3.up*lift;
            var drive=forward*(.23f*body)-Vector3.up*(.098f*body);
            var l=new FootGoal''','''            var swing=forward*(.255f*lead)+Vector3.up*lift;
            var drive=forward*(.16f*body)-Vector3.up*(.095f*body);
            // Keep the authored strike above the hips; do not fight its keys below them.
            for(int i=0;i<foeLowerBones.Length;i++){
                var bone=foeLowerBones[i];
                if(!bone)continue;
                bone.SetLocalPositionAndRotation(foeLowerPositions[i],foeLowerRotations[i]);
            }
            var l=new FootGoal''')
rep('''            kr=Vector3.zero;
            return PlanKnee(foeLegL.position,l,out kl)&&PlanKnee(foeLegR.position,r,out kr);
        }
        void ApplyFoeIdle''','''            kr=Vector3.zero;
            return PlanScavengerKnee(foeLegL,foeKneeL,foeFootL,l,foeRestPoleL,foeRestFlexL,out kl)&&
                PlanScavengerKnee(foeLegR,foeKneeR,foeFootR,r,foeRestPoleR,foeRestFlexR,out kr);
        }
        static float KneeAngle(Vector3 hip,Vector3 knee,Vector3 foot){
            return Vector3.Angle(hip-knee,foot-knee);
        }
        static Vector3 RestKneePole(Transform leg,Transform shin,Transform foot){
            var axis=(foot.position-leg.position).normalized;
            return Vector3.ProjectOnPlane(shin.position-leg.position,axis).normalized;
        }
        static bool PlanScavengerKnee(Transform leg,Transform shin,Transform foot,FootGoal goal,
            Vector3 restPole,float restFlex,out Vector3 knee){
            knee=Vector3.zero; var hip=leg.position;
            var span=goal.point-hip; float d=span.magnitude;
            if(d<=Mathf.Abs(goal.upper-goal.lower)+.00005f||d>=goal.upper+goal.lower-.00005f)return false;
            var axis=span/d;
            var pole=Vector3.ProjectOnPlane(restPole,axis);
            if(pole.sqrMagnitude<1e-10f)return false;
            float along=(goal.upper*goal.upper-goal.lower*goal.lower+d*d)/(2*d);
            float bend=Mathf.Sqrt(Mathf.Max(0,goal.upper*goal.upper-along*along));
            knee=hip+axis*along+pole.normalized*bend;
            float flex=KneeAngle(hip,knee,goal.point);
            if(flex<Mathf.Max(74f,restFlex-34f)||flex>Mathf.Min(168f,restFlex+25f))return false;
            var thighTurn=Quaternion.FromToRotation(shin.position-hip,knee-hip);
            var shinTurn=Quaternion.FromToRotation(thighTurn*(foot.position-shin.position),goal.point-knee);
            return Quaternion.Angle(shinTurn*thighTurn*foot.rotation,goal.rotation)<=37f;
        }
        void ApplyFoeIdle''')
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallScavengerLunge.cs').read_text()
installer=old.replace('InstallScavengerLunge','InstallScavengerLungeFix').replace('Apply Scavenger Lunge','Apply Scavenger Lunge Fix').replace('LungeUpdate','LungeFixUpdate').replace('before-scavenger-lunge','before-lunge-joint-fix').replace('DuelPreview.scavenger-lunge.staged','DuelPreview.lunge-joint-fix.staged').replace('verified Weight Shift base','verified Scavenger Lunge base')
installer=re.sub(r'const string Before="[^"]+";',f'const string Before="{before}";',installer)
installer=re.sub(r'const string After="[^"]+";',f'const string After="{after}";',installer)
(here/'InstallScavengerLungeFix.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallScavengerLungeFix.cs':installer.encode(),'Assets/Iskazhenie/LungeFixUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Lunge_Joint_Fix.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-lunge-joint-fix-v1:'+path).hex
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
for a,b in [('        void ResetFight','        static void Pose'), ('        void ApplyWeightShift','        void InitFoeStep'),('        void ApplyFoeIdle','        void OnGUI')]:
    assert original.split(a,1)[1].split(b,1)[0]==s.split(a,1)[1].split(b,1)[0],a
print(dest.name,dest.stat().st_size,'base',before[:12],'updated',after[:12])
