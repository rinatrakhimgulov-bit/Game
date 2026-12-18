from pathlib import Path
import gzip, hashlib, io, re, tarfile, time, uuid

here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-weight'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        int framedWidth,framedHeight;', '''        int framedWidth,framedHeight;
        Transform foeLegL,foeKneeL,foeFootL,foeLegR,foeKneeR,foeFootR;
        Vector3 foeRestRoot,foeRestL,foeRestR;
        Quaternion foeRestLRotation,foeRestRRotation;
        bool foeStepReady;''')
rep('            ResetFight();\n        }','''            InitFoeStep();
            ResetFight();
        }''')
rep('            if(Screen.width!=framedWidth||Screen.height!=framedHeight)FrameCamera();','''            if(Screen.width!=framedWidth||Screen.height!=framedHeight)FrameCamera();
            if(foeStepReady&&foeStage)foeStage.position=foeRestRoot;''')
rep('            if(foeAttacks) Pose(foe,evt.Combo!=null&&foeHeavy?foeHeavy:foeClaw,p);','''            if(foeAttacks){
                var strike=evt.Combo!=null&&foeHeavy?foeHeavy:foeClaw;
                Pose(foe,strike,p);
                if(strike)ApplyFoeStep(p);
            }''')
at=s.index('        void ApplyFoeIdle')
s=s[:at]+'''        void InitFoeStep(){
            foeLegL=Bone(foe,"Thigh.L");foeKneeL=Bone(foe,"Shin.L");foeFootL=Bone(foe,"Foot.L");
            foeLegR=Bone(foe,"Thigh.R");foeKneeR=Bone(foe,"Shin.R");foeFootR=Bone(foe,"Foot.R");
            foeStepReady=foeStage&&foeIdle&&foeLegL&&foeKneeL&&foeFootL&&foeLegR&&foeKneeR&&foeFootR;
            if(!foeStepReady)return;
            Pose(foe,foeIdle,0);
            foeRestRoot=foeStage.position;
            foeRestL=foeFootL.position;foeRestR=foeFootR.position;
            foeRestLRotation=foeFootL.rotation;foeRestRRotation=foeFootR.rotation;
        }
        static float StepPhase(float p,float start,float end){return Mathf.Clamp01((p-start)/(end-start));}
        static float StepRamp(float x){return x*x*(3f-2f*x);}
        static float StepLift(float x){return 16f*x*x*(1f-x)*(1f-x);}
        void ApplyFoeStep(float p){
            if(!foeStepReady||!heroStage||!foeStage)return;
            var forward=Vector3.ProjectOnPlane(heroStage.position-foeRestRoot,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            bool leftLeads=Vector3.Dot(foeRestL-foeRestR,forward)>=0f;
            float outward=StepPhase(p,.075f,.335f), back=StepPhase(p,.63f,.955f);
            float lead=StepRamp(outward)*(1f-StepRamp(back));
            float lift=.108f*StepLift(outward)+.074f*StepLift(back);
            float body=StepRamp(StepPhase(p,.10f,(float)TurnDuel.Contact))*(1f-StepRamp(StepPhase(p,.48f,.95f)));
            var swing=forward*(.35f*lead)+Vector3.up*lift;
            var drive=forward*(.23f*body)-Vector3.up*(.098f*body);
            var l=new FootGoal(foeLegL,foeKneeL,foeFootL) { rotation=foeRestLRotation };
            var r=new FootGoal(foeLegR,foeKneeR,foeFootR) { rotation=foeRestRRotation };
            if(!PlanFoeStep(1f,leftLeads,swing,drive,ref l,ref r,out var kl,out var kr)){
                float low=0f, high=1f;
                for(int i=0;i<9;i++){
                    float mid=(low+high)*.5f;
                    if(PlanFoeStep(mid,leftLeads,swing,drive,ref l,ref r,out _,out _))low=mid;
                    else high=mid;
                }
                if(!PlanFoeStep(low,leftLeads,swing,drive,ref l,ref r,out kl,out kr)){
                    foeStage.position=foeRestRoot;
                    return;
                }
            }
            CommitLeg(foeLegL,foeKneeL,foeFootL,l,kl);
            CommitLeg(foeLegR,foeKneeR,foeFootR,r,kr);
        }
        bool PlanFoeStep(float scale,bool leftLeads,Vector3 swing,Vector3 drive,
            ref FootGoal l,ref FootGoal r,out Vector3 kl,out Vector3 kr){
            foeStage.position=foeRestRoot+drive*scale;
            l.point=foeRestL+(leftLeads?swing*scale:Vector3.zero);
            r.point=foeRestR+(!leftLeads?swing*scale:Vector3.zero);
            kr=Vector3.zero;
            return PlanKnee(foeLegL.position,l,out kl)&&PlanKnee(foeLegR.position,r,out kr);
        }
'''+s[at:]
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallWeightShift.cs').read_text()
installer=old.replace('InstallWeightShift','InstallScavengerLunge').replace('Apply Weight Shift','Apply Scavenger Lunge').replace('Weight Shift','Scavenger Lunge').replace('WeightUpdate','LungeUpdate').replace('before-weight-shift','before-scavenger-lunge').replace('DuelPreview.weight-shift.staged','DuelPreview.scavenger-lunge.staged').replace('verified Living Idle base','verified Weight Shift base')
installer=re.sub(r'const string Before="[^"]+";',f'const string Before="{before}";',installer)
installer=re.sub(r'const string After="[^"]+";',f'const string After="{after}";',installer)
(here/'InstallScavengerLunge.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallScavengerLunge.cs':installer.encode(),'Assets/Iskazhenie/LungeUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Scavenger_Lunge.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-scavenger-lunge-v1:'+path).hex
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
