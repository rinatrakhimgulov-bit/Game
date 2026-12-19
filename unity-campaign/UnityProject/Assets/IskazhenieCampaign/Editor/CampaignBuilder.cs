using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using IskazhenieSurvivor;
using IskazhenieCampaign.Interface;
using IskazhenieCampaign.Integration;
using IskazhenieFieldHit;
using IskazhenieFieldMain;

namespace IskazhenieCampaign.Editor {
    public static class CampaignBuilder {
        const string Root="Assets/IskazhenieCampaign";
        const string Scenes=Root+"/Scenes";
        const string Home=Scenes+"/"+CampaignSession.HomeScene+".unity";
        const string Duel=Scenes+"/"+CampaignSession.BattleScene+".unity";
        [MenuItem("Iskazhenie/Campaign/Build and Play")]
        public static void BuildPlay(){
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            if(!Prepare())return;
            if(!RepairCampaignHome.Ensure(EditorSceneManager.OpenScene(Home,OpenSceneMode.Single)))return;
            EditorApplication.delayCall+=()=>{if(SceneManager.GetActiveScene().path==Home)EditorApplication.isPlaying=true;};
        }
        [MenuItem("Iskazhenie/Campaign/Build Scenes Only")]
        public static void BuildScenes(){
            if(!EditorApplication.isPlayingOrWillChangePlaymode&&EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())Prepare();
        }
        static bool Prepare(){
            if(!AssetDatabase.IsValidFolder(Scenes))AssetDatabase.CreateFolder(Root,"Scenes");
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Duel)){
                if(!CreateDuelScene.BuildForCampaign(Duel))return false;
            }
            var scene=EditorSceneManager.OpenScene(Duel,OpenSceneMode.Single);
            var baseline=scene.GetRootGameObjects().Select(g=>g.GetComponent<DuelPreview>()).FirstOrDefault(c=>c);
            if(!baseline){Debug.LogError("Campaign duel lacks the source Survivor Field Duel.");return false;}
            var fx=baseline.GetComponent<FieldHitDuel>();
            if(!fx)fx=baseline.gameObject.AddComponent<FieldHitDuel>();
            fx.hero=baseline.hero;fx.foe=baseline.foe;
            fx.centerSlash=baseline.centerSlash;fx.centerCombo=baseline.centerCombo;
            fx.quiet=baseline.quiet;fx.highSlash=baseline.highSlash;fx.lowSlash=baseline.lowSlash;
            fx.highCombo=baseline.highCombo;fx.lowCombo=baseline.lowCombo;
            fx.foeIdle=baseline.foeIdle;fx.foeClaw=baseline.foeClaw;fx.foeHeavy=baseline.foeHeavy;
            fx.foeHit=baseline.foeHit;fx.foeDeath=baseline.foeDeath;
            fx.grip=baseline.grip;fx.bladeTip=baseline.bladeTip;fx.foeTarget=baseline.foeTarget;
            fx.arc=baseline.arc;fx.duelCamera=baseline.duelCamera;
            fx.heroStage=baseline.heroStage;fx.foeStage=baseline.foeStage;fx.campaignScene=true;
            baseline.enabled=false;fx.enabled=true;
            if(!baseline.GetComponent<FieldLook>()){
                var look=baseline.gameObject.AddComponent<FieldLook>();look.hero=fx.hero;look.cameraToTune=fx.duelCamera;
                look.warmKey=scene.GetRootGameObjects().FirstOrDefault(x=>x.name=="Warm key")?.GetComponent<Light>();
                look.coolFill=scene.GetRootGameObjects().FirstOrDefault(x=>x.name=="Cool fill")?.GetComponent<Light>();
                var maps=AssetDatabase.FindAssets("t:TextAsset",new[]{"Assets/IskazhenieFieldMain"}).Select(AssetDatabase.GUIDToAssetPath).ToArray();
                TextAsset Find(string n){
                    string path=maps.FirstOrDefault(x=>Path.GetFileName(x).IndexOf(n,StringComparison.OrdinalIgnoreCase)>=0);
                    return path!=null?AssetDatabase.LoadAssetAtPath<TextAsset>(path):null;
                }
                look.twill=Find("twill");look.hide=Find("hide");look.iron=Find("iron");
            }
            EditorSceneManager.MarkSceneDirty(scene);
            if(!EditorSceneManager.SaveScene(scene,Duel))return false;
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Home)){
                scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
                var cam=new GameObject("Menu camera").AddComponent<Camera>();
                cam.clearFlags=CameraClearFlags.SolidColor;cam.backgroundColor=new Color(.074f,.1f,.14f);
                cam.tag="MainCamera";cam.orthographic=true;
                new GameObject("Campaign menus").AddComponent<CampaignShell>();
                if(!EditorSceneManager.SaveScene(scene,Home))return false;
            }
            var preserved=EditorBuildSettings.scenes.Where(x=>x.path!=Home&&x.path!=Duel);
            EditorBuildSettings.scenes=new[]{new EditorBuildSettingsScene(Home,true),new EditorBuildSettingsScene(Duel,true)}.Concat(preserved).ToArray();
            Debug.Log("Iskazhenie Campaign: menu and arena scenes prepared.");
            return true;
        }

        public static void BuildWindows(){
            if(!Prepare())throw new InvalidOperationException("Campaign scenes could not be prepared.");
            var folder=Environment.GetEnvironmentVariable("ISKAZHENIE_BUILD_DIR")??"Builds/Windows";
            Directory.CreateDirectory(folder);
            var options=new BuildPlayerOptions{scenes=new[]{Home,Duel},locationPathName=Path.Combine(folder,"Iskazhenie.exe"),target=BuildTarget.StandaloneWindows64,options=BuildOptions.None};
            var report=BuildPipeline.BuildPlayer(options);
            if(report.summary.result!=UnityEditor.Build.Reporting.BuildResult.Succeeded)throw new InvalidOperationException("Windows build: "+report.summary.result);
        }
    }
}
