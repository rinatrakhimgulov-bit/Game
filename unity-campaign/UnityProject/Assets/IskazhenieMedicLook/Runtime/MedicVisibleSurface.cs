using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.SceneManagement;

namespace Iskazhenie.MedicLook {
    // Opt-in asset for the existing Infected Medic; no dependency on or edits to campaign scripts.
    public sealed class MedicVisibleSurface : MonoBehaviour {
        const string Arena="IskazhenieCampaignBattle";
        const string Resource="MedicLookPatch/";
        Texture2D colorMap;
        Material surface;
        int remaining=180;
        bool bound;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        static void Register(){
            SceneManager.sceneLoaded-=OnSceneLoaded;
            SceneManager.sceneLoaded+=OnSceneLoaded;
        }

        static void OnSceneLoaded(Scene scene,LoadSceneMode mode){
            if(scene.name!=Arena)return;
            var watcher=new GameObject("MedicLook - material binding");
            SceneManager.MoveGameObjectToScene(watcher,scene);
            watcher.AddComponent<MedicVisibleSurface>();
        }

        void LateUpdate(){
            if(bound||remaining--<=0)return;
            foreach(var root in gameObject.scene.GetRootGameObjects()){
                foreach(var renderer in root.GetComponentsInChildren<SkinnedMeshRenderer>(false)){
                    if(!renderer||!renderer.sharedMesh||!IsMedic(renderer.transform))continue;
                    if(!renderer.sharedMesh.HasVertexAttribute(VertexAttribute.TexCoord0)){
                        Debug.LogError("MedicLook: imported Medic mesh has no UV0. No material applied.",renderer);
                        bound=true;return;
                    }
                    if(!surface&&!Prepare()){bound=true;return;}
                    var previous=renderer.sharedMaterial;
                    var slots=renderer.sharedMaterials;
                    if(slots.Length==0)slots=new Material[1];
                    for(int i=0;i<slots.Length;i++)slots[i]=surface;
                    renderer.SetPropertyBlock(null);
                    renderer.sharedMaterials=slots;
                    for(int i=0;i<slots.Length;i++)renderer.SetPropertyBlock(null,i);
                    bound=true;
                    Debug.Log($"MedicLook: {colorMap.width}x{colorMap.height} albedo, UV0 present, {surface.shader.name}; previous: {(previous?previous.name:"none")}.",renderer);
                }
            }
        }

        static bool IsMedic(Transform mesh){
            for(var p=mesh;p;p=p.parent)
                if(p.name=="Infected Medic")return true;
            return false;
        }

        bool Prepare(){
            var source=Resources.Load<TextAsset>(Resource+"MedicColor");
            if(!source){
                Debug.LogError("MedicLook: MedicColor missing. Reimport the complete material asset.");
                return false;
            }
            colorMap=new Texture2D(2,2,TextureFormat.RGBA32,true,false){name="MedicLook 2K",filterMode=FilterMode.Trilinear,anisoLevel=4};
            if(!ImageConversion.LoadImage(colorMap,source.bytes,true)){
                Debug.LogError("MedicLook: color bytes could not be decoded.");
                return false;
            }
            var shader=Resources.Load<Shader>(Resource+"MedicColorShader");
            if(!shader||!shader.isSupported)shader=Shader.Find("Unlit/Texture");
            if(!shader||!shader.isSupported){
                Debug.LogError("MedicLook: no supported color shader.");
                return false;
            }
            surface=new Material(shader){name="MedicLook - explicit color"};
            if(surface.HasProperty("_MedicAlbedo"))surface.SetTexture("_MedicAlbedo",colorMap);
            else surface.SetTexture("_MainTex",colorMap);
            return true;
        }

        void OnDestroy(){
            if(surface)Destroy(surface);
            if(colorMap)Destroy(colorMap);
        }
    }
}
