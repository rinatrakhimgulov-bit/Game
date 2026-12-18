using System;
using System.Collections.Generic;
using Unity.Collections;
using UnityEngine;
using UnityEditor;

namespace IskazhenieSurvivor {
    sealed class FbxDuelImport : AssetPostprocessor {
        public override uint GetVersion(){return 3;}

        void OnPostprocessModel(GameObject root){
            if(assetPath!="Assets/IskazhenieSurvivor/Models/Survivor_Field.fbx")return;
            var skins=root.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            var pants=Array.Find(skins,r=>r.name=="CargoPants");
            var coat=Array.Find(skins,r=>r.name=="FieldJacket");
            if(!pants||!coat||!pants.sharedMesh||!coat.sharedMesh){
                Debug.LogWarning("Survivor hip fit: expected clothing renderers are missing.",root);
                return;
            }
            var referenceBones=pants.bones;
            var referenceBind=pants.sharedMesh.bindposes;
            int lr=FindBone(referenceBones,"thigh_r"), ll=FindBone(referenceBones,"thigh_l");
            int kr=FindBone(referenceBones,"calf_r"), kl=FindBone(referenceBones,"calf_l");
            if(lr<0||ll<0||kr<0||kl<0||referenceBind.Length!=referenceBones.Length){
                Debug.LogWarning("Survivor hip fit: expected hip and knee bindings are missing.",root);
                return;
            }
            int a=BlendCloth(pants,pants,referenceBones,referenceBind,lr,ll,kr,kl,false);
            int b=BlendCloth(coat,pants,referenceBones,referenceBind,lr,ll,kr,kl,true);
            Debug.Log($"Survivor hip fit V2.20: {a} pants vertices, {b} jacket vertices.",root);
        }

        static int FindBone(Transform[] bones,string name){
            return Array.FindIndex(bones,b=>b&&b.name==name);
        }
        static float Ramp(float a,float b,float x){
            float q=Mathf.Clamp01((x-a)/(b-a));
            return q*q*(3f-2f*q);
        }
        static int BlendCloth(SkinnedMeshRenderer cloth,SkinnedMeshRenderer donor,Transform[] reference,
            Matrix4x4[] bind,int lr,int ll,int kr,int kl,bool jacket){
            var mesh=cloth.sharedMesh;
            var bones=new List<Transform>(cloth.bones);
            var bindings=new List<Matrix4x4>(mesh.bindposes);
            int pelvis=bones.FindIndex(b=>b&&b.name=="pelvis");
            if(pelvis<0||bones.Count!=bindings.Count)return 0;
            var donorToCloth=cloth.transform.worldToLocalMatrix*donor.transform.localToWorldMatrix;
            var clothToDonor=donorToCloth.inverse;
            int EnsureBone(int index){
                int previous=bones.IndexOf(reference[index]);
                if(previous>=0)return previous;
                int next=bones.Count;
                bones.Add(reference[index]);
                bindings.Add(bind[index]*clothToDonor);
                return next;
            }
            Vector3 Joint(int index){return donorToCloth.MultiplyPoint3x4(bind[index].inverse.MultiplyPoint3x4(Vector3.zero));}
            int right=EnsureBone(lr), left=EnsureBone(ll);
            var hipR=Joint(lr); var hipL=Joint(ll);
            var thighR=(Joint(kr)-hipR).normalized; var thighL=(Joint(kl)-hipL).normalized;
            var side=(hipR-hipL).normalized; var middle=(hipR+hipL)*.5f;
            // Blender source measurements are in metres. Convert mesh units using the calibrated bind thigh.
            float scale=(hipR-hipL).magnitude/.25f;
            if(scale<.00001f)return 0;
            var positions=mesh.vertices;
            var counts=mesh.GetBonesPerVertex();
            var weights=mesh.GetAllBoneWeights();
            if(counts.Length!=positions.Length)return 0;
            var target=new List<BoneWeight1>(weights.Length+1024);
            var buffer=new List<BoneWeight1>(5);
            var targetCounts=new byte[positions.Length];
            {
                int at=0, changed=0;
                for(int i=0;i<positions.Length;i++){
                    buffer.Clear();
                    int p=-1, t=-1;
                    float signed=Vector3.Dot(positions[i]-middle,side)/scale;
                    bool onRight=signed>=0f;
                    int thigh=onRight?right:left;
                    for(int j=0;j<counts[i];j++){
                        var w=weights[at++];
                        if(w.boneIndex==pelvis)p=buffer.Count;
                        if(w.boneIndex==thigh)t=buffer.Count;
                        buffer.Add(w);
                    }
                    float d=Vector3.Dot(positions[i]-(onRight?hipR:hipL),onRight?thighR:thighL)/scale;
                    float mask=Ramp(.018f,.074f,Mathf.Abs(signed));
                    float fraction=jacket?.32f*Ramp(-.040f,.085f,d)*mask:
                        .46f*Ramp(-.065f,.014f,d)*(1f-Ramp(.050f,.147f,d))*mask;
                    if(p>=0&&(t>=0||buffer.Count<4)){
                        var a=buffer[p];float move=a.weight*fraction;
                        if(move>=.0001f){
                            a.weight-=move;buffer[p]=a;
                            if(t>=0){var b=buffer[t];b.weight+=move;buffer[t]=b;}
                            else buffer.Add(new BoneWeight1{boneIndex=thigh,weight=move});
                            buffer.Sort((x,y)=>y.weight.CompareTo(x.weight));
                            changed++;
                        }
                    }
                    targetCounts[i]=(byte)buffer.Count;
                    target.AddRange(buffer);
                }
                if(changed==0)return 0;
                mesh.bindposes=bindings.ToArray();
                cloth.bones=bones.ToArray();
                using(var finalCounts=new NativeArray<byte>(targetCounts,Allocator.Temp))
                using(var finalWeights=new NativeArray<BoneWeight1>(target.ToArray(),Allocator.Temp))
                    mesh.SetBoneWeights(finalCounts,finalWeights);
                return changed;
            }
        }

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
