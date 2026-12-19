using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace IskazhenieTools {
    internal static class IskazhenieQuickStart {
        const string Home="Assets/IskazhenieCampaign/Scenes/IskazhenieCampaign.unity";
        const string Arena="Assets/IskazhenieCampaign/Scenes/IskazhenieCampaignBattle.unity";
        const string Shell="Assets/IskazhenieCampaign/Interface/CampaignShell.cs";
        const string Build="Iskazhenie/Campaign/Apply Approved Center and Play";

        [MenuItem("Iskazhenie/Запустить игру",false,0)]
        public static void StartGame(){
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            var script=AssetDatabase.LoadAssetAtPath<MonoScript>(Shell);
            var controller=script?script.GetClass():null;
            if(controller==null||!typeof(MonoBehaviour).IsAssignableFrom(controller)){
                Debug.LogError("Искажение: CampaignShell.cs не импортирован или не скомпилирован.");
                return;
            }
            var home=AssetDatabase.LoadAssetAtPath<SceneAsset>(Home);
            var arena=AssetDatabase.LoadAssetAtPath<SceneAsset>(Arena);
            if(!home||!arena){
                if(!EditorApplication.ExecuteMenuItem(Build))
                    Debug.LogError("Искажение: сцены ещё не созданы, а команда сборки кампании недоступна.");
                return;
            }
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            var scene=EditorSceneManager.OpenScene(Home,OpenSceneMode.Single);
            var holders=scene.GetRootGameObjects().Where(x=>x.name=="Campaign menus").ToArray();
            if(holders.Length!=1){
                Debug.LogError("Искажение: не найден единственный объект Campaign menus. Сцена не изменена.");
                return;
            }
            var holder=holders[0];
            var component=holder.GetComponent(controller) as Behaviour;
            bool changed=false;
            if(!component){
                component=Undo.AddComponent(holder,controller) as Behaviour;
                if(!component){Debug.LogError("Искажение: не удалось добавить Campaign Shell.");return;}
                changed=true;
            }
            if(!holder.activeSelf){Undo.RecordObject(holder,"Enable campaign menu");holder.SetActive(true);changed=true;}
            if(!component.enabled){Undo.RecordObject(component,"Enable campaign shell");component.enabled=true;changed=true;}
            if(changed){
                EditorSceneManager.MarkSceneDirty(scene);
                if(!EditorSceneManager.SaveScene(scene,Home)){
                    Debug.LogError("Искажение: не удалось сохранить восстановленную сцену меню.");
                    return;
                }
            }

            // Do not change any other scene's setting or order.
            var entries=EditorBuildSettings.scenes.ToList();
            bool buildChanged=false;
            foreach(string path in new[]{Home,Arena}){
                int index=entries.FindIndex(x=>x.path==path);
                if(index<0){entries.Add(new EditorBuildSettingsScene(path,true));buildChanged=true;}
                else if(!entries[index].enabled){entries[index]=new EditorBuildSettingsScene(path,true);buildChanged=true;}
            }
            if(buildChanged)EditorBuildSettings.scenes=entries.ToArray();
            EditorSceneManager.playModeStartScene=home;
            EditorApplication.delayCall+=()=>{
                if(!EditorApplication.isPlayingOrWillChangePlaymode && SceneManager.GetActiveScene().path==Home)
                    EditorApplication.isPlaying=true;
            };
        }
    }
}
