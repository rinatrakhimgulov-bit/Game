using UnityEngine;
using IskazhenieSurvivor;
using IskazhenieCampaign.Integration;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace IskazhenieFieldHit {
    public sealed partial class FieldHitDuel : MonoBehaviour {
        public GameObject hero, foe;
        public AnimationClip centerSlash, centerCombo, foeIdle, foeClaw, foeHeavy, foeHit, foeDeath;
        public Transform grip, bladeTip, foeTarget;
        public AnimationClip quiet,highSlash,lowSlash,highCombo,lowCombo;
        public LineRenderer arc;
        public Camera duelCamera;
        public Transform heroStage,foeStage;
        int framedWidth,framedHeight;
        int damage;
        AudioSource crySource;
        AudioClip foeCry;
        bool cryPaused;
        const int DropCapacity=48;
        const int DropSides=12;
        const int DropStride=1+DropSides*2;
        readonly Vector2[] dropOutline=new Vector2[DropCapacity*DropSides];
        Mesh dropMesh;
        MeshRenderer dropRenderer;
        Transform foePelvisForDrops;
        DuelEvent dropEvent;
        float dropPhase;
        int dropCount;
        Vector3 dropOrigin;
        readonly Vector3[] dropVertices=new Vector3[DropCapacity*DropStride];
        readonly Color32[] dropColors=new Color32[DropCapacity*DropStride];
        readonly Vector3[] dropVelocity=new Vector3[DropCapacity],dropStart=new Vector3[DropCapacity];
        readonly float[] dropDelay=new float[DropCapacity],dropLife=new float[DropCapacity],dropRadius=new float[DropCapacity];
        LineRenderer chargeEdge,blueCore,blueGlow,blueEcho,redCore,redGlow,redEcho;
        MaterialPropertyBlock powerProperties;
        Vector3 blueOrigin,blueForward,blueCameraSide;
        Transform[] painBones;
        Quaternion[] painBase;
        bool painApplied;
        DuelEvent painted;
        Vector3 numberAt;
        bool captured;
        float hitPhase,damageAlpha;
        GUIStyle damageStyle;
        Vector3 heroRestRoot;
        Transform[] upperBody;
        Transform heroUpperR,heroForeR,heroHandR;
        Transform foeUpperL,foeUpperR,foeClawTipL,foeClawTipR;
        Vector3 redWaveOrigin,redWaveForward,redWaveCameraSide;
        Vector3 heroFrontRest;
        Vector3 heroPelvisFront;
        bool frontRestReady;
        public AnimationClip approvedNativeStrike;
        ApprovedCenterStrike approvedCenter;
        bool toeWasPivoted;
        Quaternion toeSampleLocal;
        Transform heroPelvis,heroSpine,heroLegR,heroKneeR,heroFootR,heroToeR,heroLegL,heroKneeL,heroFootL;
        Quaternion[] breathing;
        Transform heroChestIdle,heroNeckIdle,heroHeadIdle,heroShoulderLIdle,heroShoulderRIdle;
        Transform[] heroIdleBones;
        Quaternion[] heroIdleBase;
        bool heroIdleApplied;
        Transform[] heroBalanceLegs;
        Quaternion[] heroBalanceBase;
        Vector3 heroBalancePelvisBase;
        bool heroBalanceApplied;
        Transform foeLegL,foeKneeL,foeFootL,foeLegR,foeKneeR,foeFootR;
        Vector3 foeRestRoot,foeRestL,foeRestR,foeRestPoleL,foeRestPoleR;
        float foeRestFlexL,foeRestFlexR;
        Transform[] foeLowerBones;
        Vector3[] foeLowerPositions;
        Quaternion[] foeLowerRotations;
        Quaternion foeRestLRotation,foeRestRRotation;
        bool foeStepReady;
        Transform foeSpineIdle,foeChestIdle,foeNeckIdle,foeHeadIdle,foeShoulderLIdle,foeShoulderRIdle;
        IFieldRules rules;
        public bool campaignScene;
        DuelEvent active, last,lastHeroAttack;
        double now, start, deadline, enemyAt, replayStart;
        bool replay, paused;
        int heroHp, foeHp;
        Vector2? touchStart;
        string label="";

        bool medicFoe,colossusFoe;
        string EnemyName=>campaignScene&&CampaignSession.Active!=null?CampaignSession.Active.Enemy.name:"Падальщик";

        void Start(){
            if(campaignScene && CampaignEnemyModels.TryInstall(CampaignSession.Active?.Enemy,foeStage,heroStage,foe,
                out var actor,out var target,out var clips)){
                foe=actor;foeTarget=target;medicFoe=true;
                foeIdle=clips[0];foeClaw=clips[1];foeHeavy=clips[2];foeHit=clips[3];foeDeath=clips[4];
            }else if(campaignScene && ColossusBattleActor.TryInstall(CampaignSession.Active?.Enemy,foeStage,heroStage,foe,
                out var giant,out var giantTarget,out var giantClips)){
                foe=giant;foeTarget=giantTarget;colossusFoe=true;
                foeIdle=giantClips[0];foeClaw=giantClips[1];foeHeavy=giantClips[2];foeHit=giantClips[3];foeDeath=giantClips[4];
            }
            foeSpineIdle=Bone(foe,"Spine");foeChestIdle=Bone(foe,"Chest");
            foeNeckIdle=Bone(foe,"Neck");foeHeadIdle=Bone(foe,"Head");
            foeShoulderLIdle=Bone(foe,"Clavicle.L");foeShoulderRIdle=Bone(foe,"Clavicle.R");
            painBones=new[]{foeSpineIdle,foeChestIdle,foeNeckIdle,foeHeadIdle,foeShoulderLIdle,foeShoulderRIdle};
            painBase=new Quaternion[painBones.Length];
            foeUpperL=Bone(foe,"UpperArm.L");foeUpperR=Bone(foe,"UpperArm.R");
            foeClawTipL=Bone(foe,"Claws.L");foeClawTipR=Bone(foe,"Claws.R");
            if(medicFoe){medicForearm=Bone(foe,"Forearm.L");medicFingers=Bone(foe,"Fingers.L");}
            var baseline=GetComponent<IskazhenieSurvivor.DuelPreview>();
            if(baseline)baseline.enabled=false;
            var prior=GetComponent<IskazhenieFieldImpactV4.FieldImpactDuel>();
            if(prior)prior.enabled=false;
            if(medicFoe&&heroStage&&foeStage)
                foeStage.position+=Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized*.39f;
            InitFoeStep();
            if(medicFoe)CaptureMedicSoles();
            if(arc){
                arc.positionCount=0;arc.numCapVertices=4;arc.numCornerVertices=4;
                arc.widthCurve=new AnimationCurve(new Keyframe(0,.15f),new Keyframe(.65f,1f),new Keyframe(1,.36f));
                arc.enabled=false;
                powerProperties=new MaterialPropertyBlock();
                chargeEdge=MakePowerLine("Blade charge",3,new Color(.12f,.53f,1f),new Color(.72f,.96f,1f),.88f,1);
                blueCore=MakePowerLine("Blue crescent",29,new Color(.18f,.59f,1f),new Color(.83f,.97f,1f),.96f,3);
                blueGlow=MakePowerLine("Blue crescent halo",29,new Color(.04f,.25f,1f),new Color(.19f,.60f,1f),.38f,1);
                blueEcho=MakePowerLine("Blue afterglow",29,new Color(.10f,.38f,1f),new Color(.32f,.74f,1f),.55f,2);
                redCore=MakePowerLine("Red crescent",29,new Color(1f,.32f,.16f),new Color(1f,.91f,.81f),.96f,3);
                redGlow=MakePowerLine("Red crescent halo",29,new Color(1f,.078f,.025f),new Color(1f,.39f,.20f),.38f,1);
                redEcho=MakePowerLine("Red afterglow",29,new Color(1f,.17f,.07f),new Color(1f,.60f,.39f),.55f,2);
            }
            heroRestRoot=heroStage.position;
            heroUpperR=Bone(hero,"upperarm_r");heroForeR=Bone(hero,"lowerarm_r");heroHandR=Bone(hero,"hand_r");
            heroPelvis=Bone(hero,"pelvis");heroSpine=Bone(hero,"spine_01");
            heroLegR=Bone(hero,"thigh_r");heroKneeR=Bone(hero,"calf_r");heroFootR=Bone(hero,"foot_r");heroToeR=Bone(hero,"ball_r");
            heroLegL=Bone(hero,"thigh_l");heroKneeL=Bone(hero,"calf_l");heroFootL=Bone(hero,"foot_l");
            if(heroStage&&heroFootL&&centerSlash){
                Pose(hero,centerSlash,0);
                heroFrontRest=heroStage.InverseTransformPoint(heroFootL.position);
                if(!approvedNativeStrike)approvedCenter=CaptureApproved(centerSlash,"ApprovedCenterStrike");
                Pose(hero,centerSlash,0);
                var lToe=Bone(hero,"ball_l");
                if(lToe&&heroToeR&&heroFootR&&heroPelvis){
                    var bootHeading=Vector3.ProjectOnPlane(lToe.position-heroFootL.position+
                        heroToeR.position-heroFootR.position,Vector3.up);
                    if(bootHeading.sqrMagnitude>.0001f)
                        heroPelvisFront=heroPelvis.InverseTransformDirection(bootHeading.normalized);
                }
                frontRestReady=true;
            }
            upperBody=heroSpine.GetComponentsInChildren<Transform>(true);
            breathing=new Quaternion[upperBody.Length];
            heroChestIdle=Bone(hero,"spine_03");
            heroNeckIdle=Bone(hero,"neck_01");heroHeadIdle=Bone(hero,"head");
            heroShoulderLIdle=Bone(hero,"clavicle_l");heroShoulderRIdle=Bone(hero,"clavicle_r");
            heroIdleBones=new[]{heroSpine,heroChestIdle,heroNeckIdle,heroHeadIdle,heroShoulderLIdle,heroShoulderRIdle};
            heroIdleBase=new Quaternion[heroIdleBones.Length];
            heroBalanceLegs=new[]{heroLegL,heroKneeL,heroFootL,heroLegR,heroKneeR,heroFootR};
            heroBalanceBase=new Quaternion[heroBalanceLegs.Length];
            foePelvisForDrops=Bone(foe,"Pelvis");
            InitImpactDrops();
            InitFoeCry();
            InitWear();
            ResetFight();
        }
        void ResetFight(){
            ClearMedicInfection();
            ResetImpactDrops();
            ResetWear();
            if(crySource)crySource.Stop();
            cryPaused=false;
            rules=DuelRulesBridge.Open(campaignScene); active=last=lastHeroAttack=null; now=start=enemyAt=0; deadline=rules.TurnTime;
            paused=replay=false; heroHp=rules.HeroHp; foeHp=rules.EnemyHp;
            touchStart=null; label=""; ClearHitArt();
        }
        double Roll(){ return (double)Random.Range(0,16777216)/16777216; }
        void Begin(Command cmd,Direction dir){
            var evt=rules.Resolve(cmd,dir,Roll());
            if(evt==null)return;
            ClearHitArt();
            active=last=evt;
            if(evt.Actor==Side.Hero&&evt.Kind==Command.Attack)lastHeroAttack=evt;
            start=now; deadline=now+rules.TurnTime;
            label=evt.Kind==Command.Timeout?"Время вышло":evt.Kind==Command.Heal?"Аптечка: +"+evt.Amount+" HP":
                evt.Kind==Command.Food?"Паёк: +"+evt.Amount+" HP":evt.Kind==Command.Power?"Стимулятор":evt.Kind==Command.Guard?"Щит":
                (evt.Actor==Side.Hero?"Выживший: ":EnemyName+": ")+(evt.Hit?"−"+evt.Amount+" HP":"промах")+(evt.Combo!=null?" · комбо":"");
        }
        bool PlayerTurn(){ return rules!=null && !paused && active==null && !rules.Finished && rules.Actor==Side.Hero && now<deadline; }
        void DirectionInput(Direction dir){ if(PlayerTurn())Begin(Command.Attack,dir); }
        // The three buttons keep their gameplay direction. The Survivor always
        // presents the exact normal center hit: same clip, arc and hit response.
        static Direction VisualDirection(DuelEvent evt){
            return evt.Actor==Side.Hero?Direction.Center:evt.Direction;
        }
        void Update(){
            if(rules==null||paused)return;
            now+=Time.unscaledDeltaTime*1000;
            if(active!=null){
                var p=TurnDuel.Progress(now-start,active.Kind==Command.Attack&&active.Hit,replay);
                if(p>=TurnDuel.Contact&&!replay){heroHp=active.HeroHp;foeHp=active.EnemyHp;}
                if(p>=1){
                    if(replay)deadline+=now-replayStart;
                    else enemyAt=now+rules.EnemyDelay;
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
#if ENABLE_INPUT_SYSTEM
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
#elif ENABLE_LEGACY_INPUT_MANAGER
            if(Input.GetKeyDown(KeyCode.UpArrow))DirectionInput(Direction.Up);
            if(Input.GetKeyDown(KeyCode.RightArrow))DirectionInput(Direction.Center);
            if(Input.GetKeyDown(KeyCode.DownArrow))DirectionInput(Direction.Down);
#endif
        }
        ApprovedCenterStrike CaptureApproved(AnimationClip clip,string trackName){
            if(!clip)return null;
            Pose(hero,clip,0);
            return ApprovedCenterStrike.Load(name=>Bone(hero,name),trackName);
        }
        ApprovedCenterStrike lastApproved;
        void SampleSurvivor(bool attacking,float phase,ApprovedCenterStrike approved){
            float loop=Mathf.Repeat((float)(now*.001/3.52),1f);
            if(!attacking){
                Pose(hero,quiet,loop);
                AddHeroIdle();
                return;
            }
            if(approvedNativeStrike){
                Pose(hero,approvedNativeStrike,phase);
                return;
            }
            if(approved!=null){
                Pose(hero,centerSlash,phase);
                approved.Apply(phase);
                lastApproved=approved;
                return;
            }
            // Fade only torso rotations. The step and the shoe contacts stay on the authored track.
            float rest=GuardEnvelope(phase);
            if(rest>0f){
                Pose(hero,quiet,loop);
                AddHeroIdle();
                for(int i=0;i<upperBody.Length;i++)breathing[i]=upperBody[i].localRotation;
                ClearHeroIdle();
            }
            Pose(hero,centerSlash,phase);
            if(rest>0f)for(int i=0;i<upperBody.Length;i++){
                var b=upperBody[i];b.localRotation=Quaternion.Slerp(b.localRotation,breathing[i],rest);
            }
        }
        void AddHeroIdle(){
            if(!quiet||!heroStage||!foeStage||!heroChestIdle)return;
            var up=Vector3.up;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            var lean=Vector3.Cross(up,forward);
            float seconds=(float)(now*.001);
            float inhale=Breath(seconds+.42f,3.35f,.38f);
            float delayed=Breath(seconds+.19f,3.35f,.38f);
            // Quiet guard: a breath rises through the chest, not a side-to-side swing.
            for(int i=0;i<heroIdleBones.Length;i++)if(heroIdleBones[i])heroIdleBase[i]=heroIdleBones[i].localRotation;
            heroIdleApplied=true;
            TurnWorld(heroSpine,lean,1.05f*inhale);
            TurnWorld(heroChestIdle,lean,1.25f*delayed);
            TurnWorld(heroNeckIdle,lean,-.75f*delayed);
            TurnWorld(heroHeadIdle,lean,-.45f*inhale);
            TurnWorld(heroShoulderLIdle,forward,.95f*delayed);
            TurnWorld(heroShoulderRIdle,forward,-.65f*delayed);
        }
        void ClearHeroIdle(){
            if(!heroIdleApplied)return;
            for(int i=heroIdleBones.Length-1;i>=0;i--)if(heroIdleBones[i])heroIdleBones[i].localRotation=heroIdleBase[i];
            heroIdleApplied=false;
        }
        void AddHeroBalance(float amount,Vector3 impactOffset,Vector3 recoveryFoot,Vector3 away){
            if(amount<=.0001f||!heroPelvis||!heroLegL||!heroKneeL||!heroFootL||!heroLegR||!heroKneeR||!heroFootR)return;
            var left=new FootGoal(heroLegL,heroKneeL,heroFootL);
            var right=new FootGoal(heroLegR,heroKneeR,heroFootR);
            var direction=Vector3.ProjectOnPlane(left.point-right.point,Vector3.up).normalized;
            if(direction.sqrMagnitude<.1f)return;
            var lPole=RestKneePole(heroLegL,heroKneeL,heroFootL);
            var rPole=RestKneePole(heroLegR,heroKneeR,heroFootR);
            float lFlex=KneeAngle(heroLegL.position,heroKneeL.position,left.point);
            float rFlex=KneeAngle(heroLegR.position,heroKneeR.position,right.point);
            float seconds=(float)(now*.001);
            float transfer=.5f+.5f*Breath(seconds+.6f,4.7f,.44f);
            var lateral=direction*((transfer-.5f)*.026f*amount);
            float desiredKnee=rFlex-(1.4f+1.6f*(1f-transfer))*amount;
            var axis=heroLegR.position+lateral-right.point;
            float span=right.upper*right.upper+right.lower*right.lower-
                       2f*right.upper*right.lower*Mathf.Cos(desiredKnee*Mathf.Deg2Rad);
            float heightSq=span-Vector3.ProjectOnPlane(axis,Vector3.up).sqrMagnitude;
            if(heightSq<=0f)return;
            float height=Mathf.Clamp(Mathf.Sqrt(heightSq)-axis.y,-.013f,.013f);
            var offset=lateral+Vector3.up*height+impactOffset;
            var origin=heroPelvis.position;
            heroBalancePelvisBase=heroPelvis.localPosition;
            for(int i=0;i<heroBalanceLegs.Length;i++)heroBalanceBase[i]=heroBalanceLegs[i].localRotation;
            var leftAnchor=left.point;
            var rightAnchor=right.point;
            bool rightBack=Vector3.Dot(rightAnchor-leftAnchor,away)>0f;
            // Keep the front boot planted while the rear boot catches the backward shift.
            bool Fit(float gain,out Vector3 l,out Vector3 r){
                heroPelvis.position=origin+offset*gain;
                left.point=leftAnchor+(rightBack?Vector3.zero:recoveryFoot*gain);
                right.point=rightAnchor+(rightBack?recoveryFoot*gain:Vector3.zero);
                r=Vector3.zero;
                return PlanScavengerKnee(heroLegL,heroKneeL,heroFootL,left,lPole,lFlex,out l,178f)&&
                       PlanScavengerKnee(heroLegR,heroKneeR,heroFootR,right,rPole,rFlex,out r,178f);
            }
            if(!Fit(1f,out var lKnee,out var rKnee)){
                float low=-1f,high=1f;
                for(int i=1;i<=3;i++){
                    float probe=Mathf.Max(0f,1f-i*.35f);
                    if(Fit(probe,out _,out _)){low=probe;break;}
                    high=probe;
                }
                if(low<0f){heroPelvis.localPosition=heroBalancePelvisBase;return;}
                for(int i=0;i<8;i++){
                    float mid=(low+high)*.5f;
                    if(Fit(mid,out _,out _))low=mid;else high=mid;
                }
                if(!Fit(low,out lKnee,out rKnee)){heroPelvis.localPosition=heroBalancePelvisBase;return;}
            }
            CommitLeg(heroLegL,heroKneeL,heroFootL,left,lKnee);
            CommitLeg(heroLegR,heroKneeR,heroFootR,right,rKnee);
            heroBalanceApplied=true;
        }
        void ClearHeroBalance(){
            if(!heroBalanceApplied)return;
            heroPelvis.localPosition=heroBalancePelvisBase;
            for(int i=0;i<heroBalanceLegs.Length;i++)heroBalanceLegs[i].localRotation=heroBalanceBase[i];
            heroBalanceApplied=false;
        }
        static void Pose(GameObject obj,AnimationClip clip,float progress){ if(obj&&clip)clip.SampleAnimation(obj,Mathf.Clamp01(progress)*clip.length); }
        void LateUpdate(){
            if(rules==null)return;
            if(crySource&&cryPaused!=paused){
                if(paused)crySource.Pause();else crySource.UnPause();
                cryPaused=paused;
            }
            if(Screen.width!=framedWidth||Screen.height!=framedHeight)FrameCamera();
            if(foeStepReady&&foeStage)foeStage.position=foeRestRoot;
            if(heroStage)heroStage.position=heroRestRoot;
            var evt=active;
            bool attack=evt!=null&&evt.Kind==Command.Attack;
            var p=evt==null?0f:(float)TurnDuel.Progress(now-start,attack&&evt.Hit,replay);
            bool heroAttacks=attack&&evt.Actor==Side.Hero;
            bool foeAttacks=attack&&evt.Actor==Side.Enemy;
            if(toeWasPivoted&&heroToeR){heroToeR.localRotation=toeSampleLocal;toeWasPivoted=false;}
            ClearHeroBalance();
            ClearHeroIdle();
            lastApproved?.Clear();
            lastApproved=null;
            var approved=heroAttacks?approvedCenter:null;
            SampleSurvivor(heroAttacks,p,approved);
            bool heroTakesHit=foeAttacks&&evt.Hit&&p>=TurnDuel.Contact;
            float recoil=heroTakesHit?HeroHitEnvelope(p):0f;
            bool heavyHit=heroTakesHit&&evt.Combo!=null&&foeHeavy;
            Vector3 away=heroTakesHit&&heroStage&&foeStage?
                Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized:Vector3.zero;
            var hitOffset=away*(recoil*(heavyHit?.040f:.030f))-Vector3.up*(.010f*recoil);
            var recoveryFoot=Vector3.zero;
            if(heroTakesHit&&away.sqrMagnitude>.1f){
                float stepTime=StepPhase(p,(float)TurnDuel.Contact,1f);
                float outBeat=StepPhase(stepTime,.09f,.48f);
                float backBeat=StepPhase(stepTime,.64f,.99f);
                float step=StepRamp(outBeat)*(1f-StepRamp(backBeat));
                float lift=.043f*StepLift(outBeat)+.039f*StepLift(backBeat);
                float follow=StepRamp(StepPhase(stepTime,.12f,.47f))*(1f-StepRamp(StepPhase(stepTime,.61f,1f)));
                recoveryFoot=away*((heavyHit?.216f:.192f)*step)+Vector3.up*lift;
                hitOffset+=away*((heavyHit?.079f:.065f)*follow)-Vector3.up*(.012f*follow+.048f*step*step);
            }
            if(approved==null&&!(heroAttacks&&approvedNativeStrike))AddHeroBalance(heroAttacks?GuardEnvelope(p):1f,hitOffset,recoveryFoot,away);
            if(heroTakesHit&&recoil>.0001f)ShowHeroRecoil(away,p,recoil,heavyHit);
            if(heroAttacks&&approved==null&&!approvedNativeStrike){
                ShortenHeroLeadStep();
                SoftenHeroSupport(p,true);
            }
            ClearScavengerPain();
            if(foeAttacks){
                bool heavy=evt.Combo!=null&&foeHeavy;
                var strike=heavy?foeHeavy:foeClaw;
                float strikeClipContact=heavy?16f/39f:14f/31f;
                float medicPhase=p<(float)TurnDuel.Contact?
                    Mathf.Lerp(0,strikeClipContact,p/(float)TurnDuel.Contact):
                    Mathf.Lerp(strikeClipContact,1,(p-(float)TurnDuel.Contact)/(1-(float)TurnDuel.Contact));
                float giantContact=heavy?21f/47f:16f/38f;
                float giantPhase=p<(float)TurnDuel.Contact?
                    Mathf.Lerp(0,giantContact,p/(float)TurnDuel.Contact):
                    Mathf.Lerp(giantContact,1,(p-(float)TurnDuel.Contact)/(1-(float)TurnDuel.Contact));
                Pose(foe,strike,colossusFoe?giantPhase:medicFoe?medicPhase:ScavengerStrikeClipPhase(p,heavy));
                if(strike&&medicFoe)ApplyMedicLunge(evt,p);
                if(strike&&!medicFoe){
                    ApplyFoeStep(p);
                    if(!colossusFoe)TightenScavengerImpact(p,heavy);
                }
            }
            else if(heroAttacks&&evt.Hit&&p>=TurnDuel.Contact){
                float hitClip=(p-(float)TurnDuel.Contact)/(1-(float)TurnDuel.Contact);
                Pose(foe,evt.EnemyHp==0&&foeDeath?foeDeath:foeHit,hitClip);
                if(evt.EnemyHp>0){
                    if(medicFoe)ApplyMedicRecoil(p);else RecoilStep(p,false);
                    ShowScavengerRecoil(p,Direction.Center,false);
                }
            }
            else if(foeHp==0&&!replay)Pose(foe,foeDeath,1);
            else {
                Pose(foe,foeIdle,foeIdle&&foeIdle.length>0?(float)(now*.001%foeIdle.length/foeIdle.length):0);
                if(foeIdle&&foeHp>0){if(medicFoe)ApplyMedicIdle();else if(!attack)ApplyFoeIdle();}
            }
            if(foeAttacks&&evt.Hit)UpdateEnemyHitArt(evt,p);
            else UpdateHitArt(evt,heroAttacks,p);
            UpdateImpactDrops(evt,attack,p);
            UpdateWear(evt,attack,p);
            UpdateMedicInfection(evt,foeAttacks,p);
            UpdateMedicCloth(evt,heroAttacks,p);
        }
        struct WearPin {
            public bool valid;
            public int a,b,c;
            public float face;
            public Vector3 bary;
        }
        sealed class WearSurface {
            public bool medicGarment;
            public SkinnedMeshRenderer renderer;
            public Mesh baked;
            public int[] indices;
            public int frame=-1;
            public readonly System.Collections.Generic.List<Vector3> positions=new System.Collections.Generic.List<Vector3>();
        }
        sealed class WearPatch {
            public WearSurface source;
            public WearPin[] pins;
            public Mesh mesh;
            public MeshRenderer renderer;
            public Vector3[] vertices;
            public int hits;
        }
        const int WearGrid=15;
        readonly WearPatch[] marks=new WearPatch[6];
        readonly System.Collections.Generic.List<WearSurface> wearSurfaces=new System.Collections.Generic.List<WearSurface>();
        readonly Texture2D[] wearTextures=new Texture2D[2];
        MaterialPropertyBlock wearProps;
        DuelEvent markedEvent;
        double lastWearSample=double.NaN;

        void InitWear(){
            if(!arc||!arc.sharedMaterial||!duelCamera)return;
            wearProps=new MaterialPropertyBlock();
            wearTextures[0]=MakeWearTexture(false);
            wearTextures[1]=MakeWearTexture(true);
            AddWearSurfaces(hero,true);
            AddWearSurfaces(foe,false);
        }
        static bool WearPart(string n,bool onHero,Direction dir){
            if(onHero){
                if(dir==Direction.Down)return n=="CargoPants";
                if(dir==Direction.Up)return n=="FieldJacket"||n=="Sleeves";
                return n=="FieldJacket"||n=="Satchel";
            }
            if(dir==Direction.Down)return n.StartsWith("12")||n.StartsWith("13")||n.StartsWith("15")||n.StartsWith("18");
            if(dir==Direction.Up)return n.StartsWith("01")||n.StartsWith("03")||n.StartsWith("16")||n.StartsWith("17");
            return n.StartsWith("01")||n.StartsWith("12")||n.StartsWith("04")||n.StartsWith("13");
        }
        void AddWearSurfaces(GameObject actor,bool onHero){
            if(!actor)return;
            foreach(var r in actor.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                if(!r.sharedMesh)continue;
                bool medicGarment=medicFoe&&!onHero&&actor==foe;
                if(!medicGarment&&!WearPart(r.name,onHero,Direction.Up)&&!WearPart(r.name,onHero,Direction.Center)&&!WearPart(r.name,onHero,Direction.Down))continue;
                var mesh=new Mesh{name="Wear pose sample"};
                mesh.MarkDynamic();
                wearSurfaces.Add(new WearSurface{renderer=r,baked=mesh,medicGarment=medicGarment});
            }
        }
        static Texture2D MakeWearTexture(bool worn){
            const int size=96;
            var tex=new Texture2D(size,size,TextureFormat.RGBA32,true,false){wrapMode=TextureWrapMode.Clamp,filterMode=FilterMode.Bilinear,name=worn?"Stain and scuff":"Cloth stain"};
            var colors=new Color32[size*size];
            for(int y=0;y<size;y++)for(int x=0;x<size;x++){
                float u=2f*(x+.5f)/size-1f,v=2f*(y+.5f)/size-1f;
                float z=Mathf.Atan2(v,u);
                float r=Mathf.Sqrt(u*u+v*v);
                float edge=.71f+.085f*Mathf.Sin(3f*z+.8f)+.067f*Mathf.Sin(7f*z-1f)+.052f*Mathf.Sin(13f*z+.7f);
                float grain=DropUnit(x*541+y*1289+93);
                float a=(1f-StepRamp(StepPhase(r+grain*.08f,edge-.21f,edge+.07f)))*(.69f+.31f*grain);
                float cut=Mathf.Abs(v-.37f*u-.05f-.018f*Mathf.Sin(12f*u));
                bool scuff=worn&&Mathf.Abs(u)<.45f&&cut<.031f+grain*.022f&&a>.16f;
                var red=(byte)(58f+43f*grain);
                var green=(byte)(5f+7f*grain);
                var blue=(byte)(16f+13f*grain);
                colors[y*size+x]=scuff?new Color32(137,105,88,(byte)(95f+88f*a)):
                    new Color32(red,green,blue,(byte)(225f*a));
            }
            tex.SetPixels32(colors);
            tex.Apply(true,true);
            return tex;
        }
        void ResetWear(){
            ResetMedicCloth();
            markedEvent=null;lastWearSample=double.NaN;
            for(int i=0;i<marks.Length;i++)if(marks[i]!=null){
                marks[i].renderer.enabled=false;
                Destroy(marks[i].renderer.gameObject);Destroy(marks[i].mesh);
                marks[i]=null;
            }
        }
        void DestroyWear(){
            foreach(var p in marks)if(p!=null&&p.mesh)Destroy(p.mesh);
            foreach(var w in wearSurfaces)if(w.baked)Destroy(w.baked);
            foreach(var t in wearTextures)if(t)Destroy(t);
        }
        static void SampleWearSurface(WearSurface w){
            if(w.frame==Time.frameCount)return;
            w.renderer.BakeMesh(w.baked,false);
            w.baked.GetVertices(w.positions);
            if(w.indices==null)w.indices=w.baked.triangles;
            w.frame=Time.frameCount;
        }
        Vector3 WearCenter(bool onHero,Direction dir){
            var pelvis=onHero?heroPelvis:foePelvisForDrops;
            var chest=onHero?heroChestIdle:foeChestIdle;
            var neck=onHero?heroNeckIdle:foeNeckIdle;
            Vector3 p=pelvis?pelvis.position:(onHero?hero:foe).transform.position+Vector3.up*.90f;
            Vector3 c=chest?chest.position:p+Vector3.up*.30f;
            Vector3 n=neck?neck.position:c+Vector3.up*.22f;
            if(dir==Direction.Up)return Vector3.Lerp(c,n,.65f);
            if(dir==Direction.Center)return onHero?Vector3.Lerp(c,p,.12f):c+Vector3.up*.058f;
            if(!onHero){
                var towardHero=heroStage&&foeStage?
                    Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized:Vector3.left;
                return p+towardHero*.168f+Vector3.up*.045f;
            }
            var facing=-duelCamera.transform.forward;
            var left=ThighImpact(heroLegL,heroKneeL,p-Vector3.up*.18f);
            var right=ThighImpact(heroLegR,heroKneeR,p-Vector3.up*.18f);
            return Vector3.Dot(left-right,facing)>=0f?left:right;
        }
        void UpdateWear(DuelEvent evt,bool attack,float p){
            if(wearProps==null)return;
            if(attack&&evt.Hit&&evt.Amount>0&&p>=TurnDuel.Contact&&!replay&&markedEvent!=evt){
                markedEvent=evt;
                bool onHero=evt.Actor==Side.Enemy;
                var direction=VisualDirection(evt);
                int slot=(onHero?0:3)+(int)direction;
                if(marks[slot]==null)marks[slot]=BuildWear(onHero,direction);
                else marks[slot].hits=Mathf.Min(4,marks[slot].hits+1);
                var patch=marks[slot];
                if(patch!=null){
                    wearProps.SetTexture("_MainTex",patch.hits>=2?wearTextures[1]:wearTextures[0]);
                    wearProps.SetColor("_Color",new Color(1f,1f,1f,.50f+.115f*patch.hits));
                    patch.renderer.SetPropertyBlock(wearProps);
                }
            }
            if(lastWearSample==now)return;
            lastWearSample=now;
            foreach(var patch in marks)if(patch!=null)RefreshWear(patch);
        }
        WearPatch BuildWear(bool onHero,Direction dir,Vector3? contact=null,bool medicGarmentOnly=false){
            Transform root=(onHero?hero:foe).transform;
            Vector3 center=contact??WearCenter(onHero,dir);
            var cam=duelCamera.transform;
            // Shift a little to the visible side, not off the selected garment.
            var across=cam.right;
            var up=cam.up;
            var toward=-cam.forward;
            if(!contact.HasValue)center+=across*(onHero?.055f:-.055f);
            float width=dir==Direction.Down?.30f:.34f,height=dir==Direction.Up?.27f:.32f;
            if(contact.HasValue){width*=1.24f;height*=1.22f;}
            if(medicGarmentOnly){width=.195f;height=.196f;}
            WearSurface winner=null;
            WearPin[] selected=null;
            int[] selectedTris=null;
            int best=0;
            foreach(var w in wearSurfaces){
                if(!w.renderer||!w.renderer.transform.IsChildOf(root))continue;
                if(medicGarmentOnly?!w.medicGarment:(w.medicGarment||!WearPart(w.renderer.name,onHero,dir)))continue;
                SampleWearSurface(w);
                var pins=ProjectWear(w,center,across,up,toward,width,height);
                var tris=WearTriangles(pins,w);
                if(tris.Length<=best)continue;
                best=tris.Length;winner=w;selected=pins;selectedTris=tris;
            }
            if(winner==null||best<12)return null;
            var obj=new GameObject("Cloth mark "+dir);
            obj.transform.SetParent(winner.renderer.transform,false);
            var renderer=obj.AddComponent<MeshRenderer>();
            var filter=obj.AddComponent<MeshFilter>();
            renderer.sharedMaterial=arc.sharedMaterial;
            renderer.sortingLayerID=arc.sortingLayerID;
            renderer.sortingOrder=arc.sortingOrder+1;
            renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            renderer.receiveShadows=false;
            var mesh=new Mesh{name="Surface attached wear"};
            mesh.MarkDynamic();
            var verts=new Vector3[WearGrid*WearGrid];
            var uv=new Vector2[verts.Length];var colors=new Color32[verts.Length];
            for(int i=0;i<verts.Length;i++){
                uv[i]=new Vector2((i%WearGrid)/(float)(WearGrid-1),(i/WearGrid)/(float)(WearGrid-1));
                colors[i]=new Color32(255,255,255,255);
            }
            mesh.vertices=verts;mesh.uv=uv;mesh.colors32=colors;mesh.triangles=selectedTris;
            filter.sharedMesh=mesh;
            return new WearPatch{source=winner,mesh=mesh,renderer=renderer,pins=selected,vertices=verts,hits=1};
        }
        static WearPin[] ProjectWear(WearSurface w,Vector3 center,Vector3 right,Vector3 up,Vector3 toward,float width,float height){
            var pins=new WearPin[WearGrid*WearGrid];var max=new float[pins.Length];
            for(int i=0;i<max.Length;i++)max[i]=-9f;
            var proj=new Vector3[w.positions.Count];var tr=w.renderer.transform;
            for(int k=0;k<proj.Length;k++){
                var d=tr.TransformPoint(w.positions[k])-center;
                proj[k]=new Vector3(Vector3.Dot(d,right)/width+.5f,Vector3.Dot(d,up)/height+.5f,Vector3.Dot(d,toward));
            }
            int cells=WearGrid-1;
            for(int t=0;t+2<w.indices.Length;t+=3){
                int ia=w.indices[t],ib=w.indices[t+1],ic=w.indices[t+2];
                var a=proj[ia];var b=proj[ib];var c=proj[ic];
                var ab=b-a;var ac=c-a;
                float det=ab.x*ac.y-ab.y*ac.x;
                if(Mathf.Abs(det)<.000003f)continue;
                int x0=Mathf.Max(0,Mathf.CeilToInt(Mathf.Min(a.x,Mathf.Min(b.x,c.x))*cells));
                int x1=Mathf.Min(cells,Mathf.FloorToInt(Mathf.Max(a.x,Mathf.Max(b.x,c.x))*cells));
                int y0=Mathf.Max(0,Mathf.CeilToInt(Mathf.Min(a.y,Mathf.Min(b.y,c.y))*cells));
                int y1=Mathf.Min(cells,Mathf.FloorToInt(Mathf.Max(a.y,Mathf.Max(b.y,c.y))*cells));
                if(x0>x1||y0>y1)continue;
                var normal=Vector3.Cross(w.positions[ib]-w.positions[ia],w.positions[ic]-w.positions[ia]);
                float face=Vector3.Dot(tr.TransformDirection(normal),toward)>=0f?1f:-1f;
                for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){
                    float dx=(float)x/cells-a.x,dy=(float)y/cells-a.y;
                    float v=(dx*ac.y-dy*ac.x)/det,z=(ab.x*dy-ab.y*dx)/det,u=1f-v-z;
                    if(u<-.00001f||v<-.00001f||z<-.00001f)continue;
                    float depth=u*a.z+v*b.z+z*c.z;
                    int i=y*WearGrid+x;
                    if(depth<=max[i])continue;
                    max[i]=depth;
                    pins[i]=new WearPin{valid=true,a=ia,b=ib,c=ic,face=face,bary=new Vector3(u,v,z)};
                }
            }
            return pins;
        }
        static Vector3 WearPosition(WearSurface w,WearPin i){
            return w.positions[i.a]*i.bary.x+w.positions[i.b]*i.bary.y+w.positions[i.c]*i.bary.z;
        }
        static int[] WearTriangles(WearPin[] pins,WearSurface w){
            var tris=new System.Collections.Generic.List<int>();
            void TryTri(int a,int b,int c){
                if(!pins[a].valid||!pins[b].valid||!pins[c].valid)return;
                var x=w.renderer.transform.TransformPoint(WearPosition(w,pins[a]));
                var y=w.renderer.transform.TransformPoint(WearPosition(w,pins[b]));
                var z=w.renderer.transform.TransformPoint(WearPosition(w,pins[c]));
                if((x-y).sqrMagnitude>.0064f||(y-z).sqrMagnitude>.0064f||(z-x).sqrMagnitude>.0064f)return;
                tris.Add(a);tris.Add(b);tris.Add(c);
            }
            for(int y=0;y<WearGrid-1;y++)for(int x=0;x<WearGrid-1;x++){
                int a=y*WearGrid+x,b=a+1,c=a+WearGrid,d=c+1;
                TryTri(a,c,b);TryTri(b,c,d);
            }
            return tris.ToArray();
        }
        static void RefreshWear(WearPatch patch,float surfaceLift=.0028f){
            var w=patch.source;
            SampleWearSurface(w);
            var tr=w.renderer.transform;
            for(int j=0;j<patch.pins.Length;j++){
                var pin=patch.pins[j];
                if(!pin.valid)continue;
                var point=WearPosition(w,pin);
                var n=Vector3.Cross(w.positions[pin.b]-w.positions[pin.a],w.positions[pin.c]-w.positions[pin.a]).normalized*pin.face;
                var outward=tr.TransformDirection(n).normalized*surfaceLift;
                patch.vertices[j]=point+tr.InverseTransformVector(outward);
            }
            patch.mesh.vertices=patch.vertices;patch.mesh.RecalculateBounds();
        }
        void InitImpactDrops(){
            if(!arc||!arc.sharedMaterial)return;
            var obj=new GameObject("Impact droplets");
            obj.transform.SetParent(transform,false);
            var filter=obj.AddComponent<MeshFilter>();
            dropRenderer=obj.AddComponent<MeshRenderer>();
            dropRenderer.sharedMaterial=arc.sharedMaterial;
            dropRenderer.sortingLayerID=arc.sortingLayerID;
            dropRenderer.sortingOrder=arc.sortingOrder+4;
            dropRenderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            dropRenderer.receiveShadows=false;dropRenderer.enabled=false;
            dropMesh=new Mesh{name="Impact droplets mesh"};
            dropMesh.MarkDynamic();
            var indices=new int[DropCapacity*DropSides*9];
            var uv=new Vector2[DropCapacity*DropStride];
            for(int i=0;i<DropCapacity;i++){
                int v=i*DropStride;
                uv[v]=new Vector2(.5f,.5f);
                for(int k=0;k<DropSides;k++){
                    float theta=2f*Mathf.PI*k/DropSides;
                    float z=Mathf.Cos(theta);
                    float irregular=.92f+.16f*DropUnit(i*53+k*131+3);
                    dropOutline[i*DropSides+k]=new Vector2(Mathf.Sin(theta)*(.85f+.26f*z)*irregular,
                        (z-.43f*Mathf.Pow(Mathf.Max(0f,-z),3f))*irregular);
                    int next=(k+1)%DropSides;
                    int a=v+1+k,b=v+1+next,c=a+DropSides,d=b+DropSides;
                    int t=(i*DropSides+k)*9;
                    indices[t]=v;indices[t+1]=a;indices[t+2]=b;
                    indices[t+3]=a;indices[t+4]=c;indices[t+5]=b;
                    indices[t+6]=b;indices[t+7]=c;indices[t+8]=d;
                    uv[a]=uv[c]=new Vector2(.5f,.5f);
                }
            }
            dropMesh.vertices=dropVertices;
            dropMesh.uv=uv;
            dropMesh.colors32=dropColors;
            dropMesh.triangles=indices;
            filter.sharedMesh=dropMesh;
        }
        void OnDestroy(){
            ClearMedicInfection();
            if(infectionMaterial)Destroy(infectionMaterial);
            if(medicClothMaterial)Destroy(medicClothMaterial);
            DestroyWear();
            if(dropMesh)Destroy(dropMesh);
            if(foeCry)Destroy(foeCry);
        }
        void ResetImpactDrops(){
            dropEvent=null;dropPhase=0f;
            if(dropRenderer)dropRenderer.enabled=false;
        }
        static float DropUnit(int key){
            unchecked{
                uint x=(uint)key;
                x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;
                return (x&65535u)/65535f;
            }
        }
        void InitFoeCry(){
            if(!foe)return;
            if(duelCamera&&!FindAnyObjectByType<AudioListener>())duelCamera.gameObject.AddComponent<AudioListener>();
            var source=new GameObject("Scavenger hit cry");
            source.transform.SetParent(foeHeadIdle?foeHeadIdle:foe.transform,false);
            crySource=source.AddComponent<AudioSource>();
            crySource.playOnAwake=false;
            crySource.spatialBlend=.15f;
            crySource.dopplerLevel=0f;
            crySource.minDistance=2f;
            var raw=System.Convert.FromBase64String(CryPayload);
            var samples=new float[raw.Length];
            for(int i=0;i<raw.Length;i++){
                float value=(raw[i]-128)/127f;
                samples[i]=Mathf.Sign(value)*value*value;
            }
            foeCry=AudioClip.Create("Scavenger pain vocal",samples.Length,1,24000,false);
            foeCry.SetData(samples,0);
        }
        void PlayFoeCry(bool combo){
            if(!crySource||!foeCry)return;
            crySource.pitch=replay?.87f:combo?.92f:1f;
            crySource.PlayOneShot(foeCry,combo?.73f:.64f);
        }
        const string CryPayload=
            "gICAgICBgYGBgYGBgYKCgoKCg4ODhISEhYWFhYaGhoaHh4iIiImJiYmJiomJiYiHh4aGhIB9e3l4d3d2dnV1dXV1dXV2dXV1dnd4eHp6enl5eHh3dnZ2dnZ1" +
            "dnZ3eHl6eXl5eHd1dHR0dXV1dHJwb25tbGxrampqamttbW5ub3BwcXJycXJycnJzc3Jwb29ubm1ub3Fyc3N0d3d4fIWIiYaIjZKVl5mbnZ+ipKWnqKmqq6us" +
            "ra2ur7CwsK+urq2sq6qpqampqamop6ampaSjoaCenZ6foqSko6Gdl46DdnFua2lpa2xsaGNeWldVU1NVV1lZWllZWFhYWVpcX2BjaG1xc3JuaGNiYmNjZGJg" +
            "XVlVU1JSUlFQUE9OTk9RUVFRU1VWV1dXWFhWVldYWltbXFpaW1laXWBla25yd4uNjpGSlJmcn6CfoKGio6WorLG0tre6vL6/v7/Bw8bHx8fHx8bGxcPCwLu4" +
            "trS0tbOyr62urquoop2XjnVpYV9cWFZVVlZSUE9QUVNVV1hXVFFPT01MTk5QUlNVWWBhY2NgYWBcW15iYl5aVlBOT1BPT09NS0hEQT4+PTw9PkBCQ0VHRkRC" +
            "QENFRklKTlRZYWNkXltbXmVnZ2tzjpidn5+clHhuZ2JkZ2djY2NldpWksLW8wMXJy8/S1tnb3d7g4eHg393c29nY19fW1tXU09LQ0M7KxsG+ubawrq6xr7Cu" +
            "qqmkopuTbmRhW1lXWVhWUUxJRkE+Ojo6Ozo4OTo9P0BDQ0RDREdJS0xQV15nZ2dnaWhlYWBcV1BOSkhFQz88Ozk2NDQ1NjU0MjIxMTI1ODo7PD1AQ0hNT1JU" +
            "VFddaHaVn6amn5eHcGZgW1dWWF5gZmdpbnSHkpyiqrK6wMbLz9PU1tfW1NLQzs7Oz83LyMTBwMDAvr29v8HBwMDBvry6t7Szr66urKumoZmNal1XVFVTU1FQ" +
            "T0xJRUFAPz9BQkJDREZIR0ZHRklJSkxRVVtjbG9taGBZWFldXVtaXF1eYF9bWVZSUVJVWVpcXmFkamppZGBcV1dWVVRSUlVWWF1hYF5eW1hYXWZxjZeeoJ+c" +
            "mpudo6itsLS3u8DFyMrLy8zN0NLU1dTV1dXV1NPS0M7LycfGxMG/vby6tbGuq6uqqqiimHVoY2FgXlxYVVFOSkZCPz49Pj9BREdISUtNTU5SVFlfY2ZscoqN" +
            "fHFtaGReWVRQTk5PT1BNTElIR0dISUpJSUpKSkhISUxPUVBPTUtLTU9RVFRWV1dZW1taW15ianCHmJ2kqauvsrS2ury/wMPGyczOz9DR0dHPy8jGxcbGw8LA" +
            "v7y4saiglXZnXl1bXV5jZWVmY2BdWFZYW19hYV9eXmBgWlVSTUxLS0xNTU1NTE1OT1JWWFlZXF9eXFpWVFFSUU5KSklISkxRUVBOT1JVVltdXmFlZ2hnanF/" +
            "iZGWnKOkoJqYnqavtLa4u77BwsPExsjKztDS1NbX2NjX1tXU09LPzMrIyMjHxMC8tKynoJWDZ1xYVVJNSEI+Ozo4NjU2Nzg6Ojo4OTo8PT4+PkFDRUhOUlRR" +
            "TklIR0hMT1FOSUZCQD06OTk3ODk5Oz5CRUpNT05RWGFlb5CTiouTmKCjoqKgoKKnrK2vr7Gzub7DyMvN0NPX2Nna2tnW1NHPzsvIwru0q6aej2hdWFdVU09M" +
            "SEQ/PTw+QkRGRUVHSkpLTVJXV1VTV11nbmpjWlRNS0xPVFxeYWJmY1tWU09LTEpMTkxJSEZHSUxQUVJSTk1NS09RUFBQVFVVXGFng5qhqLO5wMXJz9PW19rb" +
            "3t/h4+Pj4uPj4+Lh4d7a1M7HwLixr6qhjGFYU0tIR0dDPTYxLCkpKignJicpKiopKi0zNzk8Q0xSWFtgYmVpb3t1ZFdRTEtMTU5RUlJSTkhBPj5AQURISk5S" +
            "U1FNR0JCQ0JBQERKUmBpjJuhp7G4vMLFys3S19ve4ODh4uLi4eHf3dzc2NbRy8O4rp9xZGNobW1wY11aW1ZRTEdCPDo6Oz08OjY0MS4uMDM2Nzk8QURHTFJY" +
            "WVlbYWdoa3lydHSLlJNxZ1lPSUlKTk5NTUxJSEhNTk1KR0pMT1hdYnCPlJidoKettb3Fztbd4ubq7e/w8fHx8fHx8O7t6+jk39jOw7qxp5lsVUY8NzUxLSkk" +
            "IB4dHh4eHh8gIiYpLS8xNjtARkpOUVJPSkdHR0dLSkVAOzo4ODg6OTc0NDg8QkpMSklMUl1xlqKpr6+vrKminqGmr7e+w8nN0dPV1dPU09LT1tnb2tjV0cvE" +
            "v7ezr66ooZFuYFtaWldTS0M8OTg2NTU3ODY1Nzg7QENHTVNdZm12iZehoJt9bGFZVE9KRURFR0tPUU5LSEhHRkhITVZmi5WRi21kY15lbomWoaq0vcbP1trd" +
            "3t7f4uTl5eXk4+Ph3trY1M7IwLismWpcVlNMRT87OTYzMDAwMDEzNTg8Pz9DREVJTVVeanaFbGdfXVhXVlFLR0M+OjY2NjY2ODk7PT9AQkNFS1RcY2hvi5yk" +
            "rbe/x8vNzc/Q0dPV19fW1dPS0MzIxMC6s6icdWRaUktDPTc1MzIxMC8wMTM2Oj0+PkBCQ0ZKS1BTWFlaXl9hZmhqZV9WUUtLTFBUW1xcWFZSUU9PTk1KS09Y" +
            "a5iosLa9xMnMz9LV2Nrb3Nvb29nX1NDNysbEwb64rZxvWlBKQz87NjIuLSwrKikpKiorLzM6RE5ZX2BgZGlpZWZqZ15XU1FNSkZFQ0JERkhMTU5PVFdeapKd" +
            "oqKkpqqwtr3DxsrN0dPU1dTU1NLQzMfDwsC+urOqmnVjXlpZVU1KRUJBQD49Ozg1NDY5PEBHTVNaYWRiZWNhYF1YV1RQUFRZX2BiX15eW1xgaHZ8c3Jtampm" +
            "aGhqbHCVpa+3vMDFys/S09TV1tfY2dra2NfV0c3HvbOkkGxbUUxIRUI8NS8rKikoKSoqLC4xNj1FS1JXXFxcXWJtc3JlXFRNR0VEQ0BAPTw/RElQVVdZW11j" +
            "dpunrK2usrS3ur3Dyc7T1tnc3t/g4N/e3dvZ19XRzcjBuq2cbFlNSEI7ODQwLCspKSotMTU3OTs9P0JIUlhdYmyQoqeqpZyObV5YWFhYVE9IQ0JDRkpPVVZT" +
            "U1VeYnGVoqyzuby7v8LGy8/R1Nfb3uDi4+Tk5OPi4eHi4eDf29TNxrupeFREOjItKScmJSUlJSYnJycpKy8zOD1ESFFZYmJcVk9JQzw4MzExMC8wMzQzNDQ1" +
            "Njc4OTo7PUJNWmiEnKqytbi8wcjLzc/T1tfY2dfV0tHS1djY1tLMyMK5tK+nlm5bTUE4MCwrKSgmIyEhISAgHx4dHh4iKC80OUFIUl5xm6qyuLizp5BlWlJR" +
            "TUtGQkJDRkdISU5VWVthhJylra+rrKqprbe+yNLa4OXp6+vt7u7u7e3t6+fl4d7a1c3Dt6VqTkM9ODMwLCspJiQkJCQjIiAfIicsLzEyNDY3Oj4/QkdLTElF" +
            "Qj08Pjw9Pjw5NTQ2OTk6Ojw/RUhLUFdjcZWjr7fBytHX3uDj5ufn6Ofm5OPj5OTh3drVz8e+taqMWEk8NC0pJSUlJCMkJiovMTU2OkJOZJ2ut7q5uLawq56K" +
            "bl5TS0U/Ozo7OTo6PUBBREhLTlNXWFpYWllebJGdq7rH09zj6ezu8PHx8vLx8fDu7ezp5d/Wx7N0TD00LSYiIB4cHBsaGRocHyUqMThBTFhgX1lSUlRTT05P" +
            "UVBLRT05NTIxMDExNDk/SlRZWFteY3yaoaWlqa60uLu+w8fKzNDS1dfY1tbX1tLMycTBu7GeZU4/NTEvLSwsKykoJiUlJigtMTQ3OTxDSEtPUVZfcZWXlpaW" +
            "mZqZmpqak5F7a2hkW1dVUVNVV1VSVFVcY3ejtcHL0dTY2t3g4uTm5+fn5uTh3dfQycK5rZ1nU0Y8NS8sKCQiISEhIiQoLDE2Oj9ESU5QUlRaY3CSm5h2XlZT" +
            "UUxIREREQ0VITE5OT05PUVVgd5uhpKu0ury/w8bGxcXEx8jKzM/Q0dLRz8zJxsO+t6yaaFtVTUhCPjw4NzU0MjMzNTY5PUNLVl5ncYmLj4mHcmpqaWdoZGJf" +
            "W1hVVldaWl5jaGyEl5qfo6SmpaOemJ6lqrC5wcfO09XX19bW1dXV1dbW1tbT0MvFu7CdbVtORkE9OjYyLywqKSkqLDA0Nzo9QEVMVl9rfJKZmZGNdHN0dXZt" +
            "amFaU1BQUlNTUlJTUVJQT05MTlBWXWqSnaOqsrrBxcnNz9HU1dXU1NPT0tDMyMbBua6ij25jWE5IQj07OTg3NjQyMTIyMzY5Oj5FS1VgaHuQmaGhoKCgmZKP" +
            "hXN0bmJdXV1fXl9lZ2JcWFVVV1ldW1ZUVVtlhpiepKeutr3Eyc7S1djc3uDi4+Pj4uDe3NnU0MvGvbGlmHheUEQ6MisnJCIiICEiJCcrLTE1O0NJUFVgdZ2q" +
            "rrGyr6mimntoXFJJQTk0MjEwLSsrKywuMzg9RVJkl6Sttbq8vLy/wsXIycvLzM7Ozs3OzcvKycfGxcXHycvJx8O7saKRc2ZgWVBKQzw4NDAuLSssLjEyNDU5" +
            "PD9ESlNbX1tbWlxkaXtzZ2JhWlRQTUlIS09VWFVPS0hJTE1MTVJUVFNaYY6ktL/K09rf5Obp6+zs7Orq6ejm5OHf2tXNw7moa00+NjArKSkmJCMgHRwbGxsd" +
            "HR4eICInLDI1OkBCQ0JBQkdIRT87Ojk2Njk6Ozk1NTg9QkVFSE9ZYW6VpKmwtLa4u73Dx8nM0dfd4uXm5eXj4d3b2dfW1dXSzsi+r51xX1NLRD46ODg1NTEv" +
            "KygmJicnKi0xNDk+QUdNUlNUWFtaYGyFiHV2joWHaWRfV1FRV1teYWJeV05OU1hcaXyYqbfF0dri5+vv8fP09PT09fX19fPw6+Xc0b+raU9CNSohGhcVFRUU" +
            "ExMTFRcZHSQtNTpDTF14mqOglHNpaGJdVk9JSEM+Ozw7ODMxMTQ3OkBFS1BTVlphcaCwucTJzdDT1tnc4OHj5OPg4N7b2tjW1M/FvbOijWNSRDguKSUhHhwc" +
            "HBwdHiEkKC0zNzpATFVbZY+lq7CxsKmYY1JHQT8+Pj1AQEJHSU1UV1dYWV1fZWmOpLTAxszP0dPW2Nnb3uDi4+Tk5OXl5ubk4+Hd1tDHva2SX1BHQDgyLCYh" +
            "HRsaGxwdHiEjJScsMjpARUhNUFZgdJefo6SkpaSgj2FWUE5KRT8+PDw9PTs7PUJGTVNYYoqfqrK7wMPIzdDR0dHS09TU09LQz87MycXBurWuopJqYlhOR0E+" +
            "PDk3NDQzMjAvLi4uLzIzOD9GS1BVWmFtio5/dG5vcWlnX1tWUEtGQT47OTc2Nzo/RU1SWGSEmaCorbK4vcTIzNHU1dbX19fZ2djY19XT0M7My8rGwbqzppRp" +
            "XlZPSUVCPTk2NTQ1NDMyMjIzNjk9REpRWF9ndZGPcmZdVlBOTlBOSkdHSUxRVFNTT0xJSU1RV2JpbnWMkI+Pk5aVkouSmqOqsra8wMXIycvLy8vNztDR0M/O" +
            "y8fEv7evpI9qY19eW1ZQSUNBQD8+Pj8/Pz89PTw7Ojk5Oj1CS1VeanFuY1tTTkpKSklIR0VCPz0+QEFCRktSXGiSo6yvrKyus7W4u76/wL+9u7q8v8TKz9PW" +
            "19nb3N3f4ODf3t3d29nX1M7GvbOpnotgTkE5Mi4rKCYlIyMkJSYnKSstMTY6P0VOWmuNl52jpJ+WkpKSjYRwYlxTTk1OUFBSV15jaHh5dHp3c3WQm6GgmJKQ" +
            "k5qkr7a9wcbJzM/S1NXX2dzd3d7e3dzZ1tLLxcC4qp6TallPRUE6NC8sKSgpKiorLTAzODk7Ozo8Qk1XXWJneI6GamJjXldSTUpMUFBRUlBQUlNWVlpbXmmD" +
            "kI6Qlpiepqyro5uUl5ehqrbBy9TY3eDh4+Xm6Onq6uno5+fm5ODa083DtZ1dSDw0LyomJCIfHh0bGhocHiIlKS0vMDQ6Q0hNVVpcYV5XVE1MR0I8OTg3NjQy" +
            "Ly0rKy0tLzQ9Q0xVWlxmeImYpa2xtre2ubq7wMXHzM/R1Njc3t7f4ODh4N/f3t7c2dbU0c/HvbSqlmpXTUU+Ni8qJCAdGhgYGBkZGhseJCkuMThCUWudqq2w" +
            "s7azsrK0tbSxp5FoWlJQT05JQkFDR0hKT1JRVFlcYGl0lZ+uuL7FztTa4OPm6Onq6+rq6urq6Ofl4t3VzcS4qpltVUY9NC4oIx8cGhgXFxgYGh0hKDA4Qk1Y" +
            "Y4WPmKGmqayurKqkl4VsXU9FPz47NjMyMjU7P0NHS05RWmJrkJifqq+zucDDx8nLzdDU19fY2dna29vb2tnV09HRzsvFuqmFWUg8Mi0pJiQjIiEhIB8eHh8h" +
            "IyYsMjc8QEhVYnKOnKWmp6ajnp2empWKb2dkYVlVVFVXWVpeZWVoZGlqbHiHjZCDg4N6hpSjrri/xcvQ1Njc3uDi4uHi4eHi4uHh39vW0cvBtKBvWkxDPDUw" +
            "LSwtLCwrKyssLS4wMzU2ODo+RExUXmJoZ2p0io2PgWtmZ2ZmamxraGhpZ19XUVBRTk5MSkdHRkRFR0tQWWVtiI6VmKCjpKWoqq2yusDFyMrJyMjIyszMzc7P" +
            "z8/QzszJxL64sKmeiWxjXltYU0xIREA9Ojk6Ojs9QkVHRkZFRUhMUFddaHGClJOWknpuY1pVUk9QU1RVU1BMS01PVFhdYWRiY2RpdpSfo6KioqOkpquurrC0" +
            "t7u/wcTGx8fKzM7R0tXW19bW1dPRz8zKxsG6squmoZd5YVVOSkRAPDs5OTg4OTk4OTo6OTk6Ozs8PUBBQkVKTU1OTE1MTU9PTk9QU1dXV1NPTEpGQkJDQ0RF" +
            "RkVGR0dGRUNBQD4+P0FDRUlOU11la26NmZ+ipquwtrq9wsbKzc/Q0NDPzs3MzM3OzMnGxMG/vbixqJptXFFJQ0A+PD0+PDw7Ojo7PT5AQkVGSEhHRkdJSkpN" +
            "TlBRVFZUVFheYWBfYWNla2pnZGRiZGJlaGxpaGNiXltdYF1cXWFqbXiXm5+fpKWjqK62v8XL0dTX2t3g4uPk5ebm5uXl5eTk4+Hf29bPxbuwonFbUk1JREFB" +
            "Pz49PTw5NjIuLSwqKSgmJygpLTE1OTxAQ0hOUllfZmlqa3GGlJSKcXBnXllVU1BQTk9SU1JPTUlFQDw4Nzk9RE9WX2ZmZmNkbHucqbO6wMfM0NTZ3N3c2tnY" +
            "19jY2Nna2djV0crFwb22qpprXVRNRT46ODY2Nzg5Ojs6ODQxLy4xNTc8QkhOWFxfYmRgX2Rvi3hwZF1XVVZaXVhYWlxdWVdQTEdCPTo6PkRMUlhYWVdaXGFj" +
            "a3iWnKiutr/HzdLY3eDj5Obo6ers7Ovq6efl4+Hf3drW0MvIxcK/vLOgZk9ANjEvLy8uLiwpJyYlJCQkJCUpKy8zNjo/Q0hLS05NTlBSUlJPSUVCPjw9QEND" +
            "QT47ODUzMjEvLzAzNztBRk5abJqiqbC1ur7DxcfKztHT1tbY2NjY2dvb3Nvb29rZ19XU0s7JxcC7uLKupp+VbWFYUU1KRUNCQDw4NTMxMjI0NDU3OjxAQkND" +
            "RkhJTFJddJ6nrrKxr6mlnpyZlI+HcnFwdHJpX1pWV1peYGNnZ2tuamhiYmVlamt0i5eiqauvtLe4ubq8wcbL0NTW19na2trZ2NbW1NTT0c7Mx8PBv767uLOr" +
            "o52RaVhQTUhCPjo5NzYzMS8tLS0tLSwsLCwtLjAyNjtAQkVGRkdJSktOUldaW19fXV5dWllWUlFSV1hYW11fXl1bW1xdYWFdXF5fYF1dXmBjY2VkZmtwdImX" +
            "oKWorLC0tre5u77CxcfIycnJyMjIycnIx8XCvrq1saunoJ2XkYVwaWRcVlJRUFJQTElIR0ZFQ0FBQD49PD0/QkRGSExTXGRueo2UmZiamJualo6DcnKDjpCU" +
            "jm9hV09JRkRERUhLS05OUFRXVlRUVlpbX2Npd5CaoKessLW2t7i6vMDBw8TGxsfIycrLzMzNzs/Pz87NzczLy8nIxsO/vry6trCrqKWkoqGgm49tX1NNSkdE" +
            "QkA/Pz09PDs6OTk5Ojw+QEBCQ0VKUFRXWl1cW1tdW1hWV1haXWJmZmBZVFBLSUpKS05QT05MTE5OTUxLSkpISEhJTU9RU1haXWVuc4mKkpqdoKOlpqqvtLm9" +
            "v8C/wMHDw8TDwsDAwMDAwMHCwb66t7e4uLi2tLOzr6uknpiPgnV1amNcVk9KRkVDQD8+PDs8PT5BQkVHSUpNT1NWW15kcpOfpqysp6WgmpSOdWpjYWFfXllU" +
            "T01NTk9TWFxdWVdWVFVYXGRrbWtoZmFhX2JqdYmSmJ+hoaKoq7G3ur7Bw8TFx8vP0tTU1NTU1dbX19jZ2dnY19bV0s/Lx8K8ubStp6CRdG5raWFaUktGQD46" +
            "NzQyMTAvLi0tLS4vMTI0NDY4O0BESVJdZ3mQkJKVlY17amFaU0xGRENCQD89Pj08Ojg4Oj5DSk5TVltkcZGeoZ6fm5uYj4mRj5KZnp2WlZulrLO4vb+/wcTG" +
            "yczP0tXV1NTV1dTS0c/Ny8fBvLSvrKqpp6Wel4yHjYx0aVxWUExKSEZHSUhGREFAQEFDRklMTU1NUVRWV1dXVVNRUFBSVV1hY2VnY15XUExKSEVFRklLT1NY" +
            "WVdTUExLTU9QU1NTUlRYX2ZnZF5bW15of5igo6OkqK6zuL7Aw8XIyszP0dHS0tLS0tPS0tHR0tHQz87Ozs3Ny8vJyMXDwb26uLOup52NZ11VT0lGQkE/PTo3" +
            "NjU0MjIzNTY3ODk5Ojw/Q0ZLTlBVXGVxeol2a2hnZWVkYV1bXFtYV1VVVFFQUVJTVVhYVlVWVVRVWFpaW11cWVhVVVRVVFZWWFhYWFdXWV9lbHKMlJujqK2w" +
            "tLi8v8LCw8TExMTExMXFxMLAv76+vbu5uLe2tLOys7S0tbWzs7Oxrammop2UgmtkYWFhYWBdWVZTUlJSUVBOTEpIRkVGRkZHSUxRVlxkanB2eYJ2bmplYF9f" +
            "X2BhYF5fX2BgY2RlZGBfXFpbXV5gYGJkZmpscnJwcnF1iI2Qj5GVm5ybnZyalpSOfnJzgpGXmpqbnqGmqqytr7G1uLu+wMHCwsLDw8LCwcHBwcHBwL6+vb28" +
            "u7q6uLe1tLGvrqumoJaOcmxoY19ZVFJSUVFRUlNTUU9LSEdHSEhJSUpLTU9RVlpcXV5gYWBgYWVmZWZmZGBeXFlWVVRVVVZXWVhYW1xcWlZTUlBPT05PUE9O" +
            "TU1QUlVWVlVUUU9NSklKTVFVWVxdYWNoc4OHjZSVmJygpamsrrGysrKxsK6usLK1tre3tbS0tLO0trm7vL6/v7+/v769u7m2sq+urK2trq2rqaSek3dmXVVR" +
            "Tk5OTUxLSklKTU9QUE9NSkdGRkdIS09UWV9lbnKGjZKVlpKMinRvbnOMkJGSlZaZl5WTk495cnNvbXFvbmxramhmZ2ltd3h7ioyRj4+TkpWYmZaRdmtjX19f" +
            "YF9bWlhXV1dWVlZZXF5la3aUnJ6lqa+ztrq9v8DAwL+/vr/AwcLCw8LDw8PExMXGxsfHxsXEw8LAvbu5trW0sKujl3lnXldTUVBQTUpGQkA9PT09PTs7Ojk4" +
            "NzY3ODo8Pj9AQEJDQ0NER0lMT1NYXmRpcXJuaWVfWVVRTUlHR0dISEhISUlKTE5RVVldXl5dXWBiZGVmY2RiYF1cXV1dXlxaWFdVVlhZWltbW1laXF5hZnGU" +
            "naCjqKutrrCztbe6vL29vby5ubi4t7azsK+wsrKys7OysrKzsrCurKqpqKWkpKSinZJ6bWdgXFdTT01LSkpJSEhHRkZGRkZHSElKSktNT1FSVFdZWlpbXmBk" +
            "aGhnZGNjYmJkaXN5hY6PhnRwcXJxdHeGenNtaWVhYGBiY2FhY2VjYWBiZmlqaWVlZ2dmaW53iouHiXl0c3J3fHV4eoqRl52hpqirrq+wsLKztLS0tLS1tre4" +
            "urq7vLy9vby9vLy8u7u7vLy7u7q4t7a1tbSzsbCvrKmmo6GfnJqYl5WTjnZuamZiX11bWFZTUlBQT05OTlBQUVJRUVNUVlhZWl1eYWZscn2IioeHiHt4cmxn" +
            "Y19dXV1fYWJiYF5bWllXVlRTU1NSUlJUVVZWWFlbXV5fYWFiY2VmamtucnVzc3V0cW5tbnBwcnd5d3ZycW5sbG92jJKUl5iYmJiXl5qdoaOlqKqsrK2urq6t" +
            "rKurrKusq6uqqampqqqqqqqpqKimpaOjo6SlpqakoqGfm5eVkY2EdXBrZmJhXl1aWVlaWllYV1hZWVpbW1xcXF1fYmNiYWBgYWBhY2NkZGJhX15cW1paW11h" +
            "Y2ZrcoiSl5qamZeWlJSUlZWXmpqamZaQhnZycG9taWdkYWBgYmNma25ubW5xdXiFh3x0cXJwcG1qZmZlY2NjZGRnaGdoamptcnyMk5meoKCfn6Cho6Okpaen" +
            "qKmpqaqsrrCxsbGxsrO0tba2t7i5uru7urq5uLi4uLi4t7a2tbOysK6rp6KfnZuXk457cGtlYV1ZV1ZWVldYWl1dXl1aV1RSUE9OTk5MS0tLSklJSkpKSkxO" +
            "T1BSU1VXWVxfYWJjZWVkZGJhYGJiY2VlZGJhXl5fYWFiYmFhYGFjZWVmZmZoamxsb3NydHJwb21qaWhlZWNhXlxaWFdWVVRTU1NUVlhcYGVqc4OOlJWUk5WY" +
            "mpqYmZubm52foqSnqausrq+xsrO0tLOzs7KysbKytLS1tba2t7e3uLi4t7e2tLKwrauppqSioJ6dnJyal5CJhoN3c3BwbWppZ2doaWlnZmVkY2JjY2RkZGNh" +
            "YF9fXl9fYGBhYmRlZ2ZnaGloaWppaWhnaWpscXuJj5OXl5WSj5COiYh+fIWGhnl0dHV0cGtmZGNhX15gYWFjYmRlZ2txe4iLjpKUk5OQjYNzcG5tb3FxcHBw" +
            "b3F0eIWFfHZxb25ub25vb29wb29wcXWHj5WZm5ycnJ2foqWnqaqrrK2urq6urq+vr6+urq6urq2traysq6qqqqqpqKempqSjop+cmJSPhnRua2hnZ2dpampq" +
            "amppaGdlY2NjYmFgYF9fX19fX2BgX19gYWJkZ2pscHFycHBxcHBvbm5vc3qKkJOSkI2Kg3yEfXl2dXNycXFycHBvb3Bxc3NycG1qZ2ZmZ2hrbG5ub3BycnN3" +
            "d3d0cG5sa2pqaWloaWpqbG5wcXFxcnV3d3d0cXBua2lpaWlrbGxvcXR7iY6TlpiZmpqZmJaWlpeWl5iYmJiZmpydnp2enp6enZ2dnZ2dnZycnZ6fnp6dnJyb" +
            "mpmZmZmampqamZmZmZmZmZiYl5aTkIp+eXZ2dHBubGtramhnZWNiYWFhYWFiZGVmZ2lrbGxtbm9ubW5vb25tbW1wcXJ0dnuIiYqNjYuFd3Nva2poZmVlZGRl" +
            "ZWZoam1ubm1tbGtramhoZ2dnaGlrbG1vb3F0dXZ2dXVzb21ra2tsa2trbG5vcnNzdHmFiYuLiomEhISCenl6goqOj4+PjpCQkZGTlJaYmZucnJ2en5+goKGi" +
            "oqKioqOkpKSlpaWkpKOjo6OioqKioqKioqKjo6SkpKOjo6Ojo6KgnpyZlZGNiXt6e36GiId7dHFwbm1raWhnZ2ZmZmZmaGlpaGhnZ2VkY2NjZGNjY2NjY2Rj" +
            "Y2NiYmFhYWFhYmRlaGptcXd8iYyNjo6LiIJ3dXVzcW5raGVkY2NjZGRlZmhpamtqaWloaGhoaGlpa2tra2tqampra2tqamtsbG1tbWxsbW5wc3d5hImLi4uM" +
            "jYuHeHRxb25ucHBxcXJzc3JxcnR5fH2BhYiMjY6Ojo+QkpKSk5KSkpCPjYmHiYyPkJCSk5SWl5mampqamZiXlZWUlJSUlJSVlpaVlpWWl5eXl5eWlpaXl5eW" +
            "lZWUk5KSkY6NjImHhHp4dnZ3enp5dnRzcnFwbm1sa2trbGxtbm9wcXJyc3V1dXNwbm1sbGxsbW1tbW1tbW5ub29vcHJ0eHp6eXl5d3V0c3V2e4WGiIeHiYmI" +
            "h4eDfX58fXt6enp7e3t5d3VzcXFwcXFwcXFxcnFycnFwbm5ubW1tbW5vcHJycnJzdXh9hoiIiImKiouJiIiGh4iKjI2Oj5CQkZGSkpKSk5OSkpKRkZGRkpOU" +
            "lZaWl5eXl5eYmJiYmJiYmJiYmJeXl5aWlpWUlJOTkpGQj4+Pj46Ni4mEe3d2dXRzc3JxcG9vb29vb3BwcHBwcHBxcXFxcXBwb29vbm1tbWxsbGxsbW1tbW1u" +
            "bm5vb3BxcXJyc3N0dHZ3d3h4eHh3dnRzc3NycnFxcHBvb29wcHFydHV1dHNycXFwcHBwcHBwcHFzdHd5fH1+gX59fHp5eHh3dnV0dHR0dXV1dXV1dXV1dXR0" +
            "dHR1dnh6fIOGiImJiYmJiYiHhoN+fHt9g4aHiIiJi4yNjo6Ojo2Ojo+QkJGSkpKTk5OTk5OTk5OTk5OTkpKSkpKRkZGRkZCQj46OjYyKh4V/enl3dnV1dHR0" +
            "dHNzc3NzdHRzcnJycnJzdHV1d3d2dXR0dHR1dXV1dHRzc3Nzc3JycXFxcXFyc3N0dXZ3eHl7gYKBfHt6eXd1dHNzc3N0dHR0dXR0dHV2eHp8gH9/f4OFhoWE" +
            "gnx7enl4eHd3dnZ1dXV0dHV1dXV1dXR0c3R0dXZ3eHp7fH+Cfn18foSFhYWGh4iKi4uKioqLi4uLi4yMi4uLi4qKiomJiYiIiYqKioqKi4yMjI2NjY6Oj4+Q" +
            "kJGRkZGRkZGRkJCQkJCQkI+Pj4+Pj4+Pjo6NjIyLi4qKiYiHh4aGhoaGhoWGhoeHh4eGhISCf3x7enl5eHh4d3Z2dnd3dnZ2dnZ2dnZ2dnZ3d3h4enp6ent7" +
            "fH19fnx8fHt7enp6enl5eXl6e3x+fn99e3p5eHh4d3d3d3d3d3d3d3d3dnZ2dnZ2dnZ2dnZ2dnZ3d3d3eHh4eXl5eXl5eXl5eXl6enp7e3t7e3t8fHx7e3t6" +
            "e3t7e3t8fHx8e3t7e3p6enp7e3t7e3t7e3x8fX5+f4GDg4SEhYWEhIWFhYaGh4eHiIiIiIiIiIiHh4eHh4eHh4eHh4iIh4eHh4eHh4eHh4eHhoaGhYWFhISE" +
            "hIODg4KBf359fHx7e3t7e3t7e3t7e3t7e3x8fHx8fHx8fHx8fHx8fHx8fHx8fH19fX5+fn5+fn5+fn5+fX19fX5+f4GBgoKBgYKCgoKCgoKCgYB/f35+fn59" +
            "fX19fX19fX18fHx8fHx8fH19fX19fX1+fn5+fn5+fn59fX59fn5+fn5+fn5+fn5+fn59fX19fX19fn5+fn5+fn9/gYGCgoKDg4ODg4ODg4ODg4ODg4ODg4OD" +
            "g4ODg4ODg4ODgoKCgoKCgoKCgoKCgoKCgoKCgoGBgYGBgYKCgoGBgYGBgYGBgYCAf39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f3+A" +
            "gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA" +
            "gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA" +
            "gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";
        void UpdateImpactDrops(DuelEvent evt,bool attack,float p){
            if(!dropRenderer||!duelCamera)return;
            bool show=attack&&evt.Hit&&evt.Amount>0&&p>=TurnDuel.Contact;
            if(!show){ResetImpactDrops();return;}
            var cam=duelCamera.transform;
            if(dropEvent!=evt||p<dropPhase){
                dropEvent=evt;
                bool onHero=evt.Actor==Side.Enemy;
                var from=onHero?foeStage:heroStage;
                var to=onHero?heroStage:foeStage;
                var away=from&&to?Vector3.ProjectOnPlane(to.position-from.position,Vector3.up).normalized:
                    (onHero?Vector3.left:Vector3.right);
                if(away.sqrMagnitude<.1f)away=onHero?Vector3.left:Vector3.right;
                var towardCamera=-cam.forward;
                var side=Vector3.Cross(Vector3.up,away);
                bool heavy=onHero&&evt.Combo!=null;
                var direction=VisualDirection(evt);
                dropOrigin=ImpactSurface(evt,onHero,heavy,away,towardCamera);
                float rise=direction==Direction.Up?.20f:direction==Direction.Down?-.14f:0f;
                dropCount=heavy?DropCapacity:34;
                int seed=evt.Amount*191+(int)direction*589+(onHero?351:0);
                for(int i=0;i<dropCount;i++){
                    int key=seed+17*i;
                    bool boldDrop=i%5==0;
                    dropDelay[i]=boldDrop?0f:.036f*DropUnit(key+2);
                    dropLife[i]=.161f+.119f*DropUnit(key+3);
                    float radius=DropUnit(key+4);
                    dropRadius[i]=boldDrop?.016f+.011f*radius:.0055f+.0085f*radius;
                    dropVelocity[i]=away*(.56f+1.41f*DropUnit(key+5))+Vector3.up*(.15f+1.21f*DropUnit(key+6)+rise)+
                        side*((DropUnit(key+7)-.5f)*(boldDrop?.94f:1.93f))+towardCamera*.37f;
                    float spread=boldDrop?.085f:.185f;
                    dropStart[i]=cam.right*((DropUnit(key+8)-.5f)*spread)+cam.up*((DropUnit(key+9)-.5f)*spread*.58f);
                }
            }
            dropPhase=p;
            // Phase-based, so drops stop with the game and slow down with the replay.
            float seconds=(p-(float)TurnDuel.Contact)*TurnDuel.DurationMs*.001f;
            if(seconds>.34f){dropRenderer.enabled=false;return;}
            var local=dropRenderer.transform;
            bool visible=false;
            for(int i=0;i<DropCapacity;i++){
                float age=seconds-dropDelay[i];
                if(i>=dropCount||age<0f||age>=dropLife[i]){
                    var hidden=local.InverseTransformPoint(dropOrigin);
                    for(int j=0;j<DropStride;j++){
                        int index=i*DropStride+j;
                        dropVertices[index]=hidden;dropColors[index]=new Color32(0,0,0,0);
                    }
                    continue;
                }
                var world=dropOrigin+dropStart[i]+dropVelocity[i]*age-Vector3.up*(3.25f*age*age);
                var tangent=Vector3.ProjectOnPlane(dropVelocity[i]-Vector3.up*(6.50f*age),cam.forward).normalized;
                if(tangent.sqrMagnitude<.01f)tangent=cam.up;
                float q=age/dropLife[i];
                FillImpactDrop(i,world,tangent,cam.forward,q,local);
                visible=true;
            }
            if(visible){
                dropMesh.vertices=dropVertices;dropMesh.colors32=dropColors;
                dropMesh.RecalculateBounds();
            }
            dropRenderer.enabled=visible;
        }
        static Vector3 ThighImpact(Transform hip,Transform knee,Vector3 fallback){
            return hip&&knee?Vector3.Lerp(hip.position,knee.position,.34f):fallback;
        }
        Vector3 ImpactSurface(DuelEvent evt,bool onHero,bool heavy,Vector3 away,Vector3 towardCamera){
            var root=onHero?hero.transform:foe.transform;
            var chestBone=onHero?heroChestIdle:foeChestIdle;
            var neckBone=onHero?heroNeckIdle:foeNeckIdle;
            var pelvisBone=onHero?heroPelvis:foePelvisForDrops;
            var chest=chestBone?chestBone.position:root.position+Vector3.up*1.23f;
            var neck=neckBone?neckBone.position:chest+Vector3.up*.23f;
            var pelvis=pelvisBone?pelvisBone.position:root.position+Vector3.up*.91f;
            var side=Vector3.Cross(Vector3.up,away);
            Vector3 center;
            float radius,width;
            var direction=VisualDirection(evt);
            if(direction==Direction.Up){
                center=Vector3.Lerp(chest,neck,.76f);radius=.105f;width=.112f;
            }else if(direction==Direction.Down){
                var fallback=pelvis-Vector3.up*.13f;
                var left=onHero?ThighImpact(heroLegL,heroKneeL,fallback):ThighImpact(foeLegL,foeKneeL,fallback);
                var right=onHero?ThighImpact(heroLegR,heroKneeR,fallback):ThighImpact(foeLegR,foeKneeR,fallback);
                var cameraFlat=Vector3.ProjectOnPlane(towardCamera,Vector3.up).normalized;
                if(cameraFlat.sqrMagnitude<.1f)cameraFlat=side;
                var front=cameraFlat-away*.34f;
                var frontThigh=Vector3.Dot(left-right,front)>=0f?left:right;
                // Low strikes often land behind the knee silhouette in this camera.
                // Keep the correct height, but release droplets from the near side of the struck thigh.
                return frontThigh-away*.045f+towardCamera*.36f;
            }else{
                center=Vector3.Lerp(chest,pelvis,.13f);radius=.135f;width=.14f;
            }
            // The chosen attack determines height; the blade or paw only adjusts lateral placement.
            var marker=onHero?(colossusFoe&&!heavy?foeClawTipR:foeClawTipL):bladeTip;
            float lateral=marker?Vector3.Dot(marker.position-center,side):0f;
            if(onHero&&heavy&&foeClawTipR){
                float other=Vector3.Dot(foeClawTipR.position-center,side);
                lateral=marker?(lateral+other)*.5f:other;
            }
            lateral=Mathf.Clamp(lateral*.50f,-width,width);
            float visible=Mathf.Clamp(Vector3.Dot(towardCamera,side)*.047f,-.047f,.047f);
            return center-away*radius+side*(lateral+visible);
        }
        void FillImpactDrop(int i,Vector3 world,Vector3 tangent,Vector3 view,float q,Transform local){
            int center=i*DropStride;
            int ringStart=i*DropStride+1;
            bool stream=i%5==0;
            float radius=dropRadius[i];
            float stretch=stream?2.76f-1.11f*q:1.04f+.54f*DropUnit(i*103+17)-.24f*q;
            var along=tangent*(radius*stretch);
            var across=Vector3.Cross(view,tangent)*(radius*(stream?.66f:.91f));
            float alpha=1f-StepRamp(StepPhase(q,.25f,1f));
            byte opacity=(byte)Mathf.RoundToInt((stream?249f:238f)*alpha);
            Color32 pigment=i%6==0?new Color32(188,37,47,255):new Color32(149,22,33,255);
            var outerPigment=new Color32((byte)(pigment.r*.57f),(byte)(pigment.g*.39f),(byte)(pigment.b*.67f),opacity);
            var edge=new Color32(outerPigment.r,outerPigment.g,outerPigment.b,0);
            dropColors[center]=new Color32(pigment.r,pigment.g,pigment.b,opacity);
            dropVertices[center]=local.InverseTransformPoint(world);
            for(int k=0;k<DropSides;k++){
                var outline=dropOutline[i*DropSides+k];
                var vector=across*outline.x+along*outline.y;
                dropVertices[ringStart+k]=local.InverseTransformPoint(world+vector*.77f);
                dropVertices[ringStart+DropSides+k]=local.InverseTransformPoint(world+vector);
                dropColors[ringStart+k]=outerPigment;
                dropColors[ringStart+DropSides+k]=edge;
            }
        }
        void ClearHitArt(){
            painted=null;captured=false;damage=0;damageAlpha=0;
            SetPower(chargeEdge,0f);
            HideCrescents();
        }
        static float HeroHitEnvelope(float p){
            float hit=(float)TurnDuel.Contact;
            if(p<hit)return 0f;
            return (.78f+.22f*StepRamp(StepPhase(p,hit,.443f)))*(1f-StepRamp(StepPhase(p,.50f,.80f)));
        }
        void ShowHeroRecoil(Vector3 away,float p,float strength,bool heavy){
            if(!heroIdleApplied||away.sqrMagnitude<.1f)return;
            var hinge=Vector3.Cross(Vector3.up,away);
            float force=heavy?1.18f:1f;
            float follow=StepRamp(StepPhase(p,.385f,.465f))*(1f-StepRamp(StepPhase(p,.53f,.78f)));
            // Feet remain anchored; the lower body yields first, then the upper body and head settle.
            TurnWorld(heroSpine,hinge,7.9f*strength*force);
            TurnWorld(heroChestIdle,hinge,5.7f*strength*force);
            TurnWorld(heroChestIdle,Vector3.up,-4.5f*strength*force);
            TurnWorld(heroNeckIdle,hinge,4f*follow*force);
            TurnWorld(heroHeadIdle,hinge,-1.7f*follow*force);
            TurnWorld(heroShoulderLIdle,away,-3f*strength*force);
            TurnWorld(heroShoulderRIdle,away,2f*strength*force);
        }
        void UpdateEnemyHitArt(DuelEvent evt,float p){
            if(painted!=evt){ClearHitArt();painted=evt;}
            float hit=(float)TurnDuel.Contact;
            if(p<hit)return;
            bool heavy=evt.Combo!=null&&foeHeavy;
            if(!captured){
                captured=true;damage=evt.Amount;
                numberAt=heroHeadIdle?heroHeadIdle.position+Vector3.up*.21f:hero.transform.position+Vector3.up*1.72f;
                redWaveOrigin=foeClawTipL?foeClawTipL.position:foeUpperL?foeUpperL.position:foeTarget?foeTarget.position:foe.transform.position+Vector3.up*1.25f;
                if(colossusFoe&&!heavy&&foeClawTipR)redWaveOrigin=foeClawTipR.position;
                if(medicFoe&&medicFingers)redWaveOrigin=medicFingers.position;
                else if(heavy&&foeClawTipR)redWaveOrigin=Vector3.Lerp(redWaveOrigin,foeClawTipR.position,.5f);
                redWaveForward=heroStage&&foeStage?
                    Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized:Vector3.left;
                if(redWaveForward.sqrMagnitude<.1f)redWaveForward=Vector3.left;
                redWaveCameraSide=duelCamera?(duelCamera.transform.position-redWaveOrigin).normalized:Vector3.zero;
            }
            hitPhase=StepPhase(p,hit,.91f);
            damageAlpha=1f-StepRamp(StepPhase(p,.67f,.91f));
            DrawCrescent(p,evt.Direction,evt.Combo!=null,redCore,redGlow,redEcho,redWaveOrigin,redWaveForward,redWaveCameraSide);
        }
        LineRenderer MakePowerLine(string label,int points,Color color,Color middle,float alpha,int order){
            var obj=new GameObject(label);obj.transform.SetParent(arc.transform,false);
            var line=obj.AddComponent<LineRenderer>();
            line.useWorldSpace=true;line.sharedMaterial=arc.sharedMaterial;
            line.sortingLayerID=arc.sortingLayerID;line.sortingOrder=arc.sortingOrder+order;
            line.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            line.receiveShadows=false;line.positionCount=points;
            line.numCapVertices=3;line.numCornerVertices=2;
            var gradient=new Gradient();
            gradient.SetKeys(
                new[]{new GradientColorKey(color,0f),new GradientColorKey(middle,.56f),new GradientColorKey(color,1f)},
                new[]{new GradientAlphaKey(0f,0f),new GradientAlphaKey(alpha,.52f),new GradientAlphaKey(0f,1f)});
            line.colorGradient=gradient;
            line.widthCurve=new AnimationCurve(new Keyframe(0f,.12f),new Keyframe(.54f,1f),new Keyframe(1f,.10f));
            line.enabled=false;
            return line;
        }
        void SetPower(LineRenderer line,float opacity){
            if(!line)return;
            line.enabled=opacity>.003f;
            if(!line.enabled)return;
            powerProperties.SetColor("_Color",new Color(1f,1f,1f,opacity));
            line.SetPropertyBlock(powerProperties);
        }
        void HideCrescents(){
            SetPower(blueCore,0f);SetPower(blueGlow,0f);SetPower(blueEcho,0f);
            SetPower(redCore,0f);SetPower(redGlow,0f);SetPower(redEcho,0f);
        }
        void UpdateHitArt(DuelEvent evt,bool heroAttacks,float p){
            if(!heroAttacks){ClearHitArt();return;}
            if(painted!=evt){ClearHitArt();painted=evt;}
            float hit=(float)TurnDuel.Contact;
            float charge=StepRamp(StepPhase(p,.13f,.325f))*(1f-StepRamp(StepPhase(p,hit,.418f)));
            if(!bladeTip||!grip)charge=0f;
            SetPower(chargeEdge,charge);
            if(chargeEdge&&chargeEdge.enabled){
                var tip=bladeTip.position;
                var baseEdge=Vector3.Lerp(grip.position,tip,.23f);
                var view=duelCamera?(duelCamera.transform.position-tip).normalized:Vector3.zero;
                chargeEdge.widthMultiplier=.018f+.029f*charge;
                chargeEdge.SetPosition(0,baseEdge+view*.025f);
                chargeEdge.SetPosition(1,Vector3.Lerp(baseEdge,tip,.6f)+view*.035f);
                chargeEdge.SetPosition(2,tip+view*.035f);
            }
            if(!evt.Hit){HideCrescents();return;}
            if(p<hit)return;
            if(!captured){
                captured=true;damage=evt.Amount;
                numberAt=foeTarget?foeTarget.position+Vector3.up*.39f:foe.transform.position+Vector3.up*1.6f;
                PlayFoeCry(false);
                if(bladeTip){
                    blueOrigin=bladeTip.position;
                    blueForward=heroStage&&foeStage?Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized:Vector3.right;
                    if(blueForward.sqrMagnitude<.1f)blueForward=Vector3.right;
                    blueCameraSide=duelCamera?(duelCamera.transform.position-blueOrigin).normalized:Vector3.zero;
                }
            }
            hitPhase=StepPhase(p,hit,.91f);
            damageAlpha=1f-StepRamp(StepPhase(p,.67f,.91f));
            if(bladeTip)DrawCrescent(p,Direction.Center,false,blueCore,blueGlow,blueEcho,blueOrigin,blueForward,blueCameraSide);
        }
        void DrawCrescent(float p,Direction dir,bool combo,LineRenderer core,LineRenderer glow,LineRenderer echo,
            Vector3 origin,Vector3 forward,Vector3 cameraSide){
            if(!core||!glow||!echo)return;
            float growth=StepRamp(StepPhase(p,(float)TurnDuel.Contact,.65f));
            float opacity=1f-StepRamp(StepPhase(p,.484f,.69f));
            SetPower(core,opacity);SetPower(glow,opacity);SetPower(echo,opacity*opacity);
            if(!core.enabled)return;
            float size=(combo?1.13f:1f)*(1f+.30f*growth);
            float tilt=dir==Direction.Up?1f:dir==Direction.Down?-1f:0f;
            core.widthMultiplier=(combo?.069f:.058f)*(1f-.22f*growth);
            glow.widthMultiplier=(combo?.19f:.155f)*(1f+.17f*growth);
            echo.widthMultiplier=(combo?.023f:.018f)*(1f+.35f*growth);
            var crest=origin+forward*(.035f+.27f*growth)+cameraSide*.065f;
            for(int i=0;i<core.positionCount;i++){
                float angle=-1.26f+2.52f*i/(core.positionCount-1);
                float tail=angle/1.26f;
                float swept=(.31f+.11f*tilt)*Mathf.Sin(angle)*size;
                var point=crest-forward*(.57f*tail*tail*size+.12f*tilt*tail)+Vector3.up*swept;
                core.SetPosition(i,point);
                glow.SetPosition(i,point);
                echo.SetPosition(i,point-forward*(.083f+.085f*growth)+Vector3.up*.043f-cameraSide*.015f);
            }
        }
        void DrawHitNumber(float scale){
            if(damage<=0||damageAlpha<=.005f||!duelCamera)return;
            Vector3 screen=duelCamera.WorldToScreenPoint(numberAt+Vector3.up*(.30f*hitPhase));
            if(screen.z<=0)return;
            if(damageStyle==null)damageStyle=new GUIStyle(GUI.skin.label){
                alignment=TextAnchor.MiddleCenter,fontStyle=FontStyle.BoldAndItalic,clipping=TextClipping.Clip
            };
            damageStyle.fontSize=Mathf.RoundToInt(34f+9f*(1f-StepRamp(StepPhase(hitPhase,0,.25f))));
            Rect rect=new Rect(screen.x/scale-65f,(Screen.height-screen.y)/scale-29f,130f,58f);
            string value="−"+damage;
            damageStyle.normal.textColor=new Color(.18f,.035f,.025f,.90f*damageAlpha);
            for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
                if(i==0&&j==0)continue;
                GUI.Label(new Rect(rect.x+i*2,rect.y+j*2,rect.width,rect.height),value,damageStyle);
            }
            damageStyle.normal.textColor=new Color(1f,.81f,.75f,damageAlpha);
            GUI.Label(rect,value,damageStyle);
        }
        void RecoilStep(float p,bool combo){
            if(!foeStepReady||!heroStage||!foeStage)return;
            float t=StepPhase(p,(float)TurnDuel.Contact,1f);
            if(t<=0f)return;
            var away=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(away.sqrMagnitude<.1f)return;
            var l=new FootGoal(foeLegL,foeKneeL,foeFootL) { rotation=foeRestLRotation };
            var r=new FootGoal(foeLegR,foeKneeR,foeFootR) { rotation=foeRestRRotation };
            bool leftBack=Vector3.Dot(foeRestL-foeRestR,away)>0f;
            float step=StepRamp(StepPhase(t,.05f,.43f))*(1f-StepRamp(StepPhase(t,.64f,.98f)));
            float lift=.055f*StepLift(StepPhase(t,.05f,.43f))+.044f*StepLift(StepPhase(t,.64f,.98f));
            float follow=StepRamp(StepPhase(t,.045f,.43f))*(1f-StepRamp(StepPhase(t,.63f,.99f)));
            float stride=(combo?.390f:.359f)*step;
            Vector3 move=away*((combo?.257f:.232f)*follow)-Vector3.up*(.028f*follow);
            Vector3 foot=away*stride+Vector3.up*lift;
            // Keep the front foot planted. Refine the maximum feasible rebound instead
            // of jumping between fixed strength bands when a joint reaches its limit.
            bool Fit(float amount,out Vector3 kL,out Vector3 kR){
                foeStage.position=foeRestRoot+move*amount;
                l.point=foeRestL+(leftBack?foot*amount:Vector3.zero);
                r.point=foeRestR+(leftBack?Vector3.zero:foot*amount);
                kR=Vector3.zero;
                return PlanScavengerKnee(foeLegL,foeKneeL,foeFootL,l,foeRestPoleL,foeRestFlexL,out kL)&&
                       PlanScavengerKnee(foeLegR,foeKneeR,foeFootR,r,foeRestPoleR,foeRestFlexR,out kR);
            }
            if(!Fit(1f,out var leftKnee,out var rightKnee)){
                float low=-1f,high=1f;
                for(int i=1;i<=5;i++){
                    float probe=1f-i*.20f;
                    if(Fit(probe,out _,out _)){low=probe;break;}
                    high=probe;
                }
                if(low<0f){foeStage.position=foeRestRoot;return;}
                for(int i=0;i<9;i++){
                    float mid=(low+high)*.5f;
                    if(Fit(mid,out _,out _))low=mid;else high=mid;
                }
                if(!Fit(low,out leftKnee,out rightKnee)){foeStage.position=foeRestRoot;return;}
            }
            CommitLeg(foeLegL,foeKneeL,foeFootL,l,leftKnee);
            CommitLeg(foeLegR,foeKneeR,foeFootR,r,rightKnee);
        }
        static float UiScale(){return Mathf.Max(.65f,Mathf.Min(Screen.width/650f,1.35f,Screen.height/440f));}
        public void FrameCamera(){
            if(!duelCamera)return;
            framedWidth=Screen.width;framedHeight=Screen.height;
            if(framedWidth<=0||framedHeight<=0)return;
            float s=UiScale(),bottom=172*s/framedHeight,top=76*s/framedHeight;
            float middle=(bottom+1-top)*.5f;
            float aspect=(float)framedWidth/framedHeight;
            float size=Mathf.Max((colossusFoe?2.45f:2.14f)/(2*Mathf.Max(.22f,1-bottom-top)),3.45f/(2*aspect));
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
        struct FootGoal {
            public Vector3 point,knee;
            public Quaternion rotation;
            public float upper,lower;
            public FootGoal(Transform leg,Transform shin,Transform foot) {
                point=foot.position; knee=shin.position; rotation=foot.rotation;
                upper=Vector3.Distance(leg.position,knee); lower=Vector3.Distance(knee,point);
            }
        }
        static void CommitLeg(Transform leg,Transform shin,Transform foot,FootGoal goal,Vector3 knee,float matchShin=0f){
            leg.rotation=Quaternion.FromToRotation(shin.position-leg.position,knee-leg.position)*leg.rotation;
            shin.rotation=Quaternion.FromToRotation(foot.position-shin.position,goal.point-shin.position)*shin.rotation;
            if(matchShin>0f)shin.rotation=FitHeroRearShin(foot.rotation,goal.rotation,goal.point-shin.position,matchShin)*shin.rotation;
            foot.rotation=goal.rotation;
        }
        static Quaternion FitHeroRearShin(Quaternion current,Quaternion target,Vector3 axis,float maxDegrees){
            if(maxDegrees<=0f||axis.sqrMagnitude<1e-8f)return Quaternion.identity;
            axis.Normalize();
            var d=target*Quaternion.Inverse(current);
            float sign=d.w<0f?-1f:1f;
            float axial=Vector3.Dot(new Vector3(d.x,d.y,d.z),axis)*sign;
            float angle=2f*Mathf.Atan2(axial,d.w*sign)*Mathf.Rad2Deg;
            return Quaternion.AngleAxis(Mathf.Clamp(angle,-maxDegrees,maxDegrees),axis);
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
        static float ScavengerStrikeClipPhase(float p,bool heavy){
            if(heavy)return p;
            // The authored claw is already withdrawing at .37. Align its reach, not the damage clock.
            float hit=(float)TurnDuel.Contact;
            if(p<=hit)return Mathf.Lerp(0f,.28f,p/hit);
            if(p<=.54f)return Mathf.Lerp(.28f,.47f,StepPhase(p,hit,.54f));
            return Mathf.Lerp(.47f,1f,StepPhase(p,.54f,1f));
        }
        void TightenScavengerImpact(float p,bool heavy){
            if(!foeChestIdle||!heroStage||!foeStage)return;
            var forward=Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float peak=StepRamp(StepPhase(p,.19f,.37f))*(1f-StepRamp(StepPhase(p,.41f,.59f)));
            TurnWorld(foeChestIdle,Vector3.Cross(Vector3.up,forward),peak*(heavy?2.5f:5f));
            if(!foeUpperL||!foeUpperR)return;
            // Small outward arc in the attack, gone at the contact key. No reach or joint lengths change.
            float spread=StepRamp(StepPhase(p,.12f,.25f))*(1f-StepRamp(StepPhase(p,.25f,.37f)));
            float side=Mathf.Sign(Vector3.Dot(Vector3.Cross(Vector3.up,forward),foeUpperL.position-foeUpperR.position));
            TurnWorld(foeUpperL,Vector3.up,side*spread*(heavy?4f:8f));
            if(heavy)TurnWorld(foeUpperR,Vector3.up,-side*spread*4f);
        }
        void ShowScavengerRecoil(float p,Direction dir,bool combo){
            if(!foeChestIdle||!heroStage||!foeStage)return;
            Vector3 away=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(away.sqrMagnitude<.1f)return;
            for(int i=0;i<painBones.Length;i++)if(painBones[i])painBase[i]=painBones[i].localRotation;
            painApplied=true;
            Vector3 hinge=Vector3.Cross(Vector3.up,away);
            float hit=(float)TurnDuel.Contact;
            float snap=(.73f+.27f*StepRamp(StepPhase(p,hit,.425f)))*(1f-StepRamp(StepPhase(p,.448f,.578f)));
            float fold=StepRamp(StepPhase(p,.457f,.593f))*(1f-StepRamp(StepPhase(p,.666f,.905f)));
            float head=StepRamp(StepPhase(p,.392f,.455f))*(1f-StepRamp(StepPhase(p,.463f,.595f)));
            float power=combo?1.16f:1f;
            float torso=dir==Direction.Down?1.19f:dir==Direction.Up?.83f:1f;
            TurnWorld(foeSpineIdle,hinge,(7f*snap-4.8f*torso*fold)*power);
            TurnWorld(foeChestIdle,hinge,(13.8f*snap-10.0f*torso*fold)*power);
            TurnWorld(foeChestIdle,Vector3.up,-6.5f*fold*power);
            TurnWorld(foeNeckIdle,hinge,(7.5f*head-5.0f*fold)*power);
            TurnWorld(foeHeadIdle,away,-3.0f*fold);
            TurnWorld(foeShoulderLIdle,hinge,-8.5f*fold*power);
            TurnWorld(foeShoulderRIdle,hinge,4.0f*fold);
        }
        void ClearScavengerPain(){
            if(!painApplied)return;
            for(int i=painBones.Length-1;i>=0;i--)if(painBones[i])painBones[i].localRotation=painBase[i];
            painApplied=false;
        }
        void ShortenHeroLeadStep(){
            if(!frontRestReady||!heroStage||!foeStage||!heroLegL||!heroKneeL||!heroFootL)return;
            var direction=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(direction.sqrMagnitude<.1f)return;
            var goal=new FootGoal(heroLegL,heroKneeL,heroFootL);
            float advance=Vector3.Dot(goal.point-heroStage.TransformPoint(heroFrontRest),direction);
            if(advance<=.0001f)return;
            float prior=KneeAngle(heroLegL.position,heroKneeL.position,heroFootL.position);
            var pole=RestKneePole(heroLegL,heroKneeL,heroFootL);
            goal.point-=direction*Mathf.Min(.058f,advance*.15f);
            if(PlanScavengerKnee(heroLegL,heroKneeL,heroFootL,goal,pole,prior,out var knee,178f))
                CommitLeg(heroLegL,heroKneeL,heroFootL,goal,knee);
        }
        void SoftenHeroSupport(float p,bool carryRearThigh){
            if(!heroStage||!foeStage||!heroPelvis||!heroSpine||!heroLegR||!heroKneeR||!heroFootR||!heroToeR||!heroLegL||!heroKneeL||!heroFootL)return;
            float mix=StepRamp(StepPhase(p,.24f,.37f))*(1f-StepRamp(StepPhase(p,carryRearThigh?.54f:.445f,carryRearThigh?.71f:.61f)));
            if(mix<=.0001f)return;
            var left=new FootGoal(heroLegL,heroKneeL,heroFootL);
            var right=new FootGoal(heroLegR,heroKneeR,heroFootR);
            float beforeR=KneeAngle(heroLegR.position,heroKneeR.position,right.point);
            float beforeL=KneeAngle(heroLegL.position,heroKneeL.position,left.point);
            Vector3 toe=heroToeR.position;
            var toeRotation=heroToeR.rotation;
            var toeLocal=heroToeR.localRotation;
            Vector3 toeForward=Vector3.ProjectOnPlane(toe-right.point,Vector3.up);
            if(toeForward.sqrMagnitude<.001f)return;
            float lift=StepRamp(StepPhase(p,carryRearThigh?.245f:.24f,.36f))*(1f-StepRamp(StepPhase(p,carryRearThigh?.55f:.45f,carryRearThigh?.71f:.61f)));
            float hipMix=StepRamp(StepPhase(p,.205f,.35f))*(1f-StepRamp(StepPhase(p,carryRearThigh?.53f:.45f,carryRearThigh?.71f:.62f)));
            float chestMix=StepRamp(StepPhase(p,.255f,.37f))*(1f-StepRamp(StepPhase(p,.445f,.64f)));
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float facingDelta=Vector3.SignedAngle(toeForward,forward,Vector3.up);
            var plant=Vector3.up;
            float kneeContact=carryRearThigh?StepRamp(StepPhase(p,.285f,.365f))*(1f-StepRamp(StepPhase(p,.445f,.525f))):0f;
            float rearYaw=carryRearThigh?65f:22f;
            var pivot=Quaternion.AngleAxis(Mathf.Clamp(facingDelta,-rearYaw,rearYaw)*lift,plant);
            float rearPitch=carryRearThigh?34f:21f;
            var roll=pivot*Quaternion.AngleAxis(rearPitch*lift,Vector3.Cross(plant,toeForward.normalized));
            // Rock over the planted forefoot, then yaw around the contact without pitching the toes into the floor.
            var rearOffset=Vector3.zero;
            if(carryRearThigh){
                // Tuck the rear leg before impact; keep one stable toe contact through impact.
                float gather=StepPhase(p,.243f,.342f);
                float returnStep=StepPhase(p,.55f,.703f);
                float settle=StepRamp(gather)*(1f-StepRamp(returnStep));
                rearOffset=forward*(.037f*settle)+plant*(.011f*(StepLift(gather)+StepLift(returnStep)));
            }
            // Rotate the central strike around the visible boot sole, not the elevated toe bone.
            var rocker=carryRearThigh?toe+toeForward.normalized*.046f-plant*.061f:toe;
            if(carryRearThigh)rearOffset-=plant*(.003f*lift);
            right.point=rocker+rearOffset+roll*(right.point-rocker);
            right.rotation=roll*right.rotation;
            float flex=Mathf.Min(6.5f+3f*kneeContact,Mathf.Max(0f,beforeR-(151f-3f*kneeContact)))*mix;
            float desired=beforeR-flex;
            float dist2=right.upper*right.upper+right.lower*right.lower-2f*right.upper*right.lower*Mathf.Cos(desired*Mathf.Deg2Rad);
            var poleR=RestKneePole(heroLegR,heroKneeR,heroFootR);
            var poleL=RestKneePole(heroLegL,heroKneeL,heroFootL);
            var origin=heroPelvis.position;var pelvisRot=heroPelvis.rotation;
            var spine=heroSpine;var chestPos=spine.position;var chestRot=spine.rotation;
            float polarity=Mathf.Sign(facingDelta);
            var wristGoal=heroHandR?heroHandR.position:Vector3.zero;
            var wristRot=heroHandR?heroHandR.rotation:Quaternion.identity;
            for(int i=0;i<4;i++){
                float amount=1f-i*.25f;
                float hipYaw=polarity*(carryRearThigh?23f:9f)*hipMix*amount;
                heroPelvis.rotation=Quaternion.AngleAxis(hipYaw,plant)*pelvisRot;
                heroPelvis.position=origin;
                Vector3 axis=heroLegR.position-right.point;
                float heightSq=dist2-Vector3.ProjectOnPlane(axis,plant).sqrMagnitude;
                if(heightSq<=0f)continue;
                float adjust=Mathf.Clamp(Mathf.Sqrt(heightSq)-axis.y,carryRearThigh?-.055f:-.033f,carryRearThigh?.012f:.043f);
                heroPelvis.position=origin+plant*adjust;
                if(!PlanScavengerKnee(heroLegL,heroKneeL,heroFootL,left,poleL,beforeL,out var kL,178f))continue;
                // The whole chain follows the turn: aim the knee between hip and fixed
                // toe, then distribute the remaining shoe rotation into the shin.
                var supportAxis=(heroLegR.position-right.point).normalized;
                var rearPole=carryRearThigh?Quaternion.AngleAxis(hipYaw*1.55f,supportAxis)*poleR:poleR;
                if(!PlanScavengerKnee(heroLegR,heroKneeR,heroFootR,right,rearPole,beforeR,
                    out var kR,178f,carryRearThigh?46f:37f,carryRearThigh?20f:0f))continue;
                CommitLeg(heroLegL,heroKneeL,heroFootL,left,kL);
                CommitLeg(heroLegR,heroKneeR,heroFootR,right,kR,carryRearThigh?20f:0f);
                if(carryRearThigh)TurnRightHipInward(p,forward);
                toeSampleLocal=toeLocal;toeWasPivoted=true;
                heroToeR.rotation=carryRearThigh?roll*toeRotation:Quaternion.AngleAxis(Mathf.Clamp(facingDelta,-26f,26f)*lift,plant)*toeRotation;
                spine.SetPositionAndRotation(chestPos,chestRot);
                TryTurnHeroChest(polarity*13f*chestMix,wristGoal,wristRot);
                return;
            }
            heroPelvis.SetPositionAndRotation(origin,pelvisRot);
        }
        void TurnRightHipInward(float p,Vector3 towardOpponent){
            // Roll the proximal femur itself into the medial direction. Do not bend
            // the shin or rotate the boot: the solved lower leg remains stationary.
            float rollPhase=StepRamp(StepPhase(p,.23f,.37f))*(1f-StepRamp(StepPhase(p,.49f,.65f)));
            if(rollPhase<=.0001f)return;
            var shaft=(heroLegR.position-heroKneeR.position).normalized;
            var medial=Vector3.ProjectOnPlane(heroLegL.position-heroLegR.position,shaft).normalized;
            if(shaft.sqrMagnitude<.1f||medial.sqrMagnitude<.1f)return;
            var front=Vector3.Cross(shaft,medial);
            var frontReference=heroPelvisFront.sqrMagnitude>.1f?
                heroPelvis.TransformDirection(heroPelvisFront):towardOpponent;
            if(Vector3.Dot(front,frontReference)<0f)front=-front;
            float inward=Mathf.Sign(Vector3.Dot(Vector3.Cross(shaft,front),medial));
            var shin=heroKneeR.rotation;
            heroLegR.rotation=Quaternion.AngleAxis(inward*26f*rollPhase,shaft)*heroLegR.rotation;
            heroKneeR.rotation=shin;
        }
        void TryTurnHeroChest(float angle,Vector3 wristGoal,Quaternion wristRot){
            if(Mathf.Abs(angle)<.02f||!heroUpperR||!heroForeR||!heroHandR)return;
            var spine=heroSpine;
            var original=spine.rotation;
            for(int i=0;i<4;i++){
                spine.rotation=Quaternion.AngleAxis(angle*(1f-i*.25f),Vector3.up)*original;
                var h=heroUpperR.position;var elbow=heroForeR.position;var wrist=heroHandR.position;
                float a=Vector3.Distance(h,elbow),b=Vector3.Distance(elbow,wrist);
                var span=wristGoal-h;float d=span.magnitude;
                if(d<Mathf.Abs(a-b)+.004f||d>a+b-.001f)continue;
                var axis=span/d;var pole=Vector3.ProjectOnPlane(elbow-h,axis);
                if(pole.sqrMagnitude<1e-6f)continue;
                float along=(a*a-b*b+d*d)/(2f*d);
                var k=h+axis*along+pole.normalized*Mathf.Sqrt(Mathf.Max(0,a*a-along*along));
                var turnA=Quaternion.FromToRotation(elbow-h,k-h);
                var turnB=Quaternion.FromToRotation(turnA*(wrist-elbow),wristGoal-k);
                var wristAfter=turnB*turnA*heroHandR.rotation;
                if(Quaternion.Angle(Quaternion.identity,turnA)>19f||
                   Quaternion.Angle(Quaternion.identity,turnB)>26f||
                   Quaternion.Angle(wristAfter,wristRot)>28f)continue;
                heroUpperR.rotation=turnA*heroUpperR.rotation;
                heroForeR.rotation=turnB*heroForeR.rotation;
                heroHandR.rotation=wristRot;
                return;
            }
            spine.rotation=original;
        }
        void ApplyFoeStep(float p){
            if(!foeStepReady||!heroStage||!foeStage)return;
            var forward=Vector3.ProjectOnPlane(heroStage.position-foeRestRoot,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            bool leftLeads=Vector3.Dot(foeRestL-foeRestR,forward)>=0f;
            float outward=StepPhase(p,.075f,.335f), back=StepPhase(p,.63f,.955f);
            float lead=StepRamp(outward)*(1f-StepRamp(back));
            float lift=.077f*StepLift(outward)+.054f*StepLift(back);
            float body=StepRamp(StepPhase(p,.10f,(float)TurnDuel.Contact))*(1f-StepRamp(StepPhase(p,.48f,.95f)));
            var swing=forward*(.302f*lead)+Vector3.up*lift;
            var drive=forward*(.181f*body)-Vector3.up*(.095f*body);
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
            Vector3 restPole,float restFlex,out Vector3 knee,float safeExtension=168f,float safeAnkle=37f,float matchShin=0f){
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
            var projected=shinTurn*thighTurn*foot.rotation;
            projected=FitHeroRearShin(projected,goal.rotation,goal.point-knee,matchShin)*projected;
            return Quaternion.Angle(projected,goal.rotation)<=safeAnkle;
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
        void CampaignItem(Rect rect,Command item,string name){
            GUI.enabled=PlayerTurn()&&rules.CanUse(item);
            if(GUI.Button(rect,name+" ×"+rules.Count(item)))Begin(item,Direction.Center);
        }
        void OnGUI(){
            if(rules==null)return;
            float s=UiScale(), w=Screen.width/s,h=Screen.height/s;
            var old=GUI.matrix; GUI.matrix=Matrix4x4.Scale(new Vector3(s,s,1));
            GUI.Box(new Rect(8,8,w-16,65),approvedNativeStrike?"ИСКАЖЕНИЕ · V2.29 / ОДИН КЛИП":
                (approvedCenter!=null?"ИСКАЖЕНИЕ · V2.29 / РЕЗЕРВНЫЙ РЕЖИМ":"ИСКАЖЕНИЕ · V2.29 / КЛИП НЕ ЗАГРУЖЕН"));
            string survivor=rules.Campaign?CampaignSession.Profile.name:"Выживший";
            string heroBar=CampaignSession.IsArenaTest?survivor+" · тест":$"{survivor} {heroHp}/{rules.HeroLimit}";
            GUI.Label(new Rect(20,33,w-40,25),$"{heroBar}  ·  {EnemyName} {foeHp}/{rules.EnemyLimit}");
            string status=paused?"Пауза":replay?"Повтор":active!=null?label:rules.Finished?(heroHp>0?"Победа":"Поражение"):
                rules.Actor==Side.Hero?$"Ход {rules.Turn} · {Mathf.CeilToInt((float)(deadline-now)/1000)} с":"Ход: "+EnemyName;
            if(replay&&paused&&active!=null&&active.Actor==Side.Hero)
                status="Пауза · повтор удара";
            GUI.Box(new Rect(8,h-164,w-16,156),status);
            float bw=(w-32)/3;
            GUI.enabled=PlayerTurn();
            if(GUI.Button(new Rect(12,h-130,bw,48),"↑ Верх"))DirectionInput(Direction.Up);
            if(GUI.Button(new Rect(16+bw,h-130,bw,48),"→ Центр"))DirectionInput(Direction.Center);
            if(GUI.Button(new Rect(20+bw*2,h-130,bw,48),"↓ Низ"))DirectionInput(Direction.Down);
            if(rules.Campaign&&CampaignSession.IsArenaTest){
                GUI.enabled=active==null&&!paused&&last!=null;
                if(GUI.Button(new Rect(16+bw,h-76,bw,30),"Повтор удара ×2,7")){
                    ClearMedicInfection();ClearHitArt();active=last;replay=true;start=replayStart=now;
                }
                GUI.enabled=active==null;
                if(GUI.Button(new Rect(12,h-40,bw,30),"Повторить бой")){
                    if(CampaignSession.RepeatArenaTest())ResetFight();
                }
                GUI.enabled=true;
                if(GUI.Button(new Rect(20+2*bw,h-76,bw,30),paused?"Продолжить":"Пауза"))paused=!paused;
                if(GUI.Button(new Rect(20+2*bw,h-40,bw,30),"‹ В Убежище")){
                    GUI.enabled=true;GUI.matrix=old;CampaignSession.LeaveArenaTest();return;
                }
            }else if(rules.Campaign){
                float cell=(w-32)/4;
                CampaignItem(new Rect(12,h-76,cell,30),Command.Heal,"Аптечка");
                CampaignItem(new Rect(16+cell,h-76,cell,30),Command.Food,"Паёк");
                CampaignItem(new Rect(20+cell*2,h-76,cell,30),Command.Power,"Стимулятор");
                CampaignItem(new Rect(24+cell*3,h-76,cell,30),Command.Guard,"Щит");
                GUI.enabled=rules.Finished&&active==null;
                if(GUI.Button(new Rect(12,h-40,bw,30),"Результат боя")){
                    GUI.enabled=true;GUI.matrix=old;CampaignSession.Finish();return;
                }
                GUI.enabled=!paused&&active==null&&last!=null;
                if(GUI.Button(new Rect(16+bw,h-40,bw,30),"Повтор ×2,7")){
                    ClearHitArt();active=last;replay=true;start=replayStart=now;
                }
                GUI.enabled=true;
                if(GUI.Button(new Rect(20+2*bw,h-40,bw,30),paused?"Продолжить":"Пауза"))paused=!paused;
            }else{
                GUI.enabled=PlayerTurn()&&rules.CanUse(Command.Heal);
                if(GUI.Button(new Rect(12,h-76,bw,30),"Аптечка ×"+rules.Count(Command.Heal)))Begin(Command.Heal,Direction.Center);
                GUI.enabled=!paused&&active==null&&last!=null;
                if(GUI.Button(new Rect(16+bw,h-76,bw,30),"Повтор ×2,7")){
                    ClearHitArt();active=last;replay=true;start=replayStart=now;
                }
                GUI.enabled=true;
                if(GUI.Button(new Rect(20+2*bw,h-76,bw,30),paused?"Продолжить":"Пауза"))paused=!paused;
                if(GUI.Button(new Rect(12,h-40,bw,30),"Новый бой"))ResetFight();
                GUI.enabled=(approvedNativeStrike||approvedCenter!=null)&&active==null&&lastHeroAttack!=null;
                if(GUI.Button(new Rect(16+bw,h-40,bw,30),"Кадр удара")){
                    ClearHitArt();
                    active=lastHeroAttack;replay=true;paused=true;replayStart=now;
                    start=now-(TurnDuel.DurationMs*TurnDuel.ReplayScale*(TurnDuel.Contact+.000001));
                }
                GUI.enabled=true;
                if(campaignScene&&GUI.Button(new Rect(16+bw,h-40,bw,30),"‹ В меню")){
                    GUI.enabled=true;GUI.matrix=old;CampaignSession.BackFromPractice();return;
                }
            }
            GUI.enabled=true;
            DrawHitNumber(s);
            GUI.matrix=old;
        }
    }
}
