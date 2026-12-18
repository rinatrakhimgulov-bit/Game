using UnityEngine;
using UnityEngine.InputSystem;

namespace IskazhenieReadyDuelR4 {
    public sealed class DuelPreview : MonoBehaviour {
        public GameObject hero, foe;
        public AnimationClip centerSlash, centerCombo, foeIdle, foeClaw, foeHeavy, foeHit, foeDeath;
        public Transform grip, bladeTip, foeTarget, weapon;
        public LineRenderer arc;
        public Camera duelCamera;
        public Transform heroStage,foeStage,heroSpine,heroChest,heroNeck,leftElbow,leftHand;
        int framedWidth,framedHeight;
        Vector3 heroRestRoot,heroRestL,heroRestR,heroRestPoleL,heroRestPoleR;
        Quaternion heroRestLRotation,heroRestRRotation;
        float heroRestFlexL,heroRestFlexR;
        Transform[] heroLowerBones;
        Vector3[] heroLowerPositions;
        Quaternion[] heroLowerRotations;
        bool heroStepReady;
        Quaternion heroPelvisRestRotation;
        Transform heroShoulderL,heroShoulderR,heroElbowR,heroWristR;
        float heroTurnSign=1f;
        Vector3 heroFaceDirectionLocal;
        Transform foeLegL,foeKneeL,foeFootL,foeLegR,foeKneeR,foeFootR;
        Vector3 foeRestRoot,foeRestL,foeRestR,foeRestPoleL,foeRestPoleR;
        float foeRestFlexL,foeRestFlexR;
        Transform[] foeLowerBones;
        Vector3[] foeLowerPositions;
        Quaternion[] foeLowerRotations;
        Quaternion foeRestLRotation,foeRestRRotation;
        bool foeStepReady;
        Transform heroPelvis,legL,kneeL,footL,legR,kneeR,footR;
        Transform foeSpineIdle,foeChestIdle,foeNeckIdle,foeHeadIdle,foeShoulderLIdle,foeShoulderRIdle;
        TurnDuel rules;
        DuelEvent active, last;
        double now, start, deadline, enemyAt, replayStart;
        bool replay, paused;
        int heroHp, foeHp;
        Vector2? touchStart;
        string label="";

