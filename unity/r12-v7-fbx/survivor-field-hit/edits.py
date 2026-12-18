from pathlib import Path
p=Path(__file__).resolve().parent
def one(s,a,b):
 assert s.count(a)==1,a
 return s.replace(a,b,1)
s=(p.parent/'field-impact-v4'/'FieldImpactDuel.cs').read_text()
s=one(s,'namespace IskazhenieFieldImpactV4 {','namespace IskazhenieFieldHit {')
s=one(s,'public sealed class FieldImpactDuel','public sealed class FieldHitDuel')
s=one(s,'        int framedWidth,framedHeight;', '''        int framedWidth,framedHeight;
        readonly Vector3[] tipPath=new Vector3[26];
        readonly float[] tipPhases=new float[26];
        int tipCount,damage;
        DuelEvent painted;
        Vector3 numberAt;
        bool captured;
        float hitPhase,damageAlpha;
        LineRenderer halo;
        GUIStyle damageStyle;''')
s=one(s,'            InitFoeStep();','''            var baseline=GetComponent<IskazhenieSurvivor.DuelPreview>();
            if(baseline)baseline.enabled=false;
            var prior=GetComponent<IskazhenieFieldImpactV4.FieldImpactDuel>();
            if(prior)prior.enabled=false;
            InitFoeStep();
            if(arc){
                arc.positionCount=0;arc.numCapVertices=4;arc.numCornerVertices=4;
                arc.widthCurve=new AnimationCurve(new Keyframe(0,.15f),new Keyframe(.65f,1f),new Keyframe(1,.36f));
                var glow=new GameObject("Blade ribbon halo");glow.transform.SetParent(arc.transform,false);
                halo=glow.AddComponent<LineRenderer>();
                halo.useWorldSpace=true;halo.sharedMaterial=arc.sharedMaterial;
                halo.numCapVertices=4;halo.numCornerVertices=4;
                halo.widthCurve=arc.widthCurve;
                halo.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                halo.receiveShadows=false;halo.enabled=false;
            }''')
s=one(s,'touchStart=null; label=""; if(arc)arc.enabled=false;','touchStart=null; label=""; ClearHitArt();')
s=one(s,'            active=last=evt; start=now;','            ClearHitArt();\n            active=last=evt; start=now;')
s=one(s,'                if(evt.EnemyHp>0)ShowScavengerRecoil(p);','''                if(evt.EnemyHp>0){
                    RecoilStep(p,evt.Combo!=null);
                    ShowScavengerRecoil(p);
                }''')
a=s.index('            if(!arc)return;',s.index('        void LateUpdate'))
b=s.index('        static float UiScale()',a)
s=s[:a]+'''            UpdateHitArt(evt,heroAttacks,p);
        }
        void ClearHitArt(){
            painted=null;tipCount=0;captured=false;damage=0;damageAlpha=0;
            if(arc)arc.enabled=false;
            if(halo)halo.enabled=false;
        }
        void UpdateHitArt(DuelEvent evt,bool heroAttacks,float p){
            if(!heroAttacks||!evt.Hit){ClearHitArt();return;}
            if(painted!=evt){ClearHitArt();painted=evt;}
            float hit=(float)TurnDuel.Contact;
            // Keep the actual sampled blade-tip positions. No synthetic line to the opponent.
            if(bladeTip&&p>=.12f&&p<=.575f&&(tipCount==0||p-tipPhases[tipCount-1]>.0001f)){
                if(tipCount==tipPath.Length){
                    for(int i=1;i<tipCount;i++){tipPath[i-1]=tipPath[i];tipPhases[i-1]=tipPhases[i];}
                    tipCount--;
                }
                tipPhases[tipCount]=p;tipPath[tipCount++]=bladeTip.position;
            }
            if(p>=hit&&!captured){
                captured=true;damage=evt.Amount;
                numberAt=foeTarget?foeTarget.position+Vector3.up*.39f:foe.transform.position+Vector3.up*1.6f;
            }
            hitPhase=StepPhase(p,hit,.91f);
            damageAlpha=captured?1f-StepRamp(StepPhase(p,.67f,.91f)):0f;
            float opacity=1f-StepRamp(StepPhase(p,.49f,.65f));
            int first=0;
            float oldest=Mathf.Min(p,.575f)-.23f;
            while(first<tipCount-2&&tipPhases[first]<oldest)first++;
            int count=tipCount-first;
            if(!arc)return;
            arc.enabled=p>=hit&&opacity>.002f&&count>=2;
            if(halo)halo.enabled=arc.enabled;
            if(!arc.enabled)return;
            arc.positionCount=count;
            arc.widthMultiplier=evt.Combo!=null?.046f:.036f;
            arc.startColor=new Color(.07f,.47f,1f,0f);
            arc.endColor=new Color(.69f,.93f,1f,opacity);
            if(halo){
                halo.positionCount=count;halo.widthMultiplier=evt.Combo!=null?.14f:.11f;
                halo.startColor=new Color(.03f,.20f,.75f,0f);
                halo.endColor=new Color(.14f,.58f,1f,.30f*opacity);
            }
            for(int i=0;i<count;i++){
                var pos=tipPath[first+i];arc.SetPosition(i,pos);
                if(halo)halo.SetPosition(i,pos);
            }
        }
        void DrawHitNumber(float scale){
            if(damage<=0||damageAlpha<=.005f||!duelCamera)return;
            Vector3 screen=duelCamera.WorldToScreenPoint(numberAt+Vector3.up*(.30f*hitPhase));
            if(screen.z<=0)return;
            if(damageStyle==null)damageStyle=new GUIStyle(GUI.skin.label){
                alignment=TextAnchor.MiddleCenter,fontStyle=FontStyle.BoldAndItalic,textClipping=TextClipping.Clip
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
            float stride=(combo?.26f:.21f)*step;
            Vector3 move=away*((combo?.175f:.135f)*follow)-Vector3.up*(.018f*follow);
            Vector3 foot=away*stride+Vector3.up*lift;
            // One planted foot and one recovery step; body-only sliding cannot move the feet.
            for(int i=0;i<5;i++){
                float amount=1f-i*.20f;
                foeStage.position=foeRestRoot+move*amount;
                l.point=foeRestL+(leftBack?foot*amount:Vector3.zero);
                r.point=foeRestR+(leftBack?Vector3.zero:foot*amount);
                if(!PlanScavengerKnee(foeLegL,foeKneeL,foeFootL,l,foeRestPoleL,foeRestFlexL,out var kL)||
                   !PlanScavengerKnee(foeLegR,foeKneeR,foeFootR,r,foeRestPoleR,foeRestFlexR,out var kR))continue;
                CommitLeg(foeLegL,foeKneeL,foeFootL,l,kL);
                CommitLeg(foeLegR,foeKneeR,foeFootR,r,kR);
                return;
            }
            foeStage.position=foeRestRoot;
        }
'''+s[b:]
s=one(s,'                active=last;replay=true;start=replayStart=now;','                ClearHitArt();active=last;replay=true;start=replayStart=now;')
s=one(s,'            GUI.matrix=old;','            DrawHitNumber(s);\n            GUI.matrix=old;')
s=one(s,'ИСКАЖЕНИЕ · ВЫЖИВШИЙ / УДАР V4','ИСКАЖЕНИЕ · ВЫЖИВШИЙ / ЭФФЕКТ УДАРА')
(p/'FieldHitDuel.cs').write_text(s)
