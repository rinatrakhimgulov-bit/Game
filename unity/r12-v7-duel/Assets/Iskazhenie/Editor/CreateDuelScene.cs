using System;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Iskazhenie {
    static class CreateDuelScene {
        const string Models="Assets/Iskazhenie/Models/";
        [MenuItem("Iskazhenie/Create R12 V7 Duel")]
        static void Build(){
            var original=AssetDatabase.LoadAssetAtPath<GameObject>(Models+"Survivor_Original.glb");
            var donor=AssetDatabase.LoadAssetAtPath<GameObject>(Models+"Survivor_CenterSlash.glb");
            var enemy=AssetDatabase.LoadAssetAtPath<GameObject>(Models+"Scavenger_Unity_PNG.glb");
            var blade=AssetDatabase.LoadAssetAtPath<GameObject>(Models+"Machete.glb");
            if(!original||!donor||!enemy||!blade){Debug.LogError("Import all four GLBs with glTFast first, then retry.");return;}
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            var old=SceneManager.GetActiveScene();
            var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Additive);
            SceneManager.SetActiveScene(scene);
            try {
                var app=new GameObject("R12 V7 Duel").AddComponent<DuelPreview>();
                app.hero=Spawn(original,"Survivor",new Vector3(-.72f,0,0),90);
                app.foe=Spawn(enemy,"Scavenger",new Vector3(.68f,0,.24f),-90);
                FitGround(app.hero);FitGround(app.foe);
                app.centerSlash=Clip("Survivor_CenterSlash.glb","CenterSlash");
                app.centerCombo=Clip("Survivor_CenterSlash.glb","CenterSlashCombo");
                app.foeIdle=Clip("Scavenger_Unity_PNG.glb","Idle");
                app.foeClaw=Clip("Scavenger_Unity_PNG.glb","ClawAttack");
                app.foeHeavy=Clip("Scavenger_Unity_PNG.glb","HeavyAttack");
                app.foeHit=Clip("Scavenger_Unity_PNG.glb","HitReact");
                app.foeDeath=Clip("Scavenger_Unity_PNG.glb","Death");
                foreach(var clip in new[]{app.centerSlash,app.centerCombo}) VerifyBindings(app.hero,clip);
                foreach(var clip in new[]{app.foeIdle,app.foeClaw,app.foeHeavy,app.foeHit,app.foeDeath}) VerifyBindings(app.foe,clip);
                PoseInitial(app.hero,app.centerSlash);PoseInitial(app.foe,app.foeIdle);
                var palm=Find(app.hero,"hand_r");
                app.grip=new GameObject("Grip_R").transform;
                app.grip.SetParent(palm,false);
                // Imported coordinates are an initial fit, not a Play Mode verification.
                app.grip.localPosition=new Vector3(.019f,.107f,-.017f);
                app.grip.localRotation=Quaternion.FromToRotation(Vector3.up,new Vector3(-.12f,.22f,.97f).normalized);
                var prop=Spawn(blade,"Machete",Vector3.zero,0);
                prop.transform.SetParent(app.grip,false);
                app.bladeTip=new GameObject("Blade tip").transform;
                app.bladeTip.SetParent(prop.transform,false);
                app.bladeTip.localPosition=new Vector3(0,.443f,0);
                app.foeTarget=new GameObject("Impact target").transform;
                app.foeTarget.SetParent(Find(app.foe,"Chest"),false);
                var cam=new GameObject("Camera").AddComponent<Camera>();
                cam.tag="MainCamera";cam.orthographic=true;cam.orthographicSize=1.65f;
                cam.transform.position=new Vector3(0,1.34f,-7f);cam.transform.LookAt(new Vector3(0,1.05f,0));
                cam.clearFlags=CameraClearFlags.SolidColor;cam.backgroundColor=new Color(.074f,.1f,.14f);
                RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Flat;
                RenderSettings.ambientLight=new Color(.45f,.48f,.52f);
                AddLight("Warm key",new Vector3(35,-32,0),new Color(1,.83f,.68f),2.1f);
                AddLight("Cool fill",new Vector3(47,145,0),new Color(.58f,.78f,1),1.2f);
                var ground=GameObject.CreatePrimitive(PrimitiveType.Plane);
                ground.name="Arena floor";ground.transform.localScale=new Vector3(.7f,1,.6f);
                var arc=new GameObject("Strike line").AddComponent<LineRenderer>();
                var shader=Shader.Find("Sprites/Default");
                if(!shader)throw new InvalidOperationException("Sprites/Default shader is unavailable.");
                string materials="Assets/Iskazhenie/Duel_Arc.mat";
                var mat=AssetDatabase.LoadAssetAtPath<Material>(materials);
                if(!mat){mat=new Material(shader);AssetDatabase.CreateAsset(mat,materials);}
                arc.sharedMaterial=mat;arc.positionCount=20;arc.startWidth=.027f;arc.endWidth=.012f;arc.enabled=false;
                app.arc=arc;
                var path=AssetDatabase.GenerateUniqueAssetPath("Assets/Iskazhenie/R12_V7_Duel.unity");
                if(!EditorSceneManager.SaveScene(scene,path))throw new InvalidOperationException("The duel scene could not be saved.");
                if(old.IsValid()&&old.isLoaded)EditorSceneManager.CloseScene(old,true);
                Selection.activeGameObject=app.gameObject;
                Debug.Log("Saved: "+path+". Open the scene and press Play.");
            } catch(Exception e){
                EditorSceneManager.CloseScene(scene,true);
                if(old.IsValid()&&old.isLoaded)SceneManager.SetActiveScene(old);
                Debug.LogException(e);
            }
        }
        static void PoseInitial(GameObject obj,AnimationClip clip){clip.SampleAnimation(obj,0);}
        static GameObject Spawn(GameObject asset,string name,Vector3 position,float yaw){
            var obj=(GameObject)PrefabUtility.InstantiatePrefab(asset);
            obj.name=name;
            obj.transform.SetPositionAndRotation(position,Quaternion.Euler(0,yaw,0));
            foreach(var r in obj.GetComponentsInChildren<SkinnedMeshRenderer>(true))r.updateWhenOffscreen=true;
            return obj;
        }
        static void FitGround(GameObject obj){
            var meshes=obj.GetComponentsInChildren<Renderer>(true);
            if(meshes.Length>0)obj.transform.position-=Vector3.up*meshes.Min(r=>r.bounds.min.y);
        }
        static AnimationClip Clip(string file,string name){
            var clip=AssetDatabase.LoadAllAssetsAtPath(Models+file).OfType<AnimationClip>().FirstOrDefault(c=>c.name==name);
            if(!clip)throw new InvalidOperationException("Clip missing: "+file+" / "+name);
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
