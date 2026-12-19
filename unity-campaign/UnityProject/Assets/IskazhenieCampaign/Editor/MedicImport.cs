using UnityEditor;

namespace IskazhenieCampaign.Editor {
    static class MedicVerify {
        [MenuItem("Iskazhenie/Campaign/Verify Infected Medic Import")]
        public static void Check(){
            const string asset="Assets/IskazhenieCampaign/Resources/ChapterOneMedic/Medic.fbx";
            var actor=AssetDatabase.LoadAssetAtPath<UnityEngine.GameObject>(asset);
            if(!actor)throw new System.InvalidOperationException("Medic FBX not imported.");
            var skin=actor.GetComponentInChildren<UnityEngine.SkinnedMeshRenderer>(true);
            if(!skin||!skin.sharedMesh||skin.bones.Length!=24)
                throw new System.InvalidOperationException("Medic skin/bind mismatch.");
            var row=new IskazhenieCampaign.Content.EnemyRow{nativeRig="medic_ch1"};
            if(!IskazhenieCampaign.Integration.CampaignEnemyModels.Available(row))
                throw new System.InvalidOperationException("Medic runtime route or five clips unavailable.");
            foreach(var item in AssetDatabase.LoadAllAssetsAtPath(asset))
                if(item is UnityEngine.AnimationClip clip && !clip.name.StartsWith("__",System.StringComparison.Ordinal)){
                    var binds=AnimationUtility.GetCurveBindings(clip);
                    if(binds.Length==0)throw new System.InvalidOperationException("Empty clip "+clip.name);
                    foreach(var bind in binds)
                        if(!string.IsNullOrEmpty(bind.path)&&!actor.transform.Find(bind.path))
                            throw new System.InvalidOperationException("Unbound path: "+clip.name+" / "+bind.path);
                }
            UnityEngine.Debug.Log("Infected medic: mesh, 24 bones, five clips and bindings OK.");
        }
    }

    sealed class MedicImport : AssetPostprocessor {
        const string Path = "Assets/IskazhenieCampaign/Resources/ChapterOneMedic/";
        void OnPreprocessModel(){
            if(assetPath!=Path+"Medic.fbx")return;
            var m=(ModelImporter)assetImporter;
            m.animationType=ModelImporterAnimationType.Generic;
            m.optimizeGameObjects=false;
            m.importAnimation=true;
            m.animationCompression=ModelImporterAnimationCompression.Off;
            m.importCameras=false;
            m.importLights=false;
            m.materialImportMode=ModelImporterMaterialImportMode.None;
        }
        void OnPreprocessAnimation(){
            if(assetPath!=Path+"Medic.fbx")return;
            var m=(ModelImporter)assetImporter;
            var clips=m.defaultClipAnimations;
            foreach(var c in clips){
                foreach(var name in new[]{"MedicIdle","MedicAttack","MedicHeavy","MedicHit","MedicDeath"})
                    if(c.takeName==name||c.takeName.EndsWith("|"+name,System.StringComparison.Ordinal))c.name=name;
            }
            if(clips.Length>0)m.clipAnimations=clips;
        }
        void OnPreprocessTexture(){
            if(!assetPath.StartsWith(Path,System.StringComparison.Ordinal))return;
            var t=(TextureImporter)assetImporter;
            t.maxTextureSize=2048;
            t.mipmapEnabled=true;
            t.isReadable=false;
            if(assetPath.EndsWith("MedicNormal.png",System.StringComparison.Ordinal))
                t.textureType=TextureImporterType.NormalMap;
            if(assetPath.EndsWith("MedicMetalSmooth.png",System.StringComparison.Ordinal))t.sRGBTexture=false;
        }
    }
}
