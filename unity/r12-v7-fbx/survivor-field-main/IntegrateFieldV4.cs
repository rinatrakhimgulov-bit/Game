using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using Approved=IskazhenieFieldImpactV4.FieldImpactDuel;
using Original=IskazhenieSurvivor.DuelPreview;

namespace IskazhenieFieldMain {
    static class IntegrateFieldV4 {
        const string Main="Assets/IskazhenieSurvivor/Field_Duel.unity";
        const string Root="Assets/IskazhenieFieldMain/";
        const string Backup=Root+"Field_Duel_before_V4.unity";
        static Scene OpenMain(){
            if(EditorApplication.isPlayingOrWillChangePlaymode)return default;
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Main)){
                EditorUtility.DisplayDialog("Iskazhenie","Run Survivor > Play Duel once and exit Play Mode, then retry.","OK");
                return default;
            }
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return default;
            return EditorSceneManager.OpenScene(Main,OpenSceneMode.Single);
        }
        [MenuItem("Iskazhenie/Survivor/Apply V4 to Play Duel")]
        static void Apply(){
            var scene=OpenMain(); if(!scene.IsValid())return;
            var original=scene.GetRootGameObjects().Select(g=>g.GetComponent<Original>()).FirstOrDefault(c=>c);
            if(!original||!original.hero||!original.foe||!original.duelCamera){
                EditorUtility.DisplayDialog("Iskazhenie","The regular Field Duel scene is missing its original controller or actors. No changes were saved.","OK");return;
            }
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Backup)&&!AssetDatabase.CopyAsset(Main,Backup)){
                Debug.LogError("Iskazhenie: regular scene backup failed. No changes made.");return;
            }
            var twill=AssetDatabase.LoadAssetAtPath<TextAsset>(Root+"Maps/Twill_Micro.bytes");
            var hide=AssetDatabase.LoadAssetAtPath<TextAsset>(Root+"Maps/Hide_Micro.bytes");
            var iron=AssetDatabase.LoadAssetAtPath<TextAsset>(Root+"Maps/Iron_Micro.bytes");
            if(!twill||!hide||!iron){Debug.LogError("Iskazhenie: required texture assets missing. No changes made.");return;}
            var approved=original.GetComponent<Approved>();
            if(!approved)approved=Undo.AddComponent<Approved>(original.gameObject);
            var look=original.GetComponent<FieldLook>();
            if(!look)look=Undo.AddComponent<FieldLook>(original.gameObject);
            Undo.RecordObjects(new Object[]{original,approved,look},"Integrate V4 into regular duel");
            approved.hero=original.hero;approved.foe=original.foe;
            approved.centerSlash=original.centerSlash;approved.centerCombo=original.centerCombo;
            approved.foeIdle=original.foeIdle;approved.foeClaw=original.foeClaw;approved.foeHeavy=original.foeHeavy;
            approved.foeHit=original.foeHit;approved.foeDeath=original.foeDeath;
            approved.grip=original.grip;approved.bladeTip=original.bladeTip;approved.foeTarget=original.foeTarget;
            approved.quiet=original.quiet;approved.highSlash=original.highSlash;approved.lowSlash=original.lowSlash;
            approved.highCombo=original.highCombo;approved.lowCombo=original.lowCombo;
            approved.arc=original.arc;approved.duelCamera=original.duelCamera;
            approved.heroStage=original.heroStage;approved.foeStage=original.foeStage;
            look.hero=original.hero;look.cameraToTune=original.duelCamera;
            look.warmKey=scene.GetRootGameObjects().FirstOrDefault(g=>g.name=="Warm key")?.GetComponent<Light>();
            look.coolFill=scene.GetRootGameObjects().FirstOrDefault(g=>g.name=="Cool fill")?.GetComponent<Light>();
            look.twill=twill;look.hide=hide;look.iron=iron;
            original.enabled=false;approved.enabled=true;look.enabled=true;
            EditorSceneManager.MarkSceneDirty(scene);
            if(!EditorSceneManager.SaveScene(scene,Main)){Debug.LogError("Iskazhenie: could not save the integrated scene.");return;}
            Debug.Log("Iskazhenie: regular Play Duel uses the approved V4 controller. F7 compares the visuals.");
            EditorApplication.delayCall+=()=>{if(SceneManager.GetActiveScene().path==Main)EditorApplication.isPlaying=true;};
        }

        [MenuItem("Iskazhenie/Survivor/Restore original Play Duel")]
        static void Restore(){
            var scene=OpenMain();if(!scene.IsValid())return;
            var original=scene.GetRootGameObjects().Select(g=>g.GetComponent<Original>()).FirstOrDefault(c=>c);
            if(!original)return;
            var approved=original.GetComponent<Approved>();if(approved)approved.enabled=false;
            var look=original.GetComponent<FieldLook>();if(look)look.enabled=false;
            original.enabled=true;
            EditorSceneManager.MarkSceneDirty(scene);
            if(EditorSceneManager.SaveScene(scene,Main))Debug.Log("Iskazhenie: original Play Duel controller restored.");
        }
    }
}
