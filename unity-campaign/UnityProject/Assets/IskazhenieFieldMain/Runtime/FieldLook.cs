using System;
using System.Collections.Generic;
using System.Reflection;
using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace IskazhenieFieldMain {
    // Appearance only: the accepted V4 controller continues to own animation and gameplay.
    public sealed class FieldLook : MonoBehaviour {
        public GameObject hero;
        public Camera cameraToTune;
        public Light warmKey, coolFill;
        public TextAsset twill, hide, iron;
        readonly List<Renderer> renderers=new List<Renderer>();
        readonly List<Material[]> original=new List<Material[]>(), tuned=new List<Material[]>();
        readonly Dictionary<Material,Material> copies=new Dictionary<Material,Material>();
        readonly Dictionary<Texture2D,Texture2D> textureCopies=new Dictionary<Texture2D,Texture2D>();
        Texture2D twillMap, hideMap, ironMap;
        float warmBase, coolBase;
        Quaternion warmRot;
        Color ambient;
        Component cameraData;
        PropertyInfo aa, aaQuality;
        object aaBase, aaQualityBase;
        bool originalDynamic, ready, on;

        void Start(){
            if(!hero)return;
            ambient=RenderSettings.ambientLight;
            if(warmKey){warmBase=warmKey.intensity;warmRot=warmKey.transform.rotation;}
            if(coolFill)coolBase=coolFill.intensity;
            if(cameraToTune){
                originalDynamic=cameraToTune.allowDynamicResolution;
                foreach(var c in cameraToTune.GetComponents<Component>()){
                    if(!c||c.GetType().FullName!="UnityEngine.Rendering.Universal.UniversalAdditionalCameraData")continue;
                    cameraData=c;
                    aa=c.GetType().GetProperty("antialiasing");
                    aaQuality=c.GetType().GetProperty("antialiasingQuality");
                    aaBase=aa?.GetValue(c);aaQualityBase=aaQuality?.GetValue(c);
                    break;
                }
            }
            twillMap=Decode(twill);hideMap=Decode(hide);ironMap=Decode(iron);
            foreach(var r in hero.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                var baseSet=r.sharedMaterials;
                var detailSet=(Material[])baseSet.Clone();
                bool changed=false;
                for(int i=0;i<baseSet.Length;i++){
                    if(!baseSet[i]||!baseSet[i].name.StartsWith("W_",StringComparison.Ordinal))continue;
                    var m=Detail(baseSet[i]);
                    if(m!=baseSet[i]){detailSet[i]=m;changed=true;}
                }
                if(changed){renderers.Add(r);original.Add(baseSet);tuned.Add(detailSet);}
            }
            ready=true;Apply(true);
            Debug.Log("Iskazhenie V4 visuals enabled. F7: compare material/light detail, same animation.");
        }
        void Update(){
#if ENABLE_INPUT_SYSTEM
            if(Keyboard.current!=null&&Keyboard.current.f7Key.wasPressedThisFrame)Apply(!on);
#elif ENABLE_LEGACY_INPUT_MANAGER
            if(Input.GetKeyDown(KeyCode.F7))Apply(!on);
#endif
        }
        void Apply(bool enabled){
            if(!ready)return;
            on=enabled;
            for(int i=0;i<renderers.Count;i++)if(renderers[i])renderers[i].sharedMaterials=on?tuned[i]:original[i];
            RenderSettings.ambientLight=on?Color.Lerp(ambient,new Color(.49f,.50f,.53f),.34f):ambient;
            if(warmKey){warmKey.intensity=on?warmBase*.88f:warmBase;warmKey.transform.rotation=on?Quaternion.AngleAxis(-9f,Vector3.up)*warmRot:warmRot;}
            if(coolFill)coolFill.intensity=on?coolBase*.90f:coolBase;
            if(cameraToTune)cameraToTune.allowDynamicResolution=on?false:originalDynamic;
            if(cameraData){
                SetEnum(aa,cameraData,"SubpixelMorphologicalAntiAliasing",aaBase,on);
                SetEnum(aaQuality,cameraData,"High",aaQualityBase,on);
            }
        }
        static void SetEnum(PropertyInfo p,Component c,string option,object old,bool enable){
            if(p==null||!p.CanWrite||!p.PropertyType.IsEnum)return;
            if(enable&&!Enum.IsDefined(p.PropertyType,option))return;
            try {p.SetValue(c,enable?Enum.Parse(p.PropertyType,option):old);}
            catch(Exception e){Debug.LogWarning("Optional AA not applied: "+e.Message);}
        }
        static Texture2D Decode(TextAsset input){
            if(!input)return null;
            // Tangent normals encoded as linear RGBA, alpha is 1.
            var t=new Texture2D(2,2,TextureFormat.RGBA32,true,true);
            if(!ImageConversion.LoadImage(t,input.bytes,true)){Destroy(t);return null;}
            t.name=input.name;t.wrapMode=TextureWrapMode.Repeat;t.filterMode=FilterMode.Trilinear;t.anisoLevel=4;
            return t;
        }
        Material Detail(Material src){
            if(copies.TryGetValue(src,out var readyMat))return readyMat;
            string n=src.name;
            bool metal=n=="W_Steel"||n=="W_Plate"||n=="W_Brass";
            bool leather=n=="W_Leather"||n=="W_Mahogany"||n=="W_Boot"||n=="W_Strap"||n=="W_Rubber";
            var normal=metal?ironMap:leather?hideMap:twillMap;
            if(!normal||!src.HasProperty("_BumpMap"))return src;
            var m=new Material(src){name=n+" / Detail"};
            string baseProperty=m.HasProperty("_BaseMap")?"_BaseMap":"_MainTex";
            if(m.HasProperty(baseProperty)){
                if(m.GetTexture(baseProperty) is Texture2D tex&&tex.width<=1024&&tex.height<=1024){
                    if(!textureCopies.TryGetValue(tex,out var copy)){
                        copy=Instantiate(tex);copy.filterMode=FilterMode.Trilinear;copy.anisoLevel=4;
                        textureCopies.Add(tex,copy);
                    }
                    m.SetTexture(baseProperty,copy);
                }
                m.SetTextureScale("_BumpMap",m.GetTextureScale(baseProperty));
                m.SetTextureOffset("_BumpMap",m.GetTextureOffset(baseProperty));
            }
            m.SetTexture("_BumpMap",normal);m.EnableKeyword("_NORMALMAP");
            if(m.HasProperty("_BumpScale"))m.SetFloat("_BumpScale",metal?.34f:leather?.47f:.62f);
            string gloss=m.HasProperty("_Smoothness")?"_Smoothness":"_Glossiness";
            if(m.HasProperty(gloss))m.SetFloat(gloss,Mathf.Max(.08f,m.GetFloat(gloss)-(metal?.11f:leather?.065f:.025f)));
            copies.Add(src,m);return m;
        }
        void OnDisable(){Apply(false);}
        void OnDestroy(){
            foreach(var pair in copies)if(pair.Value)Destroy(pair.Value);
            foreach(var pair in textureCopies)if(pair.Value)Destroy(pair.Value);
            if(twillMap)Destroy(twillMap);if(hideMap)Destroy(hideMap);if(ironMap)Destroy(ironMap);
        }
    }
}
