from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
prior=p.parent/'unity-duel-authored-wrists'
original=(prior/'DuelPreview.Weighted.cs').read_text()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        void InitHeroStep(){','''        Transform[] heroPoseBones;
        Vector3[] heroPoseIdlePositions;
        Quaternion[] heroPoseIdleRotations;
        Quaternion heroRelaxedLRotation,heroRelaxedRRotation;
        Vector3 heroRelaxedPoleL,heroRelaxedPoleR;
        void InitHeroStep(){''')
rep('            Pose(hero,centerSlash,0);','''            Pose(hero,centerSlash,0);
            heroPoseBones=hero.GetComponentsInChildren<Transform>(true);
            heroPoseIdlePositions=new Vector3[heroPoseBones.Length];
            heroPoseIdleRotations=new Quaternion[heroPoseBones.Length];
            for(int i=0;i<heroPoseBones.Length;i++){
                heroPoseIdlePositions[i]=heroPoseBones[i].localPosition;
                heroPoseIdleRotations[i]=heroPoseBones[i].localRotation;
            }''')
rep('        static float HeroCoil(float p){return StepRamp(StepPhase(p,.025f,.195f))*(1f-StepRamp(StepPhase(p,.205f,.352f)));}\n','')
s=s.replace('float outward=StepPhase(p,.075f,.335f), back=StepPhase(p,.63f,.955f);','float outward=StepPhase(p,.055f,.325f), back=StepPhase(p,.63f,.955f);',1)
s=s.replace('float lift=.077f*StepLift(outward)+.054f*StepLift(back);','float lift=.031f*StepLift(outward)+.037f*StepLift(back);',1)
start=s.index('            float crossSway=',s.index('        void ApplyHeroStep'))
end=s.index('            // Keep the authored strike',start)
s=s[:start]+'''            var side=Vector3.Cross(Vector3.up,forward);
            float crossSway=Mathf.Sin(age*1.17f+.55f)*idle;
            var stanceSide=Vector3.ProjectOnPlane(heroRestL-heroRestR,Vector3.up);
            var outwardFoot=Vector3.ProjectOnPlane(leftLeads?stanceSide:-stanceSide,forward).normalized;
            var spread=forward*.10f+outwardFoot*.025f;
            // Keep the rear support at the old anchor. The lead foot starts wider and
            // only travels once it leaves the floor; the old contact anchor is exact.
            var swing=forward*(.32f*lead)+spread*(1f-lead)+Vector3.up*lift;
            var drive=forward*(.014f+.085f*(1f-body)+.17f*body+.012f*sway)+side*(.011f*crossSway)
                -outwardFoot*(.023f*(1f-body))
                +Vector3.up*(-.003f*(1f-body)-.074f*body-.005f*Mathf.Abs(sway));
            var neutralL=heroRestL+forward*(leftLeads?-.055f:.09f);
            var neutralR=heroRestR+forward*(leftLeads ? .09f:-.055f);
            float yaw=heroTurnSign*(15f*HeroUnwind(p));
            // Lead foot turns in the air. The rear pivots around its planted anchor.
            float relaxed=1f-lead;
            var poleL=Vector3.Slerp(heroRestPoleL,heroRelaxedPoleL,relaxed);
            var poleR=Vector3.Slerp(heroRestPoleR,heroRelaxedPoleR,relaxed);
'''+s[end:]
rep('''            var l=new FootGoal(legL,kneeL,footL) { rotation=heroRestLRotation };
            var r=new FootGoal(legR,kneeR,footR) { rotation=heroRestRRotation };''','''            var l=new FootGoal(legL,kneeL,footL) { rotation=Quaternion.Slerp(heroRestLRotation,heroRelaxedLRotation,relaxed) };
            var r=new FootGoal(legR,kneeR,footR) { rotation=Quaternion.Slerp(heroRestRRotation,heroRelaxedRRotation,relaxed) };''')
assert s.count('neutralL,neutralR,yaw,ref l,ref r')==3
s=s.replace('neutralL,neutralR,yaw,ref l,ref r','neutralL,neutralR,yaw,poleL,poleR,ref l,ref r')
rep('Vector3 neutralL,Vector3 neutralR,float yaw,ref FootGoal l,ref FootGoal r','Vector3 neutralL,Vector3 neutralR,float yaw,Vector3 poleL,Vector3 poleR,ref FootGoal l,ref FootGoal r')
rep('''            return PlanScavengerKnee(legL,kneeL,footL,l,heroRestPoleL,heroRestFlexL,out kl)&&
                PlanScavengerKnee(legR,kneeR,footR,r,heroRestPoleR,heroRestFlexR,out kr);''','''            return PlanScavengerKnee(legL,kneeL,footL,l,poleL,heroRestFlexL,out kl)&&
                PlanScavengerKnee(legR,kneeR,footR,r,poleR,heroRestFlexR,out kr);''')
rep('            Pose(hero,heroAttacks&&evt.Combo!=null&&centerCombo?centerCombo:centerSlash,heroAttacks?HeroClipPhase(p):0f);','''            var strike=heroAttacks&&evt.Combo!=null&&centerCombo?centerCombo:centerSlash;
            if(heroAttacks)PoseHeroDirect(strike,p);
            else Pose(hero,centerSlash,0f);''')
# The enemy strike variable lives in a nested scope of LateUpdate.
rep('''            var strike=heroAttacks&&evt.Combo!=null&&centerCombo?centerCombo:centerSlash;
            if(heroAttacks)PoseHeroDirect(strike,p);''','''            var heroClip=heroAttacks&&evt.Combo!=null&&centerCombo?centerCombo:centerSlash;
            if(heroAttacks)PoseHeroDirect(heroClip,p);''')
start=s.index('        static float HeroClipPhase')
end=s.index('        void ApplyReadyArms',start)
s=s[:start]+'''        void PoseHeroDirect(AnimationClip strike,float p){
            if(!strike)return;
            float impact=(float)TurnDuel.Contact;
            if(heroPoseBones==null){
                Pose(hero,strike,p);
                return;
            }
            // Drive from calm to the authored contact key, not through the clip's
            // discarded anticipation poses. Keep recoil after the contact.
            float mix=p<impact?StepRamp(StepPhase(p,.012f,impact)):1f-StepRamp(StepPhase(p,.71f,.985f));
            Pose(hero,strike,p<impact?impact:HeroClipPhase(p));
            if(mix>=1f)return;
            for(int i=0;i<heroPoseBones.Length;i++){
                var bone=heroPoseBones[i];
                if(!bone)continue;
                bone.SetLocalPositionAndRotation(
                    Vector3.Lerp(heroPoseIdlePositions[i],bone.localPosition,mix),
                    Quaternion.Slerp(heroPoseIdleRotations[i],bone.localRotation,mix));
            }
        }
        static float HeroClipPhase(float p){
            if(p<.48f)return Mathf.Lerp(.37f,.49f,StepPhase(p,.37f,.48f));
            if(p<.75f)return Mathf.Lerp(.49f,.78f,StepPhase(p,.48f,.75f));
            return Mathf.Lerp(.78f,1f,StepPhase(p,.75f,1f));
        }
'''+s[end:]
rep('float coil=HeroCoil(p),release=HeroUnwind(p),load=HeroLoad(p);','float release=HeroUnwind(p),load=HeroLoad(p);')
rep('float neutral=1f-Mathf.Max(coil,release,load);','float neutral=1f-Mathf.Max(release,load);')
rep('9f+12f*load+4f*release-2f*coil+1.15f*breathe','8f+13f*load+4f*release+1.15f*breathe')
rep('(-8f*neutral-19f*coil+19f*release)','(-13f*neutral+19f*release)')
a=s.index('        void ApplyReadyArms(');b=s.index('        static void SetArmWrist',a)
s=s[:a]+'''        void ApplyReadyArms(float p){
            if(!heroStage||!foeStage||!heroShoulderL||!heroShoulderR||!leftElbow||!leftHand)return;
            float release=HeroUnwind(p);
            if(release<.0002f)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            var side=(heroShoulderR.position-heroShoulderL.position).normalized;
            if(forward.sqrMagnitude<.1f||side.sqrMagnitude<.1f)return;
            var lead=heroShoulderL.position+forward*(.258f-.385f*release)
                -Vector3.up*(.202f+.035f*release)-side*.10f;
            SetArmWrist(heroShoulderL,leftElbow,leftHand,lead,-side,.42f*release);
        }
'''+s[b:]
rep('float prepared=HeroCoil(p),strike=HeroUnwind(p);','float strike=HeroUnwind(p);')
rep('.28f+.17f*prepared+.10f*strike','.28f+.10f*strike')
rep('            // Keep the intended knee side in the same family as the toe direction.','''            // Left/front aims at the opponent; rear stays pointed into the stance.
            var relaxedYawL=Mathf.Clamp(Vector3.SignedAngle(aimL,desiredL,Vector3.up),leftLeads?-30f:-35f,leftLeads?30f:35f);
            var relaxedYawR=Mathf.Clamp(Vector3.SignedAngle(aimR,desiredR,Vector3.up),!leftLeads?-30f:-35f,!leftLeads?30f:35f);
            heroRelaxedLRotation=Quaternion.AngleAxis(relaxedYawL-yawL,Vector3.up)*heroRestLRotation;
            heroRelaxedRRotation=Quaternion.AngleAxis(relaxedYawR-yawR,Vector3.up)*heroRestRRotation;
            heroRelaxedPoleL=Quaternion.AngleAxis(.68f*relaxedYawL,Vector3.up)*heroRestPoleL;
            heroRelaxedPoleR=Quaternion.AngleAxis(.68f*relaxedYawR,Vector3.up)*heroRestPoleR;
            // Keep the intended knee side in the same family as the toe direction.''')
# No changes to the enemy, controls, combat, or weapon linkage.
for a,b in [('        void ResetFight','        Transform[] heroPoseBones'),('        void InitFoeStep','        void ApplyReferenceTorso'),('        void ApplyFoeIdle','        void OnGUI'),('            if(foeAttacks)','        static float UiScale')]:
    if b=='        Transform[] heroPoseBones':
        assert original.split(a,1)[1].split('        void InitHeroStep',1)[0]==s.split(a,1)[1].split(b,1)[0]
    else:
        assert original.split(a,1)[1].split(b,1)[0]==s.split(a,1)[1].split(b,1)[0],a
(p/'DuelPreview.cs').write_text(s)
def sha(x):return hashlib.sha256(x.encode()).hexdigest()
bases=[original,(prior/'DuelPreview.Ready.cs').read_text(),
    (p.parent/'unity-duel-ready/DuelPreview.cs').read_text(),(p.parent/'unity-duel-weighted-strike/DuelPreview.cs').read_text()]
old=(prior/'InstallAuthoredWrists.cs').read_text()
v=old.replace('InstallAuthoredWrists','InstallDirectStrike').replace('AuthoredWristsUpdate','DirectStrikeUpdate').replace('Authored Wrists','Direct Strike').replace('authored-wrists','direct-strike')
v=re.sub(r'        const string (Payload|BeforeWeighted|BeforeReady)=.*\n','',v)
k=v.index('        static string Hash')
decl='        const string Payload="Assets/Iskazhenie/DirectStrikeUpdate/DuelPreview.txt";\n'
decl+=f'        const string After="{sha(s)}";\n'
decl+='        static readonly string[] Bases={'+','.join('"'+sha(b)+'"' for b in bases)+'};\n'
v=v[:k]+decl+v[k:]
a=v.index('                if(before==AfterWeighted');b=v.index('                string backup=',a)
v=v[:a]+'''                if(before==After){Debug.Log("Direct Strike is already installed.");return;}
                if(Array.IndexOf(Bases,before)<0){
                    EditorUtility.DisplayDialog("Direct Strike","DuelPreview is not a verified supported version. Nothing was changed.","OK");return;
                }
                string next=File.ReadAllText(Path.Combine(root,Payload));
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
'''+v[b:]
(p/'InstallDirectStrike.cs').write_text(v)
paths={'Assets/Iskazhenie/Editor/InstallDirectStrike.cs':v.encode(),
       'Assets/Iskazhenie/DirectStrikeUpdate/DuelPreview.txt':s.encode()}
dest=p/'ISKAZHENIE_Direct_Strike.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-direct-strike-v1:'+path).hex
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
print(dest.name,dest.stat().st_size,sha(s)[:12])
