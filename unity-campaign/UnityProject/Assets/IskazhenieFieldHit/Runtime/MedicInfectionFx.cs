using System;
using UnityEngine;
using IskazhenieSurvivor;

namespace IskazhenieFieldHit {
    public sealed partial class FieldHitDuel {
        Transform medicForearm,medicFingers;
        WearPatch infectionMark;
        Texture2D[] infectionFrames;
        MaterialPropertyBlock infectionProps;
        DuelEvent infectionEvent;
        Vector3 medicImpactPoint;
        bool medicImpactReady;
        Vector3 medicPlantedL,medicPlantedR;
        bool medicSolesCaptured;
        Vector3 medicIdleStage;
        Vector3[] medicIdleLegPosition;
        Quaternion[] medicIdleLegRotation;

        void CaptureMedicSoles(){
            medicPlantedL=foeRestL;medicPlantedR=foeRestR;
            medicSolesCaptured=foeStepReady;
            if(!medicSolesCaptured||!foe)return;
            var toeL=Bone(foe,"Toe.L"); var toeR=Bone(foe,"Toe.R");
            if(!toeL||!toeR)return;
            var l=new System.Collections.Generic.List<Vector3>();
            var rr=new System.Collections.Generic.List<Vector3>();
            var verts=new System.Collections.Generic.List<Vector3>();
            var sample=new Mesh();
            foreach(var r in foe.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                if(!r.sharedMesh)continue;
                r.BakeMesh(sample,false);
                sample.GetVertices(verts);
                foreach(var local in verts){
                    var world=r.transform.TransformPoint(local);
                    if(world.y>foeRestRoot.y+.16f)continue;
                    float a=MedicSoleY(world,foeFootL,toeL),b=MedicSoleY(world,foeFootR,toeR);
                    if(a<b && a<.011f)l.Add(world);
                    if(b<a && b<.011f)rr.Add(world);
                }
            }
            Destroy(sample);
            LevelMedicSole(l,foeFootL,toeL,ref medicPlantedL,ref foeRestLRotation,foeRestRoot.y);
            LevelMedicSole(rr,foeFootR,toeR,ref medicPlantedR,ref foeRestRRotation,foeRestRoot.y);
            // Bake one fixed stance on entering the arena. Never re-fit knees while idle.
            PoseMedicFeet(Vector3.zero,.032f,Vector3.zero,Vector3.zero,Vector3.zero,Vector3.zero);
            medicIdleStage=foeStage.position;
            medicIdleLegPosition=new Vector3[foeLowerBones.Length];
            medicIdleLegRotation=new Quaternion[foeLowerBones.Length];
            for(int i=0;i<foeLowerBones.Length;i++){
                var bone=foeLowerBones[i];
                if(!bone)continue;
                medicIdleLegPosition[i]=bone.localPosition;medicIdleLegRotation[i]=bone.localRotation;
            }
            foeStage.position=foeRestRoot;
        }

        static float MedicSoleY(Vector3 point,Transform foot,Transform toe){
            var footToToe=Vector3.ProjectOnPlane(toe.position-foot.position,Vector3.up);
            var offset=Vector3.ProjectOnPlane(point-foot.position,Vector3.up);
            if(footToToe.sqrMagnitude<.00001f)return offset.sqrMagnitude;
            float t=Mathf.Clamp(Vector3.Dot(offset,footToToe)/footToToe.sqrMagnitude,-.54f,1.43f);
            return (offset-footToToe*t).sqrMagnitude;
        }

