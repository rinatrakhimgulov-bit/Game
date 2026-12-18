using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using Approved=IskazhenieFieldImpactV4.FieldImpactDuel;
using Original=IskazhenieSurvivor.DuelPreview;

namespace IskazhenieFieldHit {
    static class InstallFieldHit {
        const string Main="Assets/IskazhenieSurvivor/Field_Duel.unity";
        const string Backup="Assets/IskazhenieFieldHit/Field_Duel_before_Hit_FX.unity";
        static Scene OpenMain(){
            if(EditorApplication.isPlayingOrWillChangePlaymode)return default;
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Main)){
                EditorUtility.DisplayDialog("Hit effects","Run Iskazhenie > Survivor > Play Duel once and exit Play Mode.","OK");
                return default;
            }
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return default;
            return EditorSceneManager.OpenScene(Main,OpenSceneMode.Single);
        }
        [MenuItem("Iskazhenie/Survivor/Apply Hit FX to Play Duel")]
        static void Install(){
            var scene=OpenMain(); if(!scene.IsValid())return;
            var old=scene.GetRootGameObjects().Select(g=>g.GetComponent<Original>()).FirstOrDefault(c=>c);
            if(!old||!old.hero||!old.foe||!old.arc||!old.duelCamera||!old.foeStage||!old.bladeTip){
                Debug.LogError("Hit effects require the original Survivor Field Duel with its actors and blade marker. Nothing saved.");
                return;
            }
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Backup)&&!AssetDatabase.CopyAsset(Main,Backup)){
                Debug.LogError("Hit effects: backup failed; nothing changed.");return;
            }
            var v4=old.GetComponent<Approved>();
            if(!v4){v4=Undo.AddComponent<Approved>(old.gameObject);Copy(old,v4);}
            var fx=old.GetComponent<FieldHitDuel>();
            if(!fx)fx=Undo.AddComponent<FieldHitDuel>(old.gameObject);
            Undo.RecordObjects(new Object[]{old,v4,fx},"Integrate hit effects");
            Copy(v4,fx);
            old.enabled=false;v4.enabled=false;fx.enabled=true;
            EditorSceneManager.MarkSceneDirty(scene);
            if(!EditorSceneManager.SaveScene(scene,Main)){Debug.LogError("Hit effects: could not save the regular duel.");return;}
            EditorApplication.delayCall+=()=>{if(SceneManager.GetActiveScene().path==Main)EditorApplication.isPlaying=true;};
        }
        static void Copy(Original a,Approved b){
            b.hero=a.hero;b.foe=a.foe;b.centerSlash=a.centerSlash;b.centerCombo=a.centerCombo;
            b.foeIdle=a.foeIdle;b.foeClaw=a.foeClaw;b.foeHeavy=a.foeHeavy;b.foeHit=a.foeHit;b.foeDeath=a.foeDeath;
            b.grip=a.grip;b.bladeTip=a.bladeTip;b.foeTarget=a.foeTarget;
            b.quiet=a.quiet;b.highSlash=a.highSlash;b.lowSlash=a.lowSlash;b.highCombo=a.highCombo;b.lowCombo=a.lowCombo;
            b.arc=a.arc;b.duelCamera=a.duelCamera;b.heroStage=a.heroStage;b.foeStage=a.foeStage;
        }
        static void Copy(Approved a,FieldHitDuel b){
            b.hero=a.hero;b.foe=a.foe;b.centerSlash=a.centerSlash;b.centerCombo=a.centerCombo;
            b.foeIdle=a.foeIdle;b.foeClaw=a.foeClaw;b.foeHeavy=a.foeHeavy;b.foeHit=a.foeHit;b.foeDeath=a.foeDeath;
            b.grip=a.grip;b.bladeTip=a.bladeTip;b.foeTarget=a.foeTarget;
            b.quiet=a.quiet;b.highSlash=a.highSlash;b.lowSlash=a.lowSlash;b.highCombo=a.highCombo;b.lowCombo=a.lowCombo;
            b.arc=a.arc;b.duelCamera=a.duelCamera;b.heroStage=a.heroStage;b.foeStage=a.foeStage;
        }
        [MenuItem("Iskazhenie/Survivor/Restore V4 without Hit FX")]
        static void Restore(){
            var scene=OpenMain(); if(!scene.IsValid())return;
            var fx=scene.GetRootGameObjects().Select(g=>g.GetComponent<FieldHitDuel>()).FirstOrDefault(c=>c);
            if(!fx)return;
            var v4=fx.GetComponent<Approved>();
            if(!v4)return;
            Undo.RecordObjects(new Object[]{fx,v4},"Restore V4");
            fx.enabled=false;
            v4.enabled=true;
            EditorSceneManager.MarkSceneDirty(scene);
            EditorSceneManager.SaveScene(scene,Main);
        }
    }
}
