using System;
using System.Linq;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace IskazhenieReadyDuelR4 {
    static class CreateDuelScene {
        const string Models="Assets/IskazhenieReadyDuel/Models/";
        const string RevisedHero="Assets/IskazhenieReadyDuelR4/Models/Survivor_R4.fbx";
        const string ReadyScene="Assets/IskazhenieReadyDuelR4/Ready_Survivor_Duel_R4.unity";
        [MenuItem("Iskazhenie/Play Ready Survivor Duel R4")]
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
        static bool Build(){
            var original=AssetDatabase.LoadAssetAtPath<GameObject>(RevisedHero);
            var enemy=AssetDatabase.LoadAssetAtPath<GameObject>(Models+"Scavenger.fbx");
            var blade=AssetDatabase.LoadAssetAtPath<GameObject>(Models+"Machete.fbx");
            if(!original||!enemy||!blade){
                EditorUtility.DisplayDialog("Ready Survivor Duel R4","A model from the R3 package is missing. Import the whole R3 package first.","OK");
                return false;
            }
            var old=SceneManager.GetActiveScene();
            Scene scene=default;
            try {
                var mode=old.IsValid()&&!string.IsNullOrEmpty(old.path)?NewSceneMode.Additive:NewSceneMode.Single;
                scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,mode);
                SceneManager.SetActiveScene(scene);
                var app=new GameObject("Ready Survivor Duel R4").AddComponent<DuelPreview>();
                app.hero=Spawn(original,"Survivor",out var heroRoot);
                app.foe=Spawn(enemy,"Scavenger",out var foeRoot);
                ApplyBodyMaterial(app.hero,"Survivor");ApplyBodyMaterial(app.foe,"Scavenger");
                app.centerSlash=ClipAt(RevisedHero,"CenterSlash");
                app.centerCombo=ClipAt(RevisedHero,"CenterSlashCombo");
                app.foeIdle=Clip("Scavenger.fbx","Idle");
                app.foeClaw=Clip("Scavenger.fbx","ClawAttack");
                app.foeHeavy=Clip("Scavenger.fbx","HeavyAttack");
                app.foeHit=Clip("Scavenger.fbx","HitReact");
                app.foeDeath=Clip("Scavenger.fbx","Death");
                foreach(var clip in new[]{app.centerSlash,app.centerCombo}) VerifyBindings(app.hero,clip);
                foreach(var clip in new[]{app.foeIdle,app.foeClaw,app.foeHeavy,app.foeHit,app.foeDeath}) VerifyBindings(app.foe,clip);
                PoseInitial(app.hero,app.centerSlash);PoseInitial(app.foe,app.foeIdle);
                var h=FitFighter(app.hero,heroRoot,"pelvis","head",1.4081f,.0621f,"ball_l","ball_r",90,new Vector3(-.78f,0,0));
                var f=FitFighter(app.foe,foeRoot,"Pelvis","Head",1.6373f,.037f,"Toe.L","Toe.R",-90,new Vector3(.78f,0,.14f));
                BoneToeYaw(foeRoot,app.foe,heroRoot.position);
                app.heroStage=heroRoot; app.foeStage=foeRoot;
                app.heroSpine=Find(app.hero,"spine_01");
                app.heroChest=Find(app.hero,"spine_03");
                app.heroNeck=Find(app.hero,"head");
                app.leftElbow=Find(app.hero,"lowerarm_l");
                app.leftHand=Find(app.hero,"hand_l");
                var palm=Find(app.hero,"hand_r");
                app.grip=new GameObject("Grip_R").transform;
                app.grip.SetParent(palm,false);
                // Imported coordinates are an initial fit, not a Play Mode verification.
                var middle=Find(app.hero,"middle_01_r");
                var index=Find(app.hero,"index_01_r");
                app.grip.position=Vector3.Lerp(palm.position,(middle.position+index.position)*.5f,.88f);
                var dir=(foeRoot.position-heroRoot.position).normalized-Vector3.up*.68f;
                app.grip.rotation=Quaternion.FromToRotation(Vector3.up,dir.normalized);
                var prop=Spawn(blade,"Machete",out var weaponRoot);
                var wrap=Find(prop,"Wrap").GetComponentInChildren<MeshRenderer>();
                var edge=Find(prop,"Edge").GetComponentInChildren<MeshRenderer>();
                if(!wrap||!edge)throw new InvalidOperationException("Missing blade or wrap mesh.");
                var axis=(edge.bounds.center-wrap.bounds.center).normalized;
                prop.transform.rotation=Quaternion.FromToRotation(axis,Vector3.up)*prop.transform.rotation;
                var w=wrap.bounds; var e=edge.bounds;
                var length=e.max.y-w.min.y;
                if(!(length>1e-5f))throw new InvalidOperationException("FBX blade has invalid length.");
                float factor=.537f/length;
                var center=w.center;
                prop.transform.position-=center;
                var tip=weaponRoot.InverseTransformPoint(new Vector3(e.center.x,e.max.y,e.center.z)-center);
                prop.transform.localPosition*=factor;
                prop.transform.localScale*=factor;
                app.weapon=weaponRoot;
                app.bladeTip=new GameObject("Blade tip").transform;
                app.bladeTip.SetParent(weaponRoot,false);
                app.bladeTip.localPosition=tip*factor;
                weaponRoot.SetPositionAndRotation(app.grip.position,app.grip.rotation);
                ApplyWeaponMaterial(wrap,"Machete_Wrap",new Color(.14f,.105f,.084f),.1f,.27f);
                ApplyWeaponMaterial(edge,"Machete_Edge",new Color(.34f,.37f,.4f),.65f,.4f);
                Debug.Log($"Duel FBX marker spans: hero {h:F2} m, foe {f:F2} m, weapon {length*factor:F3} m.");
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
                string materials="Assets/IskazhenieReadyDuelR4/Duel_Arc.mat";
                var mat=AssetDatabase.LoadAssetAtPath<Material>(materials);
                if(!mat){mat=new Material(shader);AssetDatabase.CreateAsset(mat,materials);}
                arc.sharedMaterial=mat;arc.positionCount=20;arc.startWidth=.027f;arc.endWidth=.012f;arc.enabled=false;
                app.arc=arc;
                if(!EditorSceneManager.SaveScene(scene,ReadyScene))throw new InvalidOperationException("The duel scene could not be saved.");
                if(old.IsValid()&&old.isLoaded)EditorSceneManager.CloseScene(old,true);
                Selection.activeGameObject=app.gameObject;
                Debug.Log("Ready Survivor Duel R4 saved: "+ReadyScene);
                return true;
            } catch(Exception e){
                if(scene.IsValid()&&scene.isLoaded){
                    if(old.IsValid()&&old.isLoaded){EditorSceneManager.CloseScene(scene,true);SceneManager.SetActiveScene(old);}
                    else EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
                }
                Debug.LogException(e);
                EditorUtility.DisplayDialog("Ready Survivor Duel R4",e.Message,"OK");
                return false;
            }
        }
        static Shader DuelLit(){
            var name=UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline==null?"Standard":"Universal Render Pipeline/Lit";
            var shader=Shader.Find(name);
            if(!shader)throw new InvalidOperationException("Duel material shader unavailable: "+name);
            return shader;
        }
        static void ApplyBodyMaterial(GameObject actor,string label){
            var shader=DuelLit();
            string matPath="Assets/IskazhenieReadyDuelR4/"+label+"_Body.mat";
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
                mat.SetFloat("_Smoothness",1);
                mat.EnableKeyword("_NORMALMAP");
                mat.EnableKeyword("_METALLICSPECGLOSSMAP");
                AssetDatabase.CreateAsset(mat,matPath);
            }
            bool matched=false;
            foreach(var renderer in actor.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                var shared=renderer.sharedMaterials;
                for(int i=0;i<shared.Length;i++){
                    if((shared[i]&&shared[i].name.StartsWith("tripo_material",StringComparison.OrdinalIgnoreCase))||
                      (label=="Survivor"&&shared.Length==1)||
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
            string generated="Assets/IskazhenieReadyDuelR4/"+name+"_Decoded.asset";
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
            string path="Assets/IskazhenieReadyDuelR4/"+label+".mat";
            var mat=AssetDatabase.LoadAssetAtPath<Material>(path);
            if(!mat){
                mat=new Material(DuelLit());
                mat.color=color; mat.SetFloat("_Metallic",metallic); mat.SetFloat("_Smoothness",smoothness);
                AssetDatabase.CreateAsset(mat,path);
            }
            return mat;
        }
        static void ApplyWeaponMaterial(Renderer renderer,string label,Color color,float metallic,float smoothness){
            string path="Assets/IskazhenieReadyDuelR4/"+label+".mat";
            var mat=AssetDatabase.LoadAssetAtPath<Material>(path);
            if(!mat){
                mat=new Material(DuelLit());
                mat.color=color; mat.SetFloat("_Metallic",metallic); mat.SetFloat("_Smoothness",smoothness);
                AssetDatabase.CreateAsset(mat,path);
            }
            renderer.sharedMaterial=mat;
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
        }
    }
}
