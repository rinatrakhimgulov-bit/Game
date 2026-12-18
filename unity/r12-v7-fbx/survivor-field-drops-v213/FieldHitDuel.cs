using UnityEngine;
using IskazhenieSurvivor;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace IskazhenieFieldHit {
    public sealed class FieldHitDuel : MonoBehaviour {
        public GameObject hero, foe;
        public AnimationClip centerSlash, centerCombo, foeIdle, foeClaw, foeHeavy, foeHit, foeDeath;
        public Transform grip, bladeTip, foeTarget;
        public AnimationClip quiet,highSlash,lowSlash,highCombo,lowCombo;
        public LineRenderer arc;
        public Camera duelCamera;
        public Transform heroStage,foeStage;
        int framedWidth,framedHeight;
        int damage;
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
            painBones=new[]{foeSpineIdle,foeChestIdle,foeNeckIdle,foeHeadIdle,foeShoulderLIdle,foeShoulderRIdle};
            painBase=new Quaternion[painBones.Length];
            foeUpperL=Bone(foe,"UpperArm.L");foeUpperR=Bone(foe,"UpperArm.R");
            foeClawTipL=Bone(foe,"Claws.L");foeClawTipR=Bone(foe,"Claws.R");
            var baseline=GetComponent<IskazhenieSurvivor.DuelPreview>();
            if(baseline)baseline.enabled=false;
            var prior=GetComponent<IskazhenieFieldImpactV4.FieldImpactDuel>();
            if(prior)prior.enabled=false;
            InitFoeStep();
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
            ResetFight();
        }
        void ResetFight(){
            ResetImpactDrops();
            rules=new TurnDuel(); active=last=null; now=start=enemyAt=0; deadline=TurnDuel.TurnMs;
            paused=replay=false; heroHp=rules.HeroHp; foeHp=rules.EnemyHp;
            touchStart=null; label=""; ClearHitArt();
        }
        double Roll(){ return (double)Random.Range(0,16777216)/16777216; }
        void Begin(Command cmd,Direction dir){
            var evt=rules.Resolve(cmd,dir,Roll());
            if(evt==null)return;
            ClearHitArt();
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
        void SampleSurvivor(DuelEvent evt,bool attacking,float phase){
            float loop=Mathf.Repeat((float)(now*.001/3.52),1f);
            if(!attacking){
                Pose(hero,quiet,loop);
                AddHeroIdle();
                return;
            }
            bool combo=evt.Combo!=null;
            var clip=evt.Direction==Direction.Up?(combo?highCombo:highSlash):
                     evt.Direction==Direction.Down?(combo?lowCombo:lowSlash):
                     (combo?centerCombo:centerSlash);
            // Fade only torso rotations. The step and the shoe contacts stay on the authored track.
            float rest=GuardEnvelope(phase);
            if(rest>0f){
                Pose(hero,quiet,loop);
                AddHeroIdle();
                for(int i=0;i<upperBody.Length;i++)breathing[i]=upperBody[i].localRotation;
                ClearHeroIdle();
            }
            Pose(hero,clip,phase);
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
            SampleSurvivor(evt,heroAttacks,p);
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
            AddHeroBalance(heroAttacks?GuardEnvelope(p):1f,hitOffset,recoveryFoot,away);
            if(heroTakesHit&&recoil>.0001f)ShowHeroRecoil(away,p,recoil,heavyHit);
            if(heroAttacks)SoftenHeroSupport(p);
            ClearScavengerPain();
            if(foeAttacks){
                bool heavy=evt.Combo!=null&&foeHeavy;
                var strike=heavy?foeHeavy:foeClaw;
                Pose(foe,strike,ScavengerStrikeClipPhase(p,heavy));
                if(strike){
                    ApplyFoeStep(p);
                    TightenScavengerImpact(p,heavy);
                }
            }
            else if(heroAttacks&&evt.Hit&&p>=TurnDuel.Contact){
                Pose(foe,evt.EnemyHp==0&&foeDeath?foeDeath:foeHit,(p-(float)TurnDuel.Contact)/(1-(float)TurnDuel.Contact));
                if(evt.EnemyHp>0){
                    RecoilStep(p,evt.Combo!=null);
                    ShowScavengerRecoil(p,evt.Direction,evt.Combo!=null);
                }
            }
            else if(foeHp==0&&!replay)Pose(foe,foeDeath,1);
            else {
                Pose(foe,foeIdle,foeIdle&&foeIdle.length>0?(float)(now*.001%foeIdle.length/foeIdle.length):0);
                if(!attack&&foeIdle&&foeHp>0)ApplyFoeIdle();
            }
            if(foeAttacks&&evt.Hit)UpdateEnemyHitArt(evt,p);
            else UpdateHitArt(evt,heroAttacks,p);
            UpdateImpactDrops(evt,attack,p);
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
            if(dropMesh)Destroy(dropMesh);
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
                bool heavy=evt.Combo!=null;
                dropOrigin=ImpactSurface(evt,onHero,heavy,away,towardCamera);
                float rise=evt.Direction==Direction.Up?.20f:evt.Direction==Direction.Down?-.14f:0f;
                dropCount=heavy?DropCapacity:34;
                int seed=evt.Amount*191+(int)evt.Direction*589+(onHero?351:0);
                for(int i=0;i<dropCount;i++){
                    int key=seed+17*i;
                    bool boldDrop=i%5==0;
                    dropDelay[i]=boldDrop?0f:.036f*DropUnit(key+2);
                    dropLife[i]=.161f+.119f*DropUnit(key+3);
                    float radius=DropUnit(key+4);
                    dropRadius[i]=boldDrop?.016f+.011f*radius:.0055f+.0085f*radius;
                    dropVelocity[i]=away*(.56f+1.41f*DropUnit(key+5))+Vector3.up*(.15f+1.21f*DropUnit(key+6)+rise)+
                        side*((DropUnit(key+7)-.5f)*1.80f)+towardCamera*.37f;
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
            if(evt.Direction==Direction.Up){
                center=Vector3.Lerp(chest,neck,.76f);radius=.105f;width=.112f;
            }else if(evt.Direction==Direction.Down){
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
            var marker=onHero?foeClawTipL:bladeTip;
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
            float stretch=stream?1.99f-.75f*q:1.04f+.54f*DropUnit(i*103+17)-.24f*q;
            var along=tangent*(radius*stretch);
            var across=Vector3.Cross(view,tangent)*(radius*(stream?.66f:.91f));
            float alpha=1f-StepRamp(StepPhase(q,.25f,1f));
            byte opacity=(byte)Mathf.RoundToInt((stream?249f:238f)*alpha);
            Color32 pigment=i%6==0?new Color32(219,31,43,255):new Color32(187,16,34,255);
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
                if(heavy&&foeClawTipR)redWaveOrigin=Vector3.Lerp(redWaveOrigin,foeClawTipR.position,.5f);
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
                if(bladeTip){
                    blueOrigin=bladeTip.position;
                    blueForward=heroStage&&foeStage?Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized:Vector3.right;
                    if(blueForward.sqrMagnitude<.1f)blueForward=Vector3.right;
                    blueCameraSide=duelCamera?(duelCamera.transform.position-blueOrigin).normalized:Vector3.zero;
                }
            }
            hitPhase=StepPhase(p,hit,.91f);
            damageAlpha=1f-StepRamp(StepPhase(p,.67f,.91f));
            if(bladeTip)DrawCrescent(p,evt.Direction,evt.Combo!=null,blueCore,blueGlow,blueEcho,blueOrigin,blueForward,blueCameraSide);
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
            float stride=(combo?.35f:.32f)*step;
            Vector3 move=away*((combo?.229f:.202f)*follow)-Vector3.up*(.018f*follow);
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
        struct FootGoal {
            public Vector3 point,knee;
            public Quaternion rotation;
            public float upper,lower;
            public FootGoal(Transform leg,Transform shin,Transform foot) {
                point=foot.position; knee=shin.position; rotation=foot.rotation;
                upper=Vector3.Distance(leg.position,knee); lower=Vector3.Distance(knee,point);
            }
        }
        static void CommitLeg(Transform leg,Transform shin,Transform foot,FootGoal goal,Vector3 knee){
            leg.rotation=Quaternion.FromToRotation(shin.position-leg.position,knee-leg.position)*leg.rotation;
            shin.rotation=Quaternion.FromToRotation(foot.position-shin.position,goal.point-shin.position)*shin.rotation;
            foot.rotation=goal.rotation;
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
            TurnWorld(foeChestIdle,hinge,(12.5f*snap-10.0f*torso*fold)*power);
            TurnWorld(foeChestIdle,Vector3.up,-6.5f*fold*power);
            TurnWorld(foeNeckIdle,hinge,(4.5f*head-5.0f*fold)*power);
            TurnWorld(foeHeadIdle,away,-3.0f*fold);
            TurnWorld(foeShoulderLIdle,hinge,-8.5f*fold*power);
            TurnWorld(foeShoulderRIdle,hinge,4.0f*fold);
        }
        void ClearScavengerPain(){
            if(!painApplied)return;
            for(int i=painBones.Length-1;i>=0;i--)if(painBones[i])painBones[i].localRotation=painBase[i];
            painApplied=false;
        }
        void SoftenHeroSupport(float p){
            if(!heroStage||!foeStage||!heroPelvis||!heroSpine||!heroLegR||!heroKneeR||!heroFootR||!heroToeR||!heroLegL||!heroKneeL||!heroFootL)return;
            float mix=StepRamp(StepPhase(p,.24f,.37f))*(1f-StepRamp(StepPhase(p,.445f,.61f)));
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
            float lift=StepRamp(StepPhase(p,.24f,.36f))*(1f-StepRamp(StepPhase(p,.45f,.61f)));
            float hipMix=StepRamp(StepPhase(p,.205f,.35f))*(1f-StepRamp(StepPhase(p,.45f,.62f)));
            float chestMix=StepRamp(StepPhase(p,.255f,.37f))*(1f-StepRamp(StepPhase(p,.445f,.64f)));
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float facingDelta=Vector3.SignedAngle(toeForward,forward,Vector3.up);
            var plant=Vector3.up;
            var pivot=Quaternion.AngleAxis(Mathf.Clamp(facingDelta,-22f,22f)*lift,plant);
            var roll=pivot*Quaternion.AngleAxis(21f*lift,Vector3.Cross(plant,toeForward.normalized));
            // Rock over the planted forefoot, then yaw around the contact without pitching the toes into the floor.
            right.point=toe+roll*(right.point-toe);
            right.rotation=roll*right.rotation;
            float flex=Mathf.Min(6.5f,Mathf.Max(0f,beforeR-151f))*mix;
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
                heroPelvis.rotation=Quaternion.AngleAxis(polarity*9f*hipMix*amount,plant)*pelvisRot;
                heroPelvis.position=origin;
                Vector3 axis=heroLegR.position-right.point;
                float heightSq=dist2-Vector3.ProjectOnPlane(axis,plant).sqrMagnitude;
                if(heightSq<=0f)continue;
                float adjust=Mathf.Clamp(Mathf.Sqrt(heightSq)-axis.y,-.033f,.043f);
                heroPelvis.position=origin+plant*adjust;
                if(!PlanScavengerKnee(heroLegL,heroKneeL,heroFootL,left,poleL,beforeL,out var kL,178f)||
                   !PlanScavengerKnee(heroLegR,heroKneeR,heroFootR,right,poleR,beforeR,out var kR,178f))continue;
                CommitLeg(heroLegL,heroKneeL,heroFootL,left,kL);
                CommitLeg(heroLegR,heroKneeR,heroFootR,right,kR);
                toeSampleLocal=toeLocal;toeWasPivoted=true;
                heroToeR.rotation=Quaternion.AngleAxis(Mathf.Clamp(facingDelta,-26f,26f)*lift,plant)*toeRotation;
                spine.SetPositionAndRotation(chestPos,chestRot);
                TryTurnHeroChest(polarity*13f*chestMix,wristGoal,wristRot);
                return;
            }
            heroPelvis.SetPositionAndRotation(origin,pelvisRot);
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
            GUI.Box(new Rect(8,8,w-16,65),"ИСКАЖЕНИЕ · ВЫЖИВШИЙ / ЭФФЕКТ УДАРА V2.13");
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
                ClearHitArt();active=last;replay=true;start=replayStart=now;
            }
            GUI.enabled=true;
            if(GUI.Button(new Rect(20+2*bw,h-76,bw,30),paused?"Продолжить":"Пауза"))paused=!paused;
            if(GUI.Button(new Rect(12,h-40,bw,30),"Новый бой"))ResetFight();
            DrawHitNumber(s);
            GUI.matrix=old;
        }
    }
}
