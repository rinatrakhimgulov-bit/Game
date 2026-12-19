using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using IskazhenieCampaign.Interface;

namespace IskazhenieCampaign.Editor {
    public static class RepairCampaignHome {
        const string Home = "Assets/IskazhenieCampaign/Scenes/IskazhenieCampaign.unity";
        [MenuItem("Iskazhenie/Campaign/Repair Existing Main Menu")]
        public static void Repair(){
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            Scene scene=SceneManager.GetActiveScene();
            if(scene.path!=Home){
                if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Home)){
                    Debug.LogError("Campaign menu scene not found. Use Apply Approved Center and Play to create it.");
                    return;
                }
                if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
                scene=EditorSceneManager.OpenScene(Home,OpenSceneMode.Single);
            }
            Ensure(scene);
        }
        public static bool Ensure(Scene scene){
            if(!scene.IsValid()||!scene.isLoaded||scene.path!=Home)return false;
            var objects=scene.GetRootGameObjects().Where(x=>x.name=="Campaign menus").ToArray();
            if(objects.Length!=1){
                Debug.LogError("Expected one Campaign menus object. Menu was not changed.");
                return false;
            }
            var holder=objects[0];
            var shell=holder.GetComponent<CampaignShell>();
            if(shell&&shell.enabled&&holder.activeSelf)return true;
            if(!shell)shell=Undo.AddComponent<CampaignShell>(holder);
            if(!shell){Debug.LogError("Campaign Shell component could not be linked.");return false;}
            if(!shell.enabled){Undo.RecordObject(shell,"Enable Campaign Shell");shell.enabled=true;}
            if(!holder.activeSelf){Undo.RecordObject(holder,"Enable Campaign menu holder");holder.SetActive(true);}
            EditorSceneManager.MarkSceneDirty(scene);
            if(!EditorSceneManager.SaveScene(scene,Home)){
                Debug.LogError("Campaign Shell was restored but the menu scene could not be saved.");
                return false;
            }
            Debug.Log("Campaign Shell linked to Campaign menus. Arena and player save unchanged by menu repair.");
            return true;
        }
    }
}
