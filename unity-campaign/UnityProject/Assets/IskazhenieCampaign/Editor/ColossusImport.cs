using UnityEditor;

namespace IskazhenieCampaign.Editor {
    sealed class ColossusImport : AssetPostprocessor {
        const string Root="Assets/IskazhenieCampaign/Resources/ChapterOneColossus/";
        void OnPreprocessModel(){
            if(assetPath!=Root+"Colossus.fbx")return;
            var m=(ModelImporter)assetImporter;
            m.animationType=ModelImporterAnimationType.Generic;
            m.optimizeGameObjects=false;
            m.importAnimation=true;
            m.animationCompression=ModelImporterAnimationCompression.Off;
            m.importCameras=false;m.importLights=false;
            m.importTangents=ModelImporterTangents.CalculateMikk;
            m.materialImportMode=ModelImporterMaterialImportMode.None;
        }
        void OnPreprocessAnimation(){
            if(assetPath!=Root+"Colossus.fbx")return;
            var m=(ModelImporter)assetImporter;
            var clips=m.defaultClipAnimations;
            foreach(var c in clips)foreach(var n in new[]{"ColossusIdle","ColossusAttack","ColossusHeavy","ColossusHit","ColossusDeath"})
                if(c.takeName==n||c.takeName.EndsWith("|"+n,System.StringComparison.Ordinal))c.name=n;
            if(clips.Length>0)m.clipAnimations=clips;
        }
        void OnPreprocessTexture(){
            if(assetPath!=Root+"ColossusNormal.png")return;
            var t=(TextureImporter)assetImporter;
            t.textureType=TextureImporterType.NormalMap;
            t.textureShape=TextureImporterShape.Texture2D;
            t.convertToNormalmap=false;
            t.sRGBTexture=false;
            t.maxTextureSize=2048;
            t.mipmapEnabled=true;
        }
    }
}