        static void LevelMedicSole(System.Collections.Generic.List<Vector3> samples,Transform foot,Transform toe,
            ref Vector3 pivot,ref Quaternion rotation,float ground){
            if(samples.Count<12)return;
            var forward=Vector3.ProjectOnPlane(toe.position-foot.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float min=float.PositiveInfinity,max=float.NegativeInfinity;
            foreach(var v in samples){
                float x=Vector3.Dot(v-pivot,forward);
                min=Mathf.Min(min,x);max=Mathf.Max(max,x);
            }
            float length=max-min;
            if(length<.075f)return;
            Vector3 heel=Vector3.zero,fore=Vector3.zero;
            heel.y=fore.y=float.PositiveInfinity;
            foreach(var v in samples){
                float x=Vector3.Dot(v-pivot,forward);
                if(x<min+length*.34f&&v.y<heel.y)heel=v;
                if(x>max-length*.32f&&v.y<fore.y)fore=v;
            }
            if(float.IsInfinity(heel.y)||float.IsInfinity(fore.y))return;
            float dist=Vector3.Dot(fore-heel,forward);
            if(dist<.055f)return;
            float pitch=Mathf.Atan2(fore.y-heel.y,dist)*Mathf.Rad2Deg;
            if(Mathf.Abs(pitch)>18f)pitch=Mathf.Sign(pitch)*18f;
            var level=Quaternion.AngleAxis(-pitch,Vector3.Cross(forward,Vector3.up).normalized);
            float bottom=float.PositiveInfinity;
            foreach(var v in samples)bottom=Mathf.Min(bottom,(pivot+level*(v-pivot)).y);
            rotation=level*rotation;
            pivot.y+=Mathf.Clamp(ground+.0015f-bottom,-.085f,.085f);
        }

        bool PoseMedicFeet(Vector3 shift,float sink,Vector3 leftOffset,Vector3 rightOffset,
            Vector3 leftToeDirection,Vector3 rightToeDirection){
            if(!medicSolesCaptured)return false;
            var leftGoal=medicPlantedL+leftOffset;
            var rightGoal=medicPlantedR+rightOffset;
            // Do not silently clamp a leg at full extension. Reduce body drive, then
            // compress slightly until both ankle targets are actually reachable.
            bool fit=false;
            for(int i=0;i<5&&!fit;i++){
                for(int j=0;j<5;j++){
                    var candidate=shift*(1f-i*.17f)-Vector3.up*(sink+.022f*j);
                    foeStage.position=foeRestRoot+candidate;
                    if(MedicCanReach(foeLegL,foeKneeL,foeFootL,leftGoal)&&
                        MedicCanReach(foeLegR,foeKneeR,foeFootR,rightGoal)){fit=true;break;}
                }
            }
            if(!fit){
                foeStage.position=foeRestRoot-Vector3.up*.085f;
                leftGoal=Vector3.Lerp(medicPlantedL,leftGoal,.68f);
                rightGoal=Vector3.Lerp(medicPlantedR,rightGoal,.68f);
            }
            var leftRotation=foeRestLRotation*Quaternion.Euler(leftToeDirection);
            var rightRotation=foeRestRRotation*Quaternion.Euler(rightToeDirection);
            SetMedicFoot(foeLegL,foeKneeL,foeFootL,leftGoal,foeRestPoleL,leftRotation);
            SetMedicFoot(foeLegR,foeKneeR,foeFootR,rightGoal,foeRestPoleR,rightRotation);
            return fit;
        }

        static bool MedicCanReach(Transform upper,Transform lower,Transform foot,Vector3 target){
            float a=Vector3.Distance(upper.position,lower.position);
            float b=Vector3.Distance(lower.position,foot.position);
            float d=Vector3.Distance(upper.position,target);
            return d>Mathf.Abs(a-b)+.009f&&d<a+b-.010f;
        }
        Material infectionMaterial;
        MeshRenderer infectionFallback;
        double infectionStart;
        const string MedicGlowResource="MedicInfectionVisible/";

        // A separate surface projection, not a damage/status system.
        void ClearMedicInfection(){
            if(infectionMark!=null){
                if(infectionMark.renderer){
                    infectionMark.renderer.enabled=false;
                    Destroy(infectionMark.renderer.gameObject);
                }
                if(infectionMark.mesh)Destroy(infectionMark.mesh);
                infectionMark=null;
            }
            if(infectionFallback){infectionFallback.enabled=false;Destroy(infectionFallback.gameObject);}
            infectionFallback=null;
            infectionEvent=null;
            medicImpactReady=false;
        }

        readonly WearPatch[] medicClothMarks=new WearPatch[3];
        Texture2D[] medicClothFrames;
        MaterialPropertyBlock medicClothProps;
        Material medicClothMaterial;
        readonly MeshRenderer[] medicClothFallback=new MeshRenderer[3];
        readonly Vector3[] medicClothLocalCenters=new Vector3[3];
        readonly int[] medicFallbackHits=new int[3];
        DuelEvent medicClothEvent;
        int medicClothSlot;
        double medicClothHitAt;

        void ResetMedicCloth(){
            medicClothEvent=null;medicClothSlot=0;medicClothHitAt=0;
            for(int i=0;i<medicClothMarks.Length;i++){
                if(medicClothFallback[i])Destroy(medicClothFallback[i].gameObject);
                medicClothFallback[i]=null;
                medicFallbackHits[i]=0;
                var w=medicClothMarks[i];
                if(w==null)continue;
                if(w.renderer){w.renderer.enabled=false;Destroy(w.renderer.gameObject);}
                if(w.mesh)Destroy(w.mesh);
                medicClothMarks[i]=null;
            }
        }

        void UpdateMedicCloth(DuelEvent evt,bool heroAttacks,float p){
            if(!medicFoe||!duelCamera)return;
            bool newImpact=heroAttacks&&evt!=null&&evt!=medicClothEvent;
            if(newImpact&&!(p<(float)TurnDuel.Contact||replay||!evt.Hit||evt.Amount<=0)){
                medicClothEvent=evt;
                if(medicClothFrames==null){
                    medicClothFrames=Resources.LoadAll<Texture2D>("MedicClothVisible");
                    Array.Sort(medicClothFrames,(x,y)=>string.CompareOrdinal(x.name,y.name));
                }
                if(medicClothFrames.Length<4){
                    Debug.LogWarning("MedicCloth: persistent blood textures missing.");
                    return;
                }
                if(!medicClothMaterial){
                    var shader=Resources.Load<Shader>("MedicClothVisible/MedicBloodVisible");
                    if(!shader||!shader.isSupported)shader=Shader.Find("Sprites/Default");
                    if(!shader||!shader.isSupported)return;
                    medicClothMaterial=new Material(shader){name="Medic blood, persistent"};
                }
                if(medicClothProps==null)medicClothProps=new MaterialPropertyBlock();
                // All hero directions use the approved centre strike, so stay on the jacket.
                medicClothSlot=(int)evt.Direction;
                var wound=medicClothMarks[medicClothSlot];
                if(wound==null&&!medicClothFallback[medicClothSlot]){
                    var center=WearCenter(false,Direction.Center)-Vector3.up*(medicClothSlot==0?.045f:.09f);
                    center+=duelCamera.transform.right*((medicClothSlot-1)*.067f);
                    if(wearProps!=null)wound=BuildWear(false,Direction.Center,center,true);
                    medicClothMarks[medicClothSlot]=wound;
                    if(wound!=null){
                        wound.renderer.sharedMaterial=medicClothMaterial;
                        wound.renderer.sortingOrder=arc.sortingOrder+2;
                    }else CreateMedicBloodFallback(medicClothSlot,center);
                    Debug.Log("MedicCloth: persistent stain on "+(wound==null?"jacket anchor.":"skinned jacket surface."));
                }else if(wound!=null)wound.hits=Mathf.Min(3,wound.hits+1);
                else medicFallbackHits[medicClothSlot]=Mathf.Min(3,medicFallbackHits[medicClothSlot]+1);
                medicClothHitAt=now;
            }
            if(medicClothFrames==null||medicClothFrames.Length<4||medicClothProps==null)return;
            for(int i=0;i<medicClothMarks.Length;i++){
                var wound=medicClothMarks[i];
                var fallback=medicClothFallback[i];
                if(wound==null&&!fallback)continue;
                int hits=wound!=null?wound.hits:medicFallbackHits[i];
                bool fresh=i==medicClothSlot&&now-medicClothHitAt<95d&&hits==1;
                medicClothProps.SetTexture("_MainTex",medicClothFrames[fresh?0:hits]);
                medicClothProps.SetColor("_Color",Color.white);
                if(wound!=null){
                    wound.renderer.SetPropertyBlock(medicClothProps);
                    RefreshWear(wound,.012f);
                }else{
                    fallback.transform.SetPositionAndRotation(foeChestIdle.TransformPoint(medicClothLocalCenters[i]),
                        duelCamera.transform.rotation);
                    fallback.SetPropertyBlock(medicClothProps);
                }
            }
        }

        void CreateMedicBloodFallback(int slot,Vector3 center){
            if(!foeChestIdle||!duelCamera)return;
            var cam=duelCamera.transform;
            // Put the fallback on the nearest visible jacket sample instead of outside the character.
            float best=-99f;
            Vector3 face=center-cam.forward*.20f;
            foreach(var w in wearSurfaces){
                if(!w.medicGarment||!w.renderer)continue;
                SampleWearSurface(w);
                var tx=w.renderer.transform;
                foreach(var local in w.positions){
                    var p=tx.TransformPoint(local);
                    var dp=p-center;
                    float x=Vector3.Dot(dp,cam.right),y=Vector3.Dot(dp,cam.up);
                    if(x*x+y*y>.0019f)continue;
                    float depth=Vector3.Dot(dp,-cam.forward);
                    if(depth<=best)continue;
                    best=depth;face=p-cam.forward*.016f;
                }
            }
            var proxy=GameObject.CreatePrimitive(PrimitiveType.Quad);
            proxy.name="Persistent stain on Infected Medic jacket";
            proxy.transform.SetPositionAndRotation(face,cam.rotation);
            proxy.transform.localScale=new Vector3(.16f,.177f,1f);
            proxy.transform.SetParent(foeChestIdle,true);
            var col=proxy.GetComponent<Collider>();if(col)Destroy(col);
            var ren=proxy.GetComponent<MeshRenderer>();
            ren.sharedMaterial=medicClothMaterial;
            ren.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            ren.receiveShadows=false;
            ren.sortingOrder=arc?arc.sortingOrder+2:36;
            medicClothLocalCenters[slot]=foeChestIdle.InverseTransformPoint(face);
            medicClothFallback[slot]=ren;
            medicFallbackHits[slot]=1;
        }

        void UpdateMedicInfection(DuelEvent evt,bool foeAttacks,float p){
            if(!medicFoe||!duelCamera)return;
            bool valid=foeAttacks&&!(evt==null||!evt.Hit||evt.Amount<=0||p<(float)TurnDuel.Contact);
            if(evt!=null&&foeAttacks&&(!evt.Hit||evt.Amount<=0)){
                if(infectionEvent!=null)ClearMedicInfection();
                return;
            }
            if(valid&&infectionEvent!=evt){
                var center=medicImpactReady?medicImpactPoint:WearCenter(true,evt.Direction);
                ClearMedicInfection();
                infectionEvent=evt;
                infectionStart=now;
                BuildMedicGlow(evt,center);
            }
            if(infectionEvent==null)return;
            float age=(float)((now-infectionStart)/(replay?1480d:780d));
            if(age>=1f){if(infectionMark!=null)infectionMark.renderer.enabled=false;
                if(infectionFallback)infectionFallback.enabled=false;return;}
            if(infectionFrames==null||infectionFrames.Length==0||infectionProps==null)return;
            int index=Mathf.Clamp(2+Mathf.FloorToInt(StepPhase(age,0f,.59f)*(infectionFrames.Length-3)),0,infectionFrames.Length-1);
            float fade=1f-StepRamp(StepPhase(age,.58f,1f));
            var frame=infectionFrames[index];
            infectionProps.SetTexture("_MainTex",frame);
            infectionProps.SetColor("_Color",new Color(1f,1f,1f,fade));
            if(infectionMark!=null){
                infectionMark.renderer.enabled=true;
                infectionMark.renderer.SetPropertyBlock(infectionProps);
                RefreshWear(infectionMark,.0072f);
            }else if(infectionFallback){
                var cam=duelCamera.transform;
                var center=WearCenter(true,infectionEvent.Direction);
                infectionFallback.transform.SetPositionAndRotation(center-cam.forward*.20f,cam.rotation);
                infectionFallback.SetPropertyBlock(infectionProps);
            }
        }

        void BuildMedicGlow(DuelEvent evt,Vector3 center){
            if(infectionFrames==null){
                infectionFrames=Resources.LoadAll<Texture2D>(MedicGlowResource.TrimEnd('/'));
                Array.Sort(infectionFrames,(a,b)=>string.CompareOrdinal(a.name,b.name));
            }
            if(!infectionMaterial){
                var shader=Resources.Load<Shader>(MedicGlowResource+"MedicVeinsVisible");
                if(!shader||!shader.isSupported)shader=Shader.Find("Sprites/Default");
                if(!shader||!shader.isSupported){Debug.LogError("MedicVeins: no supported shader.");return;}
                infectionMaterial=new Material(shader){name="Medic veins visible material"};
            }
            if(infectionFrames.Length==0){Debug.LogError("MedicVeins: animation textures missing.");return;}
            infectionProps=new MaterialPropertyBlock();
            infectionMark=wearProps!=null?BuildWear(true,evt.Direction,center):null;
            if(infectionMark!=null){
                infectionMark.renderer.sharedMaterial=infectionMaterial;
                infectionMark.renderer.sortingOrder=arc.sortingOrder+4;
                return;
            }
            // Last resort when no camera-side cloth triangles accept a projection.
            var proxy=GameObject.CreatePrimitive(PrimitiveType.Quad);
            proxy.name="Temporary medic infection";
            proxy.transform.SetParent(hero.transform,true);
            proxy.transform.localScale=Vector3.one;
            proxy.transform.SetParent(null,true);
            proxy.transform.localScale=new Vector3(.35f,.37f,1f);
            proxy.transform.SetParent(hero.transform,true);
            var col=proxy.GetComponent<Collider>();if(col)Destroy(col);
            infectionFallback=proxy.GetComponent<MeshRenderer>();
            infectionFallback.sharedMaterial=infectionMaterial;
            infectionFallback.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            infectionFallback.receiveShadows=false;
            infectionFallback.sortingOrder=arc?arc.sortingOrder+4:40;
        }

        void ApplyMedicLunge(DuelEvent evt,float p){
            medicImpactReady=false;
            if(!foeStepReady||!foeUpperL||!medicForearm||!foeClawTipL||!medicFingers||!heroStage||!duelCamera)return;
            float contact=(float)TurnDuel.Contact;
            var direction=Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized;
            if(direction.sqrMagnitude<.1f)return;
            Vector3 near=-duelCamera.transform.forward;
            var center=WearCenter(true,evt.Direction);
            // Put the fingertips on the opponent-facing surface, not in the body's centre.
            var aim=center-direction*(evt.Direction==Direction.Down?.105f:.135f)+near*.044f;
            if(!evt.Hit)aim-=direction*.175f;
            float span=Vector3.Dot(aim-foeUpperL.position,direction);
            float upper=Vector3.Distance(foeUpperL.position,medicForearm.position);
            float lower=Vector3.Distance(medicForearm.position,foeClawTipL.position);
            float palm=Vector3.Distance(foeClawTipL.position,medicFingers.position);
            float stepDistance=Mathf.Clamp(span-(upper+lower+palm)*.89f,.40f,.59f);
            var nearLeg=Vector3.Dot(foeRestL-foeRestR,near)>=0f;
            float plant=StepPhase(p,.075f,.295f);
            float liftBack=StepPhase(p,.64f,.99f);
            float frontMove=StepRamp(plant)*(1f-StepRamp(liftBack));
            float frontLift=.105f*StepLift(plant)+.086f*StepLift(liftBack);
            float preload=StepRamp(StepPhase(p,.04f,.265f));
            float commit=StepRamp(StepPhase(p,.275f,contact));
            float unwind=1f-StepRamp(StepPhase(p,.50f,.98f));
            float hold=(.24f*preload+.76f*commit)*unwind;
            var front=direction*(stepDistance*frontMove)+Vector3.up*frontLift;
            PoseMedicFeet(direction*(stepDistance*.72f*hold),.032f+.046f*preload*unwind+.084f*commit*unwind,
                nearLeg?front:Vector3.zero,nearLeg?Vector3.zero:front,Vector3.zero,Vector3.zero);
            if(foeChestIdle)TurnWorld(foeChestIdle,Vector3.Cross(Vector3.up,direction),15f*commit*unwind);
            TurnWorld(foeSpineIdle,Vector3.up,(preload*4f-commit*9f)*unwind);
            TurnWorld(foeHeadIdle,Vector3.Cross(Vector3.up,direction),-6f*commit*unwind);

            float aimWeight=StepRamp(StepPhase(p,.185f,contact))*(1f-StepRamp(StepPhase(p,.45f,.68f)));
            Vector3 toHit=(aim-foeUpperL.position).normalized;
            if(aimWeight>.001f&&toHit.sqrMagnitude>.1f){
                var handGoal=Vector3.Lerp(foeClawTipL.position,aim-toHit*palm,aimWeight);
                var pole=medicForearm.position-foeUpperL.position;
                SolveMedicLimb(foeUpperL,medicForearm,foeClawTipL,handGoal,pole,near-Vector3.up*.25f);
                var finger=medicFingers.position-foeClawTipL.position;
                var point=aim-foeClawTipL.position;
                if(finger.sqrMagnitude>.00001f&&point.sqrMagnitude>.00001f)
                    foeClawTipL.rotation=Quaternion.Slerp(Quaternion.identity,Quaternion.FromToRotation(finger,point),aimWeight)
                        *foeClawTipL.rotation;
            }
            // Keep the mark on the correct strike zone, even if a very low or high hit is past the arm's limit.
            var touch=medicFingers.position;
            medicImpactPoint=aim+near*.018f;
            if((touch-aim).sqrMagnitude<.027f)medicImpactPoint=Vector3.Lerp(aim,touch,.48f);
            medicImpactReady=evt.Hit&&p>=contact;
        }

        void ApplyMedicRecoil(float p){
            if(!foeStepReady||!heroStage||!foeStage)return;
            var back=Vector3.ProjectOnPlane(foeRestRoot-heroStage.position,Vector3.up).normalized;
            if(back.sqrMagnitude<.1f)return;
            float phase=StepPhase(p,(float)TurnDuel.Contact,1f);
            float stepOut=StepPhase(phase,.035f,.43f), reset=StepPhase(phase,.66f,.995f);
            float stride=StepRamp(stepOut)*(1f-StepRamp(reset));
            float lift=.083f*StepLift(stepOut)+.065f*StepLift(reset);
            Vector3 foot=back*(.34f*stride)+Vector3.up*lift;
            bool leftBack=Vector3.Dot(foeRestL-foeRestR,back)>=0f;
            PoseMedicFeet(back*(.192f*stride),.032f+.046f*stride,leftBack?foot:Vector3.zero,
                leftBack?Vector3.zero:foot,Vector3.zero,Vector3.zero);
        }

        void ApplyMedicIdle(){
            if(!heroStage||!foeStage)return;
            var toward=Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized;
            var side=Vector3.Cross(Vector3.up,toward);
            float t=(float)(now*.001);
            float sway=Mathf.Sin(t*2.15f), breath=Mathf.Sin(t*2.85f+.39f);
            TurnWorld(foeSpineIdle,toward,sway*2.8f);
            TurnWorld(foeChestIdle,side,breath*3.1f);
            TurnWorld(foeHeadIdle,Vector3.up,-sway*5.2f);
            TurnWorld(foeHeadIdle,side,-breath*2.1f);
            TurnWorld(foeUpperL,side,4.0f+sway*3.3f);
            TurnWorld(medicForearm,side,breath*5.5f);
            TurnWorld(medicFingers,toward,breath*4.5f);
            if(medicIdleLegPosition!=null){
                foeStage.position=medicIdleStage;
                for(int i=0;i<foeLowerBones.Length;i++){
                    var bone=foeLowerBones[i];
                    if(bone)bone.SetLocalPositionAndRotation(medicIdleLegPosition[i],medicIdleLegRotation[i]);
                }
            }
        }

        static void SetMedicFoot(Transform upper,Transform lower,Transform foot,Vector3 goal,Vector3 pole,Quaternion rotation){
            if(SolveMedicLimb(upper,lower,foot,goal,pole,Vector3.forward))foot.rotation=rotation;
        }
        static bool SolveMedicLimb(Transform upper,Transform lower,Transform end,Vector3 goal,Vector3 pole,Vector3 spare){
            if(!upper||!lower||!end)return false;
            var root=upper.position;
            float a=Vector3.Distance(root,lower.position),b=Vector3.Distance(lower.position,end.position);
            var delta=goal-root;
            if(a<.009f||b<.009f||delta.sqrMagnitude<.00001f)return false;
            var axis=delta.normalized;
            float d=Mathf.Clamp(delta.magnitude,Mathf.Abs(a-b)+.004f,a+b-.004f);
            var elbow=Vector3.ProjectOnPlane(pole,axis);
            if(elbow.sqrMagnitude<.00003f)elbow=Vector3.ProjectOnPlane(spare,axis);
            if(elbow.sqrMagnitude<.00001f)return false;
            float x=(a*a-b*b+d*d)/(2f*d);
            var mid=root+axis*x+elbow.normalized*Mathf.Sqrt(Mathf.Max(0,a*a-x*x));
            upper.rotation=Quaternion.FromToRotation(lower.position-root,mid-root)*upper.rotation;
            lower.rotation=Quaternion.FromToRotation(end.position-lower.position,root+axis*d-lower.position)*lower.rotation;
            return true;
        }
    }
}
