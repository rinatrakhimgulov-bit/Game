using UnityEditor;

namespace IskazhenieSurvivor {
    sealed class FbxDuelImport : AssetPostprocessor {
        void OnPreprocessModel(){
            if(!assetPath.StartsWith("Assets/IskazhenieSurvivor/Models/")||!assetPath.EndsWith(".fbx"))return;
            var model=(ModelImporter)assetImporter;

            model.animationType=ModelImporterAnimationType.Generic;
            model.optimizeGameObjects=false;
            model.importAnimation=true;
            if(assetPath.EndsWith("/Survivor_Field.fbx")){
                model.resampleCurves=true;
                model.meshCompression=ModelImporterMeshCompression.Off;
                model.importBlendShapes=false;
                model.materialImportMode=ModelImporterMaterialImportMode.ImportStandard;
                model.materialName=ModelImporterMaterialName.BasedOnMaterialName;
                model.materialLocation=ModelImporterMaterialLocation.InPrefab;
            }
            model.animationCompression=ModelImporterAnimationCompression.Off;
        }
    }
}
