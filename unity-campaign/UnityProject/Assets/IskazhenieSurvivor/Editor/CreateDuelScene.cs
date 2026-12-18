using System;
using System.Linq;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace IskazhenieSurvivor {
    static class CreateDuelScene {
        const string Models="Assets/IskazhenieSurvivor/Models/";
        const string RevisedHero="Assets/IskazhenieSurvivor/Models/Survivor_Field.fbx";
        const string ReadyScene="Assets/IskazhenieSurvivor/Field_Duel.unity";
        [MenuItem("Iskazhenie/Survivor/Play Duel")]
        static void BuildAndPlay() {
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(ReadyScene)&&!Build())return;
            if(SceneManager.GetActiveScene().path!=ReadyScene||SceneManager.sceneCount!=1)
                EditorSceneManager.OpenScene(ReadyScene,OpenSceneMode.Single);
            EditorApplication.delayCall+=()=>{
                if(SceneManager.GetActiveScene().path==ReadyScene)EditorApplication.isPlaying=true;
            };
        }
        static bool Build()=>BuildAt(ReadyScene);
        internal static bool BuildForCampaign(string output)=>BuildAt(output);
        static bool BuildAt(string output){
            // The import callbacks may still have been compiling during a first package import.
            foreach(var file in new[]{RevisedHero,Models+"Scavenger.fbx"}){
                var importer=AssetImporter.GetAtPath(file) as ModelImporter;
                if(importer!=null&&(importer.animationType!=ModelImporterAnimationType.Generic ||
                    !importer.importAnimation||importer.optimizeGameObjects||
                    importer.animationCompression!=ModelImporterAnimationCompression.Off||
                    (file==RevisedHero&&(!importer.resampleCurves||importer.meshCompression!=ModelImporterMeshCompression.Off)))){
                    AssetDatabase.ImportAsset(file,ImportAssetOptions.ForceUpdate|ImportAssetOptions.ForceSynchronousImport);
                }
            }
            var original=AssetDatabase.LoadAssetAtPath<GameObject>(RevisedHero);
            var enemy=AssetDatabase.LoadAssetAtPath<GameObject>(Models+"Scavenger.fbx");
            if(!original||!enemy){
                EditorUtility.DisplayDialog("Survivor Field Duel","Import both FBX files from this package.","OK");
                return false;
            }
            var old=SceneManager.GetActiveScene();
            Scene scene=default;
            try {
                var mode=old.IsValid()&&!string.IsNullOrEmpty(old.path)?NewSceneMode.Additive:NewSceneMode.Single;
                scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,mode);
                SceneManager.SetActiveScene(scene);
                var app=new GameObject("Survivor Field Duel").AddComponent<DuelPreview>();
                app.hero=Spawn(original,"Survivor",out var heroRoot);
                app.foe=Spawn(enemy,"Scavenger",out var foeRoot);
                Dress(app.hero);ApplyBodyMaterial(app.foe,"Scavenger");
                app.centerSlash=ClipAt(RevisedHero,"CenterSlash");
                app.centerCombo=ClipAt(RevisedHero,"CenterSlashCombo");
                app.quiet=ClipAt(RevisedHero,"Quiet");
                app.highSlash=ClipAt(RevisedHero,"HighSlash");
                app.lowSlash=ClipAt(RevisedHero,"LowSlash");
                app.highCombo=ClipAt(RevisedHero,"HighCombo");
                app.lowCombo=ClipAt(RevisedHero,"LowCombo");
                app.foeIdle=Clip("Scavenger.fbx","Idle");
                app.foeClaw=Clip("Scavenger.fbx","ClawAttack");
                app.foeHeavy=Clip("Scavenger.fbx","HeavyAttack");
                app.foeHit=Clip("Scavenger.fbx","HitReact");
                app.foeDeath=Clip("Scavenger.fbx","Death");
                foreach(var clip in new[]{app.centerSlash,app.centerCombo,app.quiet,app.highSlash,app.highCombo,app.lowSlash,app.lowCombo}) VerifyBindings(app.hero,clip);
                foreach(var clip in new[]{app.foeIdle,app.foeClaw,app.foeHeavy,app.foeHit,app.foeDeath}) VerifyBindings(app.foe,clip);
                PoseInitial(app.hero,app.centerSlash);PoseInitial(app.foe,app.foeIdle);
                PlaceSurvivor(app.hero,heroRoot);
                FitFighter(app.foe,foeRoot,"Pelvis","Head",1.6373f,.037f,"Toe.L","Toe.R",-90,new Vector3(.78f,0,.14f));
                BoneToeYaw(foeRoot,app.foe,heroRoot.position);
                app.heroStage=heroRoot; app.foeStage=foeRoot;
                app.grip=Find(app.hero,"Grip_R");
                app.bladeTip=Find(app.hero,"BladeTip_R");
                Find(app.hero,"Edge").GetComponent<Renderer>().sharedMaterial=Solid("Machete_Edge",new Color(.38f,.4f,.42f),.60f,.39f);
                Find(app.hero,"Wrap").GetComponent<Renderer>().sharedMaterial=Solid("Machete_Wrap",new Color(.14f,.105f,.084f),.1f,.27f);
                CheckPose(app);
                SaveActor(heroRoot);
                app.foeTarget=new GameObject("Impact target").transform;
                app.foeTarget.SetParent(Find(app.foe,"Chest"),false);
                var cam=new GameObject("Camera").AddComponent<Camera>();
                cam.tag="MainCamera";cam.orthographic=true;cam.orthographicSize=1.65f;
                app.duelCamera=cam;
                app.FrameCamera();
                cam.clearFlags=CameraClearFlags.SolidColor;cam.backgroundColor=new Color(.074f,.1f,.14f);
                RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Flat;
                RenderSettings.ambientLight=new Color(.45f,.48f,.52f);
                AddLight("Warm key",new Vector3(35,-32,0),new Color(1,.83f,.68f),2.1f);
                AddLight("Cool fill",new Vector3(47,145,0),new Color(.58f,.78f,1),1.2f);
                var ground=GameObject.CreatePrimitive(PrimitiveType.Plane);
                ground.name="Arena floor";ground.transform.localScale=new Vector3(.7f,1,.6f);
                ground.GetComponent<Renderer>().sharedMaterial=Solid("Duel_Floor",new Color(.095f,.108f,.117f),.08f,.24f);
                var arc=new GameObject("Strike line").AddComponent<LineRenderer>();
                var shader=Shader.Find("Sprites/Default");
                if(!shader)throw new InvalidOperationException("Sprites/Default shader is unavailable.");
                string materials="Assets/IskazhenieSurvivor/Duel_Arc.mat";
                var mat=AssetDatabase.LoadAssetAtPath<Material>(materials);
                if(!mat){mat=new Material(shader);AssetDatabase.CreateAsset(mat,materials);}
                arc.sharedMaterial=mat;arc.positionCount=20;arc.startWidth=.027f;arc.endWidth=.012f;arc.enabled=false;
                app.arc=arc;
                if(!EditorSceneManager.SaveScene(scene,output))throw new InvalidOperationException("The duel scene could not be saved.");
                if(old.IsValid()&&old.isLoaded)EditorSceneManager.CloseScene(old,true);
                Selection.activeGameObject=app.gameObject;
                Debug.Log("Survivor Field Duel saved: "+output);
                return true;
            } catch(Exception e){
                if(scene.IsValid()&&scene.isLoaded){
                    if(old.IsValid()&&old.isLoaded){EditorSceneManager.CloseScene(scene,true);SceneManager.SetActiveScene(old);}
                    else EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
                }
                Debug.LogException(e);
                EditorUtility.DisplayDialog("Survivor Field Duel",e.Message,"OK");
                return false;
            }
        }
        static Shader DuelLit(){
            var name=UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline==null?"Standard":"Universal Render Pipeline/Lit";
            var shader=Shader.Find(name);
            if(!shader)throw new InvalidOperationException("Duel material shader unavailable: "+name);
            return shader;
        }
        const string BasePath="Assets/IskazhenieSurvivor/";
        const string StudyScene=BasePath+"Survivor_Study.unity";
        const string Standalone=BasePath+"Survivor.prefab";
        static Material Surface(string name,string tile,string rgb,float metallic,float gloss){
            var path=BasePath+name+".mat";
            var found=AssetDatabase.LoadAssetAtPath<Material>(path);
            if(found)return found;
            if(!ColorUtility.TryParseHtmlString(rgb,out var color))throw new InvalidOperationException(rgb);
            var shader=DuelLit();
            var mat=new Material(shader);
            mat.name=name;
            mat.color=color;
            mat.mainTexture=ReadMap(Models+"Maps/"+tile,false);
            if(mat.HasProperty("_BaseColor"))mat.SetColor("_BaseColor",color);
            if(mat.HasProperty("_BaseMap"))mat.SetTexture("_BaseMap",mat.mainTexture);
            if(mat.HasProperty("_Metallic"))mat.SetFloat("_Metallic",metallic);
            if(mat.HasProperty("_Smoothness"))mat.SetFloat("_Smoothness",gloss);
            if(mat.HasProperty("_Glossiness"))mat.SetFloat("_Glossiness",gloss);
            AssetDatabase.CreateAsset(mat,path);
            return mat;
        }
        static Material ResolveSlot(string name){
            switch(name){
                case "W_Coat": return Surface(name,"Twill","#615c48",0f,0.21f);
                case "W_Fold": return Surface(name,"Twill","#454437",0f,0.16f);
                case "W_Lining": return Surface(name,"Twill","#242629",0f,0.20f);
                case "W_Scarf": return Surface(name,"Twill","#514d38",0f,0.16f);
                case "W_Seam": return Surface(name,"Twill","#91836a",0f,0.21f);
                case "W_Cargo": return Surface(name,"Twill","#4e4b45",0f,0.22f);
                case "W_Patch": return Surface(name,"Twill","#6a6251",0f,0.22f);
                case "W_Pocket": return Surface(name,"Twill","#565248",0f,0.22f);
                case "W_Boot": return Surface(name,"Hide","#393435",0.02f,0.46f);
                case "W_Rubber": return Surface(name,"Hide","#242327",0f,0.22f);
                case "W_Leather": return Surface(name,"Hide","#704936",0f,0.46f);
                case "W_Mahogany": return Surface(name,"Hide","#51382c",0.01f,0.52f);
                case "W_Strap": return Surface(name,"Hide","#44342c",0f,0.35f);
                case "W_Steel": return Surface(name,"Iron","#88827a",0.65f,0.58f);
                case "W_Plate": return Surface(name,"Iron","#6f6b66",0.68f,0.62f);
                case "W_Brass": return Surface(name,"Iron","#be905e",0.67f,0.57f);
                case "W_Cord": return Surface(name,"Twill","#8a765e",0f,0.33f);
                case "W_Tab": return Surface(name,"Twill","#99402b",0f,0.28f);

                default:throw new InvalidOperationException("Unknown surface "+name);
            }
        }
        static void Dress(GameObject model){
            ApplyBodyMaterial(model,"Survivor");
            int parts=0;
            foreach(var renderer in model.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                if(renderer.name=="Survivor_Tripo"||renderer.name=="Edge"||renderer.name=="Wrap")continue;
                var mats=renderer.sharedMaterials;
                string[] expected;
                switch(renderer.name){
                    case "LacedBoots": expected=new[]{"W_Boot","W_Steel","W_Strap","W_Rubber"};break;
                    case "CargoPants": expected=new[]{"W_Cargo","W_Pocket","W_Boot","W_Patch","W_Steel","W_Fold","W_Strap","W_Mahogany"};break;
                    case "Sleeves": expected=new[]{"W_Boot","W_Steel","W_Fold","W_Strap","W_Mahogany","W_Coat","W_Brass","W_Plate","W_Tab"};break;
                    case "FieldJacket": expected=new[]{"W_Steel","W_Fold","W_Strap","W_Mahogany","W_Coat","W_Lining","W_Scarf","W_Brass"};break;
                    case "Satchel": expected=new[]{"W_Steel","W_Strap","W_Mahogany","W_Brass","W_Leather","W_Cord"};break;
                    default:throw new InvalidOperationException("Unknown mesh "+renderer.name);
                }
                if(mats.Length!=expected.Length)throw new InvalidOperationException("Material slot count changed on "+renderer.name);
                for(int i=0;i<mats.Length;i++){
                    string label=mats[i]?mats[i].name:"";
                    if(!label.StartsWith("W_",StringComparison.Ordinal))label=expected[i];
                    mats[i]=ResolveSlot(label);
                }
                renderer.sharedMaterials=mats;
                parts++;
            }
            if(parts!=5)throw new InvalidOperationException("Expected 5 clothing meshes, found "+parts);
        }
        static void SaveActor(Transform root){
            if(AssetDatabase.LoadAssetAtPath<GameObject>(Standalone))return;
            var copy=UnityEngine.Object.Instantiate(root.gameObject);
            try{
                copy.name="Survivor";
                copy.transform.position=Vector3.zero;
                copy.transform.GetChild(0).position-=new Vector3(.290f,0,.060f);
                if(!PrefabUtility.SaveAsPrefabAsset(copy,Standalone))throw new InvalidOperationException("Prefab save failed.");
            }finally{UnityEngine.Object.DestroyImmediate(copy);}
        }
        [MenuItem("Iskazhenie/Survivor/Inspect Model")]
        static void InspectModel(){
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(StudyScene)){
                if(!AssetDatabase.LoadAssetAtPath<GameObject>(Standalone)&&!AssetDatabase.LoadAssetAtPath<SceneAsset>(ReadyScene)&&!Build())return;
                var prefab=AssetDatabase.LoadAssetAtPath<GameObject>(Standalone);
                if(!prefab)throw new InvalidOperationException("Missing "+Standalone);
                var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
                var root=(GameObject)PrefabUtility.InstantiatePrefab(prefab);
                var study=new GameObject("Survivor Study").AddComponent<SurvivorStudy>();
                study.model=root.transform.GetChild(0).GetChild(0).gameObject;
                study.clips=new[]{"Quiet","HighSlash","CenterSlash","LowSlash","HighCombo","CenterSlashCombo","LowCombo"}.Select(n=>ClipAt(RevisedHero,n)).ToArray();
                study.heel=Find(study.model,"foot_r");study.hip=Find(study.model,"pelvis");
                study.hand=Find(study.model,"hand_r");
                study.shoulderL=Find(study.model,"upperarm_l");study.shoulderR=Find(study.model,"upperarm_r");
                study.gear=Find(study.model,"Satchel").GetComponent<Renderer>();
                var camera=new GameObject("Study Camera").AddComponent<Camera>();
                camera.tag="MainCamera";camera.orthographic=true;camera.orthographicSize=1.35f;
                camera.transform.position=new Vector3(0,.96f,-6f);
                camera.clearFlags=CameraClearFlags.SolidColor;
                camera.backgroundColor=new Color(.095f,.119f,.15f);
                study.orbit=camera;
                var ground=GameObject.CreatePrimitive(PrimitiveType.Plane);
                ground.name="Reference ground";
                ground.GetComponent<Renderer>().sharedMaterial=Solid("StudyFloor",new Color(.14f,.155f,.18f),.03f,.25f);
                RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Flat;
                RenderSettings.ambientLight=new Color(.4f,.445f,.51f);
                AddLight("Warm key",new Vector3(37,-38,0),new Color(1f,.88f,.76f),1.85f);
                AddLight("Rim",new Vector3(32,153,0),new Color(.53f,.76f,1f),1.65f);
                AddLight("Fill",new Vector3(45,65,0),new Color(.77f,.87f,1f),.61f);
                if(!EditorSceneManager.SaveScene(scene,StudyScene))throw new InvalidOperationException("Study save failed.");
            }else EditorSceneManager.OpenScene(StudyScene,OpenSceneMode.Single);
            EditorApplication.delayCall+=()=>{if(SceneManager.GetActiveScene().path==StudyScene)EditorApplication.isPlaying=true;};
        }

        static void ApplyBodyMaterial(GameObject actor,string label){
            var shader=DuelLit();
            string matPath="Assets/IskazhenieSurvivor/"+label+"_Body.mat";
            var mat=AssetDatabase.LoadAssetAtPath<Material>(matPath);
            if(!mat){
                mat=new Material(shader);
                var maps=Models+"Maps/"+label;
                var baseMap=ReadMap(maps+"_Base",false);
                var normal=ReadMap(maps+"_Normal",true);
                var metal=ReadMap(maps+"_MetalSmooth",true);
                mat.mainTexture=baseMap;
                mat.SetTexture("_BumpMap",normal);
                mat.SetTexture("_MetallicGlossMap",metal);
                mat.SetFloat("_Smoothness",label=="Survivor" ? .68f:1f);
                if(label=="Survivor"){
                    if(mat.HasProperty("_GlossMapScale"))mat.SetFloat("_GlossMapScale",.68f);
                    if(mat.HasProperty("_BumpScale"))mat.SetFloat("_BumpScale",.68f);
                    if(shader.name=="Standard")mat.EnableKeyword("_METALLICGLOSSMAP");
                }
                mat.EnableKeyword("_NORMALMAP");
                mat.EnableKeyword("_METALLICSPECGLOSSMAP");
                AssetDatabase.CreateAsset(mat,matPath);
            }
            bool matched=false;
            foreach(var renderer in actor.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                var shared=renderer.sharedMaterials;
                for(int i=0;i<shared.Length;i++){
                    if((shared[i]&&shared[i].name.StartsWith("tripo_material",StringComparison.OrdinalIgnoreCase))||
                      (label=="Survivor"&&renderer.name=="Survivor_Tripo")||
                      (label=="Scavenger"&&(renderer.name.Contains("Scavenger_Skin")||renderer.name.Contains("Scavenger Skin"))&&i==0)){
                        shared[i]=mat;matched=true;
                    }
                }
                renderer.sharedMaterials=shared;
            }
            if(!matched)throw new InvalidOperationException("Body material not mapped for "+label);
        }
        static Texture2D ReadMap(string path,bool linear){
            var name=Path.GetFileName(path);
            string generated="Assets/IskazhenieSurvivor/"+name+"_Decoded.asset";
            var cached=AssetDatabase.LoadAssetAtPath<Texture2D>(generated);
            if(cached)return cached;
            string bytesPath=path+".bytes";
            var info=AssetDatabase.LoadAssetAtPath<TextAsset>(bytesPath);
            byte[] data=info?info.bytes:null;
            if(data==null){
                var diskPath=Path.Combine(Directory.GetParent(Application.dataPath).FullName,bytesPath);
                if(File.Exists(diskPath))data=File.ReadAllBytes(diskPath);
            }
            if(data==null)throw new FileNotFoundException("Texture bytes missing: "+bytesPath);
            var tex=new Texture2D(2,2,TextureFormat.RGBA32,true,linear) { name=name, wrapMode=TextureWrapMode.Repeat };
            if(!ImageConversion.LoadImage(tex,data,false)){UnityEngine.Object.DestroyImmediate(tex);throw new InvalidOperationException("Cannot decode "+bytesPath);}
            AssetDatabase.CreateAsset(tex,generated);
            return tex;
        }
        static void PoseInitial(GameObject obj,AnimationClip clip){clip.SampleAnimation(obj,0);}
        static GameObject Spawn(GameObject asset,string name,out Transform root){
            var obj=(GameObject)PrefabUtility.InstantiatePrefab(asset);
            root=new GameObject(name).transform;
            obj.transform.SetParent(root,false);
            foreach(var r in obj.GetComponentsInChildren<SkinnedMeshRenderer>(true))r.updateWhenOffscreen=true;
            return obj;
        }
        static float FitFighter(GameObject obj,Transform root,string hip,string head,float markerSpan,
            float soleOffset,string leftToe,string rightToe,float yaw,Vector3 stage){
            var pelvis=Find(obj,hip);
            var skull=Find(obj,head);
            var l=Find(obj,leftToe);var r=Find(obj,rightToe);
            var spine=(skull.position-pelvis.position).normalized;
            if(Vector3.Dot(spine,Vector3.up)<.55f)
                root.rotation=Quaternion.FromToRotation(spine,Vector3.up)*root.rotation;
            root.rotation=Quaternion.Euler(0,yaw,0)*root.rotation;
            var raw=skull.position.y-(l.position.y+r.position.y)*.5f;
            if(!(raw>1e-5f))throw new InvalidOperationException(obj.name+": invalid head-to-toe span.");
            root.localScale*=markerSpan/raw;
            var feet=(l.position+r.position)*.5f;
            float minFoot=Mathf.Min(l.position.y,r.position.y)-soleOffset;
            root.position+=new Vector3(stage.x-feet.x,stage.y-minFoot,stage.z-feet.z);
            var final=skull.position.y-(l.position.y+r.position.y)*.5f;
            Debug.Log($"{obj.name}: raw marker span={raw:F6}; stage span={final:F3}; head.y={skull.position.y:F3}; feet.y={l.position.y:F3}/{r.position.y:F3}; scale={root.localScale.x:F6}.");
            return final;
        }
        static void BoneToeYaw(Transform root,GameObject actor,Vector3 target){
            var toeL=Find(actor,"Toe.L"); var toeR=Find(actor,"Toe.R");
            var footL=Find(actor,"Foot.L"); var footR=Find(actor,"Foot.R");
            var start=Vector3.ProjectOnPlane(toeL.position+toeR.position-footL.position-footR.position,Vector3.up);
            var toward=Vector3.ProjectOnPlane(target-root.position,Vector3.up);
            if(start.sqrMagnitude<.000001f||toward.sqrMagnitude<.000001f)return;
            var pivot=(toeL.position+toeR.position)*.5f;
            root.RotateAround(pivot,Vector3.up,Vector3.SignedAngle(start,toward,Vector3.up));
        }
        static Material Solid(string label,Color color,float metallic,float smoothness){
            string path="Assets/IskazhenieSurvivor/"+label+".mat";
            var mat=AssetDatabase.LoadAssetAtPath<Material>(path);
            if(!mat){
                mat=new Material(DuelLit());
                mat.color=color; if(mat.HasProperty("_Glossiness"))mat.SetFloat("_Glossiness",smoothness);mat.SetFloat("_Metallic",metallic); mat.SetFloat("_Smoothness",smoothness);
                if(label.StartsWith("Machete_") && mat.HasProperty("_Glossiness"))mat.SetFloat("_Glossiness",smoothness);
                AssetDatabase.CreateAsset(mat,path);
            }
            return mat;
        }
        // Preserve the R4 scene anchor used by BoneToeYaw and ApplyFoeStep.
        // Calibrate just the child, using the measured left/right ankle vector in metres.
        static void PlaceSurvivor(GameObject hero,Transform root){
            var align=new GameObject("Survivor axes").transform;
            align.SetParent(root,false);
            hero.transform.SetParent(align,false);
            Transform right=Find(hero,"foot_r"),left=Find(hero,"foot_l");
            var imported=Vector3.ProjectOnPlane(left.position-right.position,Vector3.up);
            var expected=new Vector3(.637f,0,.301f);
            if(imported.sqrMagnitude<1e-10f)throw new InvalidOperationException("Survivor: invalid ankle span");
            align.localScale=Vector3.one*(expected.magnitude/imported.magnitude);
            align.rotation=Quaternion.AngleAxis(Vector3.SignedAngle(imported,expected,Vector3.up),Vector3.up);
            root.position=new Vector3(-.8686f,0,.0252f);
            // Constant placement of the Survivor only. No animated translation of either stage.
            var reach=new Vector3(.290f,0,.060f);
            align.position+=root.position+reach+new Vector3(-.282f,.174f,-.193f)-right.position;
        }
        static void CheckPose(DuelPreview app){
            var foot=Find(app.hero,"foot_r");var hand=Find(app.hero,"hand_r");
            var pelvis=Find(app.hero,"pelvis");var start=foot.position;
            var offset=hand.InverseTransformPoint(app.bladeTip.position);
            float worst=0,slip=0,back=0;
            foreach(var clip in new[]{app.quiet,app.highSlash,app.centerSlash,app.lowSlash,app.highCombo,app.centerCombo,app.lowCombo}){
                float x=float.NegativeInfinity,h=x;
                for(int k=0;k<=100;k++){
                    PoseInitialAt(app.hero,clip,k*.01f);
                    worst=Mathf.Max(worst,Vector3.Distance(start,foot.position));
                    slip=Mathf.Max(slip,Vector3.Distance(hand.TransformPoint(offset),app.bladeTip.position));
                    if(k<=37 && clip!=app.quiet){
                        back=Mathf.Max(back,Mathf.Max(x-pelvis.position.x,h-hand.position.x));
                        x=pelvis.position.x;h=hand.position.x;
                    }
                }
            }
            PoseInitial(app.hero,app.centerSlash);
            string msg=$"Survivor | support {worst*1000:F2} mm, grip {slip*1000:F2} mm, reverse {back*1000:F2} mm";
            if(worst>.002f||slip>.001f||back>.002f)Debug.LogWarning(msg);else Debug.Log(msg);
        }
        static void PoseInitialAt(GameObject actor,AnimationClip clip,float phase){
            clip.SampleAnimation(actor,phase*clip.length);
        }
        static AnimationClip Clip(string file,string name){return ClipAt(Models+file,name);}
        static AnimationClip ClipAt(string asset,string name){
            var clip=AssetDatabase.LoadAllAssetsAtPath(asset).OfType<AnimationClip>().FirstOrDefault(c=>c.name==name||c.name.EndsWith("|"+name,StringComparison.Ordinal));
            if(!clip)throw new InvalidOperationException("Clip missing: "+asset+" / "+name);
            return clip;
        }
        static Transform Find(GameObject obj,string name){
            var node=obj.GetComponentsInChildren<Transform>(true).FirstOrDefault(t=>t.name==name);
            if(!node)throw new InvalidOperationException("Bone missing: "+obj.name+" / "+name);
            return node;
        }
        static void VerifyBindings(GameObject actor,AnimationClip clip){
            foreach(var b in AnimationUtility.GetCurveBindings(clip)){
                if(b.path!=""&&!actor.transform.Find(b.path))throw new InvalidOperationException("Clip cannot bind to "+actor.name+": "+clip.name+" / "+b.path);
            }
        }
        static void AddLight(string name,Vector3 rotation,Color color,float intensity){
            var light=new GameObject(name).AddComponent<Light>();
            light.type=LightType.Directional;light.transform.eulerAngles=rotation;light.color=color;light.intensity=intensity;
            if(name=="Warm key"){light.shadows=LightShadows.Soft;light.shadowBias=.018f;light.shadowNormalBias=.15f;}
        }
    }
}
