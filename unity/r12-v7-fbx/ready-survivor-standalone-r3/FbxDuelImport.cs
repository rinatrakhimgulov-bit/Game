using UnityEditor;

namespace IskazhenieReadyDuel {
    sealed class FbxDuelImport : AssetPostprocessor {
        void OnPreprocessModel(){
            if(!assetPath.StartsWith("Assets/IskazhenieReadyDuel/Models/")||!assetPath.EndsWith(".fbx"))return;
            var model=(ModelImporter)assetImporter;
            if(assetPath.EndsWith("/Machete.fbx"))return;
            model.animationType=ModelImporterAnimationType.Generic;
            model.optimizeGameObjects=false;
            model.importAnimation=true;
            model.animationCompression=ModelImporterAnimationCompression.Off;
        }
        void OnPreprocessTexture(){
            if(!assetPath.StartsWith("Assets/IskazhenieReadyDuel/Models/Maps/"))return;
            var tex=(TextureImporter)assetImporter;
            tex.maxTextureSize=4096;
            if(assetPath.EndsWith("_Normal.png"))tex.textureType=TextureImporterType.NormalMap;
            if(assetPath.EndsWith("_MetalSmooth.png")){tex.sRGBTexture=false;tex.alphaSource=TextureImporterAlphaSource.FromInput;}
        }
    }
}
