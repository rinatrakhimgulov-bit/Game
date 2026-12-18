using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace IskazhenieFieldImpact {
    static class PlayFieldImpact {
        const string Original="Assets/IskazhenieSurvivor/Field_Duel.unity";
        const string Test="Assets/IskazhenieFieldImpact/Field_Impact_Test.unity";

        [MenuItem("Iskazhenie/Survivor/Play Impact Test")]
        static void Play(){
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Original)){
                EditorUtility.DisplayDialog("Impact Test","First open Iskazhenie > Survivor > Play Duel once and exit Play Mode. Then run Play Impact Test.","OK");return;
            }
            bool fresh=!AssetDatabase.LoadAssetAtPath<SceneAsset>(Test);
            if(fresh&&!AssetDatabase.CopyAsset(Original,Test)){
                Debug.LogError("Impact Test: could not create the separate scene.");return;
            }
            var scene=EditorSceneManager.OpenScene(Test,OpenSceneMode.Single);
            var replacement=scene.GetRootGameObjects().Select(g=>g.GetComponent<FieldImpactDuel>()).FirstOrDefault(c=>c);
            if(!replacement){
                var old=scene.GetRootGameObjects()
                    .Select(g=>g.GetComponent<IskazhenieSurvivor.DuelPreview>()).FirstOrDefault(c=>c);
                if(!old){Debug.LogError("Impact Test: original DuelPreview component is missing.");return;}
                replacement=old.gameObject.AddComponent<FieldImpactDuel>();
                replacement.hero=old.hero;replacement.foe=old.foe;
                replacement.centerSlash=old.centerSlash;replacement.centerCombo=old.centerCombo;
                replacement.foeIdle=old.foeIdle;replacement.foeClaw=old.foeClaw;replacement.foeHeavy=old.foeHeavy;
                replacement.foeHit=old.foeHit;replacement.foeDeath=old.foeDeath;
                replacement.grip=old.grip;replacement.bladeTip=old.bladeTip;replacement.foeTarget=old.foeTarget;
                replacement.quiet=old.quiet;replacement.highSlash=old.highSlash;replacement.lowSlash=old.lowSlash;
                replacement.highCombo=old.highCombo;replacement.lowCombo=old.lowCombo;
                replacement.arc=old.arc;replacement.duelCamera=old.duelCamera;
                replacement.heroStage=old.heroStage;replacement.foeStage=old.foeStage;
                old.enabled=false;
                EditorSceneManager.MarkSceneDirty(scene);
                if(!EditorSceneManager.SaveScene(scene,Test))return;
            }
            EditorApplication.delayCall+=()=>{if(SceneManager.GetActiveScene().path==Test)EditorApplication.isPlaying=true;};
        }
    }
}