        void Start(){
            foeSpineIdle=Bone(foe,"Spine");foeChestIdle=Bone(foe,"Chest");
            foeNeckIdle=Bone(foe,"Neck");foeHeadIdle=Bone(foe,"Head");
            foeShoulderLIdle=Bone(foe,"Clavicle.L");foeShoulderRIdle=Bone(foe,"Clavicle.R");
            heroPelvis=Bone(hero,"pelvis");
            legL=Bone(hero,"thigh_l");kneeL=Bone(hero,"calf_l");footL=Bone(hero,"foot_l");
            legR=Bone(hero,"thigh_r");kneeR=Bone(hero,"calf_r");footR=Bone(hero,"foot_r");
            InitFoeStep();
            InitHeroStep();
            ResetFight();
        }
        void ResetFight(){
            rules=new TurnDuel(); active=last=null; now=start=enemyAt=0; deadline=TurnDuel.TurnMs;
            paused=replay=false; heroHp=rules.HeroHp; foeHp=rules.EnemyHp;
            touchStart=null; label=""; if(arc)arc.enabled=false;
        }
        double Roll(){ return (double)Random.Range(0,16777216)/16777216; }
        void Begin(Command cmd,Direction dir){
            var evt=rules.Resolve(cmd,dir,Roll());
            if(evt==null)return;
            active=last=evt; start=now; deadline=now+TurnDuel.TurnMs;
            label=evt.Kind==Command.Timeout?"Время вышло":evt.Kind==Command.Heal?"Аптечка: +"+evt.Amount+" HP":
                (evt.Actor==Side.Hero?"Выживший: ":"Падальщик: ")+(evt.Hit?"−"+evt.Amount+" HP":"промах")+(evt.Combo!=null?" · комбо":"");
        }
        bool PlayerTurn(){ return rules!=null && !paused && active==null && !rules.Finished && rules.Actor==Side.Hero && now<deadline; }
        void DirectionInput(Direction dir){ if(PlayerTurn())Begin(Command.Attack,dir); }
        void Update(){
            if(rules==null||paused)return;
            now+=Time.unscaledDeltaTime*1000;
            if(active!=null){
                var p=TurnDuel.Progress(now-start,active.Kind==Command.Attack&&active.Hit,replay);
                if(p>=TurnDuel.Contact&&!replay){heroHp=active.HeroHp;foeHp=active.EnemyHp;}
                if(p>=1){
                    if(replay)deadline+=now-replayStart;
                    else enemyAt=now+TurnDuel.EnemyDelayMs;
                    active=null;replay=false;
                }
            }
            if(active==null&&!rules.Finished){
                if(now>=deadline)Begin(Command.Timeout,Direction.Center);
                else if(rules.Actor==Side.Enemy&&now>=enemyAt)Begin(Command.Attack,rules.EnemyChoice(Roll()));
            }
            ReadInput();
        }
        void ReadInput(){
            var key=Keyboard.current;
            if(key!=null){
                if(key.upArrowKey.wasPressedThisFrame)DirectionInput(Direction.Up);
                if(key.rightArrowKey.wasPressedThisFrame)DirectionInput(Direction.Center);
                if(key.downArrowKey.wasPressedThisFrame)DirectionInput(Direction.Down);
            }
            var screen=Touchscreen.current;
            if(screen==null)return;
            var touch=screen.primaryTouch;
            if(touch.press.wasPressedThisFrame){
                var pos=touch.position.ReadValue();
                touchStart=pos.y>210*UiScale()&&pos.y<Screen.height-90*UiScale()?(Vector2?)pos:null;
            }
            if(touch.press.wasReleasedThisFrame&&touchStart.HasValue){
                var d=touch.position.ReadValue()-touchStart.Value;touchStart=null;
                if(d.sqrMagnitude>Mathf.Pow(26*UiScale(),2))DirectionInput(Mathf.Abs(d.x)>=Mathf.Abs(d.y)?Direction.Center:d.y>0?Direction.Up:Direction.Down);
            }
        }
        Transform[] heroPoseBones;
        Vector3[] heroPoseIdlePositions;
        Quaternion[] heroPoseIdleRotations;
        Quaternion heroRelaxedLRotation,heroRelaxedRRotation;
        Vector3 heroRelaxedPoleL,heroRelaxedPoleR;
        Vector3 heroSupportRollAxis;
        float heroSupportOpenYaw;
        float heroSoleLiftL,heroSoleLiftR;
        bool heroGroundCalibration;
        void InitHeroStep(){
            heroStepReady=heroStage&&centerSlash&&heroPelvis&&legL&&kneeL&&footL&&legR&&kneeR&&footR;
            if(!heroStepReady)return;
            Pose(hero,centerSlash,0);
            heroPoseBones=hero.GetComponentsInChildren<Transform>(true);
            heroPoseIdlePositions=new Vector3[heroPoseBones.Length];
            heroPoseIdleRotations=new Quaternion[heroPoseBones.Length];
            for(int i=0;i<heroPoseBones.Length;i++){
                heroPoseIdlePositions[i]=heroPoseBones[i].localPosition;
                heroPoseIdleRotations[i]=heroPoseBones[i].localRotation;
            }
            heroRestRoot=heroStage.position;
            heroShoulderL=Bone(hero,"upperarm_l");heroShoulderR=Bone(hero,"upperarm_r");
            heroElbowR=Bone(hero,"lowerarm_r");heroWristR=Bone(hero,"hand_r");
            if(heroShoulderL&&heroShoulderR&&foeStage){
                var forward=Vector3.ProjectOnPlane(foeStage.position-heroRestRoot,Vector3.up).normalized;
                var side=heroShoulderR.position-heroShoulderL.position;
                heroTurnSign=Vector3.Dot(Vector3.Cross(Vector3.up,side),forward)<0?-1f:1f;
            }
            heroRestL=footL.position;heroRestR=footR.position;
            heroRestLRotation=footL.rotation;heroRestRRotation=footR.rotation;
            heroRestPoleL=RestKneePole(legL,kneeL,footL);
            heroRestPoleR=RestKneePole(legR,kneeR,footR);
            heroRestFlexL=KneeAngle(legL.position,kneeL.position,footL.position);
            heroRestFlexR=KneeAngle(legR.position,kneeR.position,footR.position);
            CalibrateHeroFocusAndFeet();
            heroLowerBones=new[]{Bone(hero,"Root"),heroPelvis,legL,kneeL,footL,Bone(hero,"ball_l"),
                legR,kneeR,footR,Bone(hero,"ball_r")};
            heroLowerPositions=new Vector3[heroLowerBones.Length];
            heroLowerRotations=new Quaternion[heroLowerBones.Length];
            for(int i=0;i<heroLowerBones.Length;i++){
                var bone=heroLowerBones[i];
                if(!bone)continue;
                heroLowerPositions[i]=bone.localPosition;heroLowerRotations[i]=bone.localRotation;
            }
            CalibrateHeroSoles();
        }
        static float HeroUnwind(float p){return StepRamp(StepPhase(p,.23f,.37f))*(1f-StepRamp(StepPhase(p,.445f,.69f)));}
        static float HeroLoad(float p){return StepRamp(StepPhase(p,.10f,(float)TurnDuel.Contact))*(1f-StepRamp(StepPhase(p,.48f,.95f)));}
        void ApplyHeroStep(float p,bool attacking){
            if(!heroStepReady||!foeStage||!heroStage)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroRestRoot,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            bool leftLeads=Vector3.Dot(heroRestL-heroRestR,forward)>=0f;
            float outward=StepPhase(p,.055f,.325f), back=StepPhase(p,.63f,.955f);
            float lead=StepRamp(outward)*(1f-StepRamp(back));
            float lift=.031f*StepLift(outward)+.037f*StepLift(back);
            float body=HeroLoad(p);
            float resume=StepRamp(StepPhase(p,.78f,1f));
            float idle=attacking?Mathf.Max(1f-StepRamp(StepPhase(p,.025f,.18f)),resume):1f;
            float age=(float)((attacking?start+(now-start)*resume:now)*.001);
            float sway=heroGroundCalibration?0f:Mathf.Sin(age*1.52f)*idle;
            var side=Vector3.Cross(Vector3.up,forward);
            float crossSway=heroGroundCalibration?0f:Mathf.Sin(age*1.17f+.55f)*idle;
            var stanceSide=Vector3.ProjectOnPlane(heroRestL-heroRestR,Vector3.up);
            var outwardFoot=Vector3.ProjectOnPlane(leftLeads?stanceSide:-stanceSide,forward).normalized;
            var spread=forward*.061f+outwardFoot*.025f;
            var swing=forward*(.32f*lead)+spread*(1f-lead)+Vector3.up*lift;
            // These relaxed offsets were fit against the reference's hip/knee/ankle
            // profile. The scene keeps the original strike contact unchanged.
            var drive=forward*(.014f+.076f*(1f-body)+.17f*body+.006f*sway)+side*(.006f*crossSway)
                +outwardFoot*(.037f*(1f-lead))
                +Vector3.up*(.008f*(1f-body)-.074f*body-.003f*Mathf.Abs(sway)+Mathf.Min(heroSoleLiftL,heroSoleLiftR)*(1f-lead));
            var neutralL=heroRestL+forward*(leftLeads?-.055f:.09f);
            var neutralR=heroRestR+forward*(leftLeads ? .09f:-.055f);
            // Turn the hips with the planted right boot, not the boot by itself.
            // These offsets are exactly zero in the existing impact pose.
            float relaxed=1f-lead;
            float yaw=heroTurnSign*(15f*HeroUnwind(p))+heroSupportOpenYaw*relaxed;
            float roll=-2f*relaxed;
            var rightBase=neutralR-outwardFoot*(.035f*relaxed)-forward*(.003f*relaxed);
            var leftTarget=neutralL;
            var rightTarget=rightBase;
            leftTarget=leftTarget+Vector3.up*(heroSoleLiftL*relaxed);
            rightTarget=rightTarget+Vector3.up*(heroSoleLiftR*relaxed);
            var poleL=Vector3.Slerp(heroRestPoleL,heroRelaxedPoleL,relaxed);
            var poleR=Vector3.Slerp(heroRestPoleR,heroRelaxedPoleR,relaxed);
            // Keep the authored strike above the hips; do not fight its keys below them.
            for(int i=0;i<heroLowerBones.Length;i++){
                var bone=heroLowerBones[i];
                if(!bone)continue;
                bone.SetLocalPositionAndRotation(heroLowerPositions[i],heroLowerRotations[i]);
            }
            heroPelvisRestRotation=heroPelvis.rotation;
            var l=new FootGoal(legL,kneeL,footL) { rotation=Quaternion.Slerp(heroRestLRotation,heroRelaxedLRotation,relaxed) };
            var r=new FootGoal(legR,kneeR,footR) { rotation=Quaternion.Slerp(heroRestRRotation,heroRelaxedRRotation,relaxed) };
            if(!PlanHeroStep(1f,leftLeads,swing,drive,leftTarget,rightTarget,yaw,roll,relaxed,poleL,poleR,ref l,ref r,out var kl,out var kr)){
                float low=0f, high=1f;
                for(int i=0;i<9;i++){
                    float mid=(low+high)*.5f;
                    if(PlanHeroStep(mid,leftLeads,swing,drive,leftTarget,rightTarget,yaw,roll,relaxed,poleL,poleR,ref l,ref r,out _,out _))low=mid;
                    else high=mid;
                }
                if(!PlanHeroStep(low,leftLeads,swing,drive,leftTarget,rightTarget,yaw,roll,relaxed,poleL,poleR,ref l,ref r,out kl,out kr)){
                    heroStage.position=heroRestRoot;
                    heroPelvis.rotation=heroPelvisRestRotation;
                    return;
                }
            }
            CommitLeg(legL,kneeL,footL,l,kl);
            CommitLeg(legR,kneeR,footR,r,kr);
        }
        bool PlanHeroStep(float scale,bool leftLeads,Vector3 swing,Vector3 drive,
            Vector3 neutralL,Vector3 neutralR,float yaw,float roll,float relaxed,Vector3 poleL,Vector3 poleR,ref FootGoal l,ref FootGoal r,out Vector3 kl,out Vector3 kr){
            heroStage.position=heroRestRoot+drive*scale;
            heroPelvis.rotation=Quaternion.AngleAxis(roll*scale,heroSupportRollAxis)
                *Quaternion.AngleAxis(yaw*scale,Vector3.up)*heroPelvisRestRotation;
            l.point=neutralL+(leftLeads?swing*scale:Vector3.zero);
            r.point=neutralR+(!leftLeads?swing*scale:Vector3.zero);
            float relaxWeight=StepRamp(Mathf.Clamp01(relaxed));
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
        static void Pose(GameObject obj,AnimationClip clip,float progress){ if(obj&&clip)clip.SampleAnimation(obj,Mathf.Clamp01(progress)*clip.length); }
        void LateUpdate(){
            if(rules==null)return;
            if(Screen.width!=framedWidth||Screen.height!=framedHeight)FrameCamera();
            if(foeStepReady&&foeStage)foeStage.position=foeRestRoot;
            if(heroStepReady&&heroStage)heroStage.position=heroRestRoot;
            var evt=active;
            bool attack=evt!=null&&evt.Kind==Command.Attack;
            var p=evt==null?0f:(float)TurnDuel.Progress(now-start,attack&&evt.Hit,replay);
            bool heroAttacks=attack&&evt.Actor==Side.Hero;
            bool foeAttacks=attack&&evt.Actor==Side.Enemy;
            // Center is the only authored Survivor attack. Use it for other inputs as a placeholder.
            var heroClip=heroAttacks&&evt.Combo!=null&&centerCombo?centerCombo:centerSlash;
            if(heroAttacks)PoseHeroDirect(heroClip,p);
            else Pose(hero,centerSlash,0f);
            if(centerSlash){
                if(heroStepReady){
                    float heroPhase=heroAttacks?p:0f;
                    ApplyHeroStep(heroPhase,heroAttacks);
                    ApplyReferenceTorso(heroPhase,heroAttacks?GuardEnvelope(p):attack ? .35f:1f);
                    RestLeftArm(heroPhase);
                    if(heroAttacks)ApplyReadyArms(heroPhase);
                }else {
                    ApplyWeightShift(heroAttacks?GuardEnvelope(p):1f);
                    ApplyGuard(heroAttacks?GuardEnvelope(p):1f,heroAttacks?GuardEnvelope(p):attack ? .32f:1f);
                }
            }
            if(foeAttacks){
                var strike=evt.Combo!=null&&foeHeavy?foeHeavy:foeClaw;
                Pose(foe,strike,p);
                if(strike)ApplyFoeStep(p);
            }
            else if(heroAttacks&&evt.Hit&&p>=TurnDuel.Contact)
                Pose(foe,evt.EnemyHp==0&&foeDeath?foeDeath:foeHit,(p-(float)TurnDuel.Contact)/(1-(float)TurnDuel.Contact));
            else if(foeHp==0&&!replay)Pose(foe,foeDeath,1);
            else {
                Pose(foe,foeIdle,foeIdle&&foeIdle.length>0?(float)(now*.001%foeIdle.length/foeIdle.length):0);
                if(!attack&&foeIdle&&foeHp>0)ApplyFoeIdle();
            }
            ApplyHeroFocus(heroAttacks?p:0f);
            if(weapon&&grip)weapon.SetPositionAndRotation(grip.position,grip.rotation);
            if(!arc)return;
            arc.enabled=heroAttacks&&evt.Hit&&p>=TurnDuel.Contact&&p<TurnDuel.Contact+.22&&bladeTip&&grip&&foeTarget;
            if(!arc.enabled)return;
            var a=bladeTip.position;
            var z=foeTarget.position+Vector3.up*(evt.Direction==Direction.Up? .27f:evt.Direction==Direction.Down?-.32f:0);
            var b=Vector3.Lerp(a,z,.5f)+Vector3.up*.21f;
            for(int i=0;i<arc.positionCount;i++){
                float s=(float)i/(arc.positionCount-1), q=1-s;
                arc.SetPosition(i,q*q*a+2*q*s*b+s*s*z);
            }
            var color=new Color(.14f,.66f,1,1-Mathf.Clamp01((p-(float)TurnDuel.Contact)/.22f));
            arc.startColor=color;arc.endColor=new Color(.65f,.91f,1,color.a);
        }
        static float UiScale(){return Mathf.Max(.65f,Mathf.Min(Screen.width/650f,1.35f,Screen.height/440f));}
        public void FrameCamera(){
            if(!duelCamera)return;
            framedWidth=Screen.width;framedHeight=Screen.height;
            if(framedWidth<=0||framedHeight<=0)return;
            float s=UiScale(),bottom=172*s/framedHeight,top=76*s/framedHeight;
            float middle=(bottom+1-top)*.5f;
            float aspect=(float)framedWidth/framedHeight;
            float size=Mathf.Max(2.14f/(2*Mathf.Max(.22f,1-bottom-top)),3.45f/(2*aspect));
            float center=.96f-(2*middle-1)*size;
            duelCamera.orthographicSize=size;
            duelCamera.transform.position=new Vector3(0,center+.31f,-7);
            duelCamera.transform.LookAt(new Vector3(0,center,0));
        }
        static float GuardEnvelope(float phase){
            return Mathf.Max(1f-Mathf.SmoothStep(0f,1f,Mathf.Clamp01(phase/.14f)),
                Mathf.SmoothStep(0f,1f,Mathf.Clamp01((phase-.82f)/.18f)));
        }
        static void TurnWorld(Transform bone,Vector3 axis,float angle){
            if(bone)bone.rotation=Quaternion.AngleAxis(angle,axis)*bone.rotation;
        }
        static Transform Bone(GameObject actor,string name){
            if(actor)foreach(var bone in actor.GetComponentsInChildren<Transform>(true))
                if(bone.name==name)return bone;
            return null;
        }
        static float Breath(float seconds,float period,float inhalePart){
            float p=Mathf.Repeat(seconds,period)/period;
            return p<inhalePart?Mathf.SmoothStep(-1f,1f,p/inhalePart):
                Mathf.SmoothStep(1f,-1f,(p-inhalePart)/(1f-inhalePart));
        }
        void ApplyGuard(float weight,float living){
            if(weight<=0||!heroStage||!foeStage||!heroSpine||!heroChest||!heroNeck||!leftElbow||!leftHand)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            var leanAxis=Vector3.Cross(Vector3.up,forward);
            float seconds=(float)(now*.001);
            float inhale=Breath(seconds,3.52f,.42f)*living;
            float sway=Mathf.Sin(seconds*.84f+.42f)*living;
            float follow=Breath(seconds+3.40f,3.52f,.42f)*living;
            // Each frame starts from the sampled clip. Root, pelvis, legs and grip are not edited.
            TurnWorld(heroSpine,leanAxis,(5.5f+inhale*1.65f)*weight);
            TurnWorld(heroSpine,forward,sway*1.05f*weight);
            TurnWorld(heroChest,Vector3.up,(-4f+sway*1.3f+follow*.7f)*weight);
            TurnWorld(heroChest,leanAxis,follow*1.10f*weight);
            TurnWorld(heroNeck,leanAxis,(-3f-follow*.95f)*weight);
            TurnWorld(heroNeck,Vector3.up,(4f-sway*.95f)*weight);
            var current=leftHand.position-leftElbow.position;
            if(current.sqrMagnitude>1e-6f){
                var toward=current+forward*(.095f+follow*.014f)+Vector3.up*(.071f+inhale*.018f);
                var delta=Quaternion.FromToRotation(current,toward);
                leftElbow.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,21f*weight)*leftElbow.rotation;
            }
        }
        struct FootGoal {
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
        void InitFoeStep(){
            foeLegL=Bone(foe,"Thigh.L");foeKneeL=Bone(foe,"Shin.L");foeFootL=Bone(foe,"Foot.L");
            foeLegR=Bone(foe,"Thigh.R");foeKneeR=Bone(foe,"Shin.R");foeFootR=Bone(foe,"Foot.R");
            foeStepReady=foeStage&&foeIdle&&foeLegL&&foeKneeL&&foeFootL&&foeLegR&&foeKneeR&&foeFootR;
            if(!foeStepReady)return;
            Pose(foe,foeIdle,0);
            foeRestRoot=foeStage.position;
            foeRestL=foeFootL.position;foeRestR=foeFootR.position;
            foeRestLRotation=foeFootL.rotation;foeRestRRotation=foeFootR.rotation;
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
            }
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
            float lift=.077f*StepLift(outward)+.054f*StepLift(back);
            float body=StepRamp(StepPhase(p,.10f,(float)TurnDuel.Contact))*(1f-StepRamp(StepPhase(p,.48f,.95f)));
            var swing=forward*(.255f*lead)+Vector3.up*lift;
            var drive=forward*(.16f*body)-Vector3.up*(.095f*body);
            // Keep the authored strike above the hips; do not fight its keys below them.
            for(int i=0;i<foeLowerBones.Length;i++){
                var bone=foeLowerBones[i];
                if(!bone)continue;
                bone.SetLocalPositionAndRotation(foeLowerPositions[i],foeLowerRotations[i]);
            }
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
            Vector3 restPole,float restFlex,out Vector3 knee,float safeExtension=168f){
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
            if(flex<Mathf.Max(74f,restFlex-34f)||flex>Mathf.Min(safeExtension,restFlex+25f))return false;
            var thighTurn=Quaternion.FromToRotation(shin.position-hip,knee-hip);
            var shinTurn=Quaternion.FromToRotation(thighTurn*(foot.position-shin.position),goal.point-knee);
            return Quaternion.Angle(shinTurn*thighTurn*foot.rotation,goal.rotation)<=37f;
        }
        void ApplyReferenceTorso(float p,float idleAmount){
            if(!heroStage||!foeStage||!heroSpine||!heroChest||!heroNeck)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float release=HeroUnwind(p),load=HeroLoad(p);
            float neutral=1f-Mathf.Max(release,load);
            var leanAxis=Vector3.Cross(Vector3.up,forward);
            float seconds=(float)(now*.001);
            float breathe=Breath(seconds,3.52f,.42f)*idleAmount*neutral;
            float settle=Mathf.Sin(seconds*.84f+.42f)*idleAmount*neutral;
            if(heroShoulderL&&heroShoulderR){
                var shoulders=(heroShoulderL.position+heroShoulderR.position)*.5f-heroSpine.position;
                if(shoulders.sqrMagnitude>1e-5f){
                    // Match the side-on reference silhouette without moving the lower-body targets.
                    float pitch=8f+13f*load+4f*release+1.15f*breathe;
                    float actual=Mathf.Atan2(Vector3.Dot(shoulders,forward),Vector3.Dot(shoulders,Vector3.up))*Mathf.Rad2Deg;
                    TurnWorld(heroSpine,leanAxis,Mathf.Clamp(pitch-actual,-27f,27f));
                }
            }
            TurnWorld(heroSpine,forward,.85f*settle);
            TurnWorld(heroChest,Vector3.up,heroTurnSign*(-13f*neutral+19f*release)-.19f*heroSupportOpenYaw*neutral+.7f*settle);
            // The final look pass owns the neck; do not stack a second correction here.
        }
        void PoseHeroDirect(AnimationClip strike,float p){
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
        void RestLeftArm(float p){
            if(!heroShoulderL||!heroShoulderR||!leftHand||!heroStage||!foeStage)return;
            float settled=1f-StepRamp(StepPhase(p,.015f,.22f));
            settled=Mathf.Max(settled,StepRamp(StepPhase(p,.73f,.98f)));
            if(settled<=.0001f)return;
            var arm=leftHand.position-heroShoulderL.position;
            if(arm.sqrMagnitude<.01f)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            var outward=Vector3.ProjectOnPlane(heroShoulderL.position-heroShoulderR.position,Vector3.up).normalized;
            var relaxed=(-Vector3.up+.07f*forward+.02f*outward).normalized;
            var delta=Quaternion.FromToRotation(arm,relaxed);
            // Turn at the shoulder; keep the local elbow, hand and fingers from the clip.
            heroShoulderL.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,24f*settled)*heroShoulderL.rotation;
            if(!leftElbow)return;
            var upper=leftElbow.position-heroShoulderL.position;
            var forearm=leftHand.position-leftElbow.position;
            if(upper.sqrMagnitude<.001f||forearm.sqrMagnitude<.001f)return;
            var extend=Quaternion.FromToRotation(forearm,upper);
            leftElbow.rotation=Quaternion.RotateTowards(Quaternion.identity,extend,11f*settled)*leftElbow.rotation;
        }
        void ApplyReadyArms(float p){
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
        static void SetArmWrist(Transform upper,Transform elbow,Transform wrist,Vector3 wanted,Vector3 outward,float weight){
            if(weight<.0002f)return;
            var shoulder=upper.position;var oldElbow=elbow.position;var originalWrist=wrist.position;
            float a=Vector3.Distance(shoulder,oldElbow),b=Vector3.Distance(oldElbow,originalWrist);
            if(a<.03f||b<.03f)return;
            var span=Vector3.Lerp(originalWrist,wanted,weight)-shoulder;
            if(span.sqrMagnitude<1e-6f)return;
            var axis=span.normalized;
            float min=Mathf.Sqrt(Mathf.Max(0,a*a+b*b-2*a*b*Mathf.Cos(55f*Mathf.Deg2Rad)));
            float max=Mathf.Sqrt(Mathf.Max(0,a*a+b*b-2*a*b*Mathf.Cos(151f*Mathf.Deg2Rad)));
            float d=Mathf.Clamp(span.magnitude,min,max);
            var pole=Vector3.ProjectOnPlane(oldElbow-shoulder+outward*(.10f*weight)-Vector3.up*(.05f*weight),axis);
            if(pole.sqrMagnitude<1e-6f)return;
            float along=(a*a-b*b+d*d)/(2*d);
            float reach=Mathf.Sqrt(Mathf.Max(0,a*a-along*along));
            var newElbow=shoulder+axis*along+pole.normalized*reach;
            var newWrist=shoulder+axis*d;
            upper.rotation=Quaternion.FromToRotation(elbow.position-shoulder,newElbow-shoulder)*upper.rotation;
            elbow.rotation=Quaternion.FromToRotation(wrist.position-elbow.position,newWrist-elbow.position)*elbow.rotation;
            // Keep the clip-authored wrist local rotation under the repositioned forearm.
        }
        void CalibrateHeroFocusAndFeet(){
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
            // The right boot (weapon side) faces the player, not the midpoint
            // between the fighters or the projection between the two feet.
            var cameraForward=duelCamera?duelCamera.transform.forward:Vector3.forward;
            var screen=Vector3.ProjectOnPlane(-cameraForward,Vector3.up).normalized;
            if(screen.sqrMagnitude<.1f)screen=Vector3.Cross(forward,Vector3.up).normalized;
            var relaxedYawL=Mathf.Clamp(Vector3.SignedAngle(aimL,forward,Vector3.up),-30f,30f);
            var relaxedYawR=Mathf.Clamp(Vector3.SignedAngle(aimR,screen,Vector3.up),-44f,44f);
            heroSupportOpenYaw=Mathf.Clamp(Vector3.SignedAngle(forward,screen,Vector3.up),-90f,90f)*(43f/90f);
            var hipLateral=Vector3.ProjectOnPlane(legL.position-legR.position,Vector3.up).normalized;
            heroSupportRollAxis=Vector3.Cross(hipLateral,Vector3.down).normalized;
            if(heroSupportRollAxis.sqrMagnitude<.1f)heroSupportRollAxis=forward;
            heroRelaxedLRotation=Quaternion.AngleAxis(relaxedYawL-yawL,Vector3.up)*heroRestLRotation;
            heroRelaxedRRotation=Quaternion.AngleAxis(relaxedYawR-yawR,Vector3.up)*heroRestRRotation;
            float cameraSide=Mathf.Sign(heroSupportOpenYaw);
            heroRelaxedPoleL=Quaternion.AngleAxis(.68f*relaxedYawL-16f*cameraSide,Vector3.up)*heroRestPoleL;
            heroRelaxedPoleR=Quaternion.AngleAxis(.68f*relaxedYawR+25f*cameraSide,Vector3.up)*heroRestPoleR;
            // Keep the intended knee side in the same family as the toe direction.
            heroRestPoleL=Quaternion.AngleAxis(.68f*yawL,Vector3.up)*heroRestPoleL;
            heroRestPoleR=Quaternion.AngleAxis(.68f*yawR,Vector3.up)*heroRestPoleR;
        }
        struct SoleProbe {
            public float heel,toe,heelAlong,toeAlong;
            public int heelCount,toeCount;
            public bool valid { get {return heelCount>=8&&toeCount>=8&&toeAlong-heelAlong>.045f;} }
        }
        static SoleProbe ProbeSole(Vector3[] vertices,Transform foot,Transform toeBone,Transform mesh,
            SoleProbe probe){
            var ankle=foot.position;
            var axis=Vector3.ProjectOnPlane(toeBone.position-ankle,Vector3.up);
            float length=axis.magnitude;
            if(length<.025f)return probe;
            axis/=length;
            var side=Vector3.Cross(Vector3.up,axis);
            foreach(var local in vertices){
                var world=mesh.TransformPoint(local);
                var delta=world-ankle;
                if(delta.y>-.025f||delta.y<-.31f||Mathf.Abs(Vector3.Dot(delta,side))>.095f)continue;
                float along=Vector3.Dot(delta,axis);
                if(along>=-.105f&&along<.015f){
                    if(probe.heelCount++==0||world.y<probe.heel){probe.heel=world.y;probe.heelAlong=along;}
                }else if(along>=length*.52f&&along<=length+.07f){
                    if(probe.toeCount++==0||world.y<probe.toe){probe.toe=world.y;probe.toeAlong=along;}
                }
            }
            return probe;
        }
        static Quaternion LevelSole(Quaternion q,SoleProbe sample,Transform foot,Transform toeBone){
            if(!sample.valid)return q;
            var axis=Vector3.ProjectOnPlane(toeBone.position-foot.position,Vector3.up).normalized;
            float pitch=Mathf.Atan2(sample.toe-sample.heel,sample.toeAlong-sample.heelAlong)*Mathf.Rad2Deg;
            return Quaternion.AngleAxis(Mathf.Clamp(pitch,-11f,11f),Vector3.Cross(Vector3.up,axis))*q;
        }
        static float SoleFloorOffset(float groundLevel,SoleProbe sample){
            if(!sample.valid)return 0f;
            float heel=sample.heel,toe=sample.toe;
            return Mathf.Clamp(groundLevel-Mathf.Min(heel,toe)+.001f,-.045f,.045f);
        }
        void CalibrateHeroSoles(){
            var floor=GameObject.Find("Arena floor");
            var floorRenderer=floor?floor.GetComponent<Renderer>():null;
            var toeL=Bone(hero,"ball_l");var toeR=Bone(hero,"ball_r");
            if(!floorRenderer||!toeL||!toeR)return;
            var meshes=hero.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            if(meshes.Length==0)return;
            var snapshot=new Mesh();
            var initL=heroRelaxedLRotation;var initR=heroRelaxedRRotation;
            heroGroundCalibration=true;
            try {
                for(int pass=0;pass<3;pass++){
                    ApplyHeroStep(0f,false);
                    SoleProbe left=new SoleProbe(),right=new SoleProbe();
                    foreach(var renderer in meshes){
                        if(!renderer||!renderer.sharedMesh)continue;
                        renderer.BakeMesh(snapshot,false);
                        var vertices=snapshot.vertices;
                        left=ProbeSole(vertices,footL,toeL,renderer.transform,left);
                        right=ProbeSole(vertices,footR,toeR,renderer.transform,right);
                    }
                    if(pass<2){
                        heroRelaxedLRotation=LevelSole(heroRelaxedLRotation,left,footL,toeL);
                        heroRelaxedRRotation=LevelSole(heroRelaxedRRotation,right,footR,toeR);
                    }else {
                        float floorY=floorRenderer.bounds.max.y;
                        heroSoleLiftL=SoleFloorOffset(floorY,left);
                        heroSoleLiftR=SoleFloorOffset(floorY,right);
                        if(!left.valid)heroRelaxedLRotation=initL;
                        if(!right.valid)heroRelaxedRRotation=initR;
                    }
                }
            }catch(System.Exception ex){
                heroRelaxedLRotation=initL;heroRelaxedRRotation=initR;
                heroSoleLiftL=0f;heroSoleLiftR=0f;
                Debug.LogWarning("Survivor sole calibration unavailable: "+ex.Message);
            }finally{
                heroGroundCalibration=false;
                Destroy(snapshot);
                heroStage.position=heroRestRoot;
                Pose(hero,centerSlash,0f);
            }
        }
        void ApplyHeroFocus(float p){
            if(!heroNeck||!foeHeadIdle||!foeChestIdle||heroHp<=0||heroFaceDirectionLocal.sqrMagnitude<.1f)return;
            float strike=HeroUnwind(p);
            var target=Vector3.Lerp(foeHeadIdle.position,foeChestIdle.position,.28f+.10f*strike);
            var direction=target-heroNeck.position;
            if(direction.sqrMagnitude<.015f)return;
            float openAtRest=1f-Mathf.Max(strike,HeroLoad(p));
            // Stay on the opponent in yaw; keep the chin slightly lowered at rest.
            float floorLook=Vector3.ProjectOnPlane(direction,Vector3.up).magnitude*Mathf.Lerp(.08f,.065f,openAtRest);
            direction-=Vector3.up*(Mathf.Max(0f,direction.y+floorLook)*openAtRest);
            var current=heroNeck.TransformDirection(heroFaceDirectionLocal);
            var delta=Quaternion.FromToRotation(current,direction.normalized);
            var neck=heroNeck.parent;
            if(neck&&neck.name=="neck_01"&&openAtRest>.0001f){
                // Share the calm look between actual neck and head so the head skin does not collapse.
                float share=Mathf.Min(28f,Quaternion.Angle(Quaternion.identity,delta)*.60f)*openAtRest;
                neck.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,share)*neck.rotation;
                direction=target-heroNeck.position;
                if(direction.sqrMagnitude<.015f)return;
                floorLook=Vector3.ProjectOnPlane(direction,Vector3.up).magnitude*Mathf.Lerp(.08f,.065f,openAtRest);
                direction-=Vector3.up*(Mathf.Max(0f,direction.y+floorLook)*openAtRest);
                current=heroNeck.TransformDirection(heroFaceDirectionLocal);
                delta=Quaternion.FromToRotation(current,direction.normalized);
            }
            float headCap=neck&&neck.name=="neck_01"?33f:33f+24f*openAtRest;
            heroNeck.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,headCap)*heroNeck.rotation;
        }
        void ApplyFoeIdle(){
            if(!heroStage||!foeStage||!foeSpineIdle||!foeChestIdle)return;
            var forward=Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float seconds=(float)(now*.001);
            float inhale=Breath(seconds+.61f,2.65f,.33f);
            float delayed=Breath(seconds+.38f,2.65f,.33f);
            float restless=Mathf.Sin(seconds*1.17f+1.6f)*.65f+Mathf.Sin(seconds*2.83f+.1f)*.35f;
            var leanAxis=Vector3.Cross(Vector3.up,forward);
            TurnWorld(foeSpineIdle,leanAxis,inhale*1.9f);
            TurnWorld(foeSpineIdle,forward,restless*1.7f);
            TurnWorld(foeChestIdle,leanAxis,delayed*2.25f);
            TurnWorld(foeChestIdle,Vector3.up,restless*1.6f);
            TurnWorld(foeNeckIdle,leanAxis,-delayed*1.15f);
            TurnWorld(foeHeadIdle,Vector3.up,-restless*1.35f);
            TurnWorld(foeShoulderLIdle,forward,delayed*1.85f+.35f*restless);
            TurnWorld(foeShoulderRIdle,forward,-delayed*1.8f+.4f*restless);
        }
        void OnGUI(){
            if(rules==null)return;
            float s=UiScale(), w=Screen.width/s,h=Screen.height/s;
            var old=GUI.matrix; GUI.matrix=Matrix4x4.Scale(new Vector3(s,s,1));
            GUI.Box(new Rect(8,8,w-16,65),"ИСКАЖЕНИЕ · READY SURVIVOR R4");
            GUI.Label(new Rect(20,33,w-40,25),$"Выживший {heroHp}/{TurnDuel.HeroMaxHp}  ·  Падальщик {foeHp}/{TurnDuel.EnemyMaxHp}");
            string status=paused?"Пауза":replay?"Повтор":active!=null?label:rules.Finished?(heroHp>0?"Победа":"Поражение"):
                rules.Actor==Side.Hero?$"Ход {rules.Turn} · {Mathf.CeilToInt((float)(deadline-now)/1000)} с":"Ход Падальщика";
            GUI.Box(new Rect(8,h-164,w-16,156),status);
            float bw=(w-32)/3;
            GUI.enabled=PlayerTurn();
            if(GUI.Button(new Rect(12,h-130,bw,48),"↑ Верх"))DirectionInput(Direction.Up);
            if(GUI.Button(new Rect(16+bw,h-130,bw,48),"→ Центр"))DirectionInput(Direction.Center);
            if(GUI.Button(new Rect(20+bw*2,h-130,bw,48),"↓ Низ"))DirectionInput(Direction.Down);
            GUI.enabled=PlayerTurn()&&rules.CanHeal;
            if(GUI.Button(new Rect(12,h-76,bw,30),"Аптечка ×"+rules.Heals))Begin(Command.Heal,Direction.Center);
            GUI.enabled=!paused&&active==null&&last!=null;
            if(GUI.Button(new Rect(16+bw,h-76,bw,30),"Повтор ×2,7")){
                active=last;replay=true;start=replayStart=now;
            }
            GUI.enabled=true;
            if(GUI.Button(new Rect(20+2*bw,h-76,bw,30),paused?"Продолжить":"Пауза"))paused=!paused;
            if(GUI.Button(new Rect(12,h-40,bw,30),"Новый бой"))ResetFight();
            GUI.matrix=old;
        }
    }
}
