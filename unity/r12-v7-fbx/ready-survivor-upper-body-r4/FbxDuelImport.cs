using UnityEditor;

namespace IskazhenieReadyDuelR4 {
    sealed class FbxDuelImport : AssetPostprocessor {
        void OnPreprocessModel(){
            if(!assetPath.StartsWith("Assets/IskazhenieReadyDuelR4/Models/")||!assetPath.EndsWith(".fbx"))return;
            var model=(ModelImporter)assetImporter;
            if(assetPath.EndsWith("/Machete.fbx"))return;
            model.animationType=ModelImporterAnimationType.Generic;
            model.optimizeGameObjects=false;
            model.importAnimation=true;
            model.animationCompression=ModelImporterAnimationCompression.Off;
        }
    }
}
