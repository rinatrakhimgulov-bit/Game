using System;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class BakeRightBoot {
        const string ModelPath="Assets/Iskazhenie/Models/Survivor.fbx";
        const string RootPath="Assets/Iskazhenie/Resources";
        const string BootPath=RootPath+"/IskazhenieBootHand";
        static Transform Find(Transform root,string name){
            foreach(var t in root.GetComponentsInChildren<Transform>(true))
                if(t.name==name)return t;
            return null;
        }
        static float Ramp(float v){
            v=Mathf.Clamp01(v);
            return v*v*(3f-2f*v);
        }
        static bool RightBind(Transform[] bones,int index,Transform a,Transform b){
            return index>=0&&index<bones.Length&&bones[index]&&(bones[index]==a||bones[index]==b);
        }
        static float Influence(BoneWeight w,Transform[] bones,Transform foot,Transform toe){
            return (RightBind(bones,w.boneIndex0,foot,toe)?w.weight0:0f)
                 +(RightBind(bones,w.boneIndex1,foot,toe)?w.weight1:0f)
                 +(RightBind(bones,w.boneIndex2,foot,toe)?w.weight2:0f)
                 +(RightBind(bones,w.boneIndex3,foot,toe)?w.weight3:0f);
        }
        static Matrix4x4 SkinMatrix(BoneWeight w,Matrix4x4[] skin){
            var m=new Matrix4x4();
            for(int j=0;j<16;j++){
                m[j]=skin[w.boneIndex0][j]*w.weight0+skin[w.boneIndex1][j]*w.weight1
                    +skin[w.boneIndex2][j]*w.weight2+skin[w.boneIndex3][j]*w.weight3;
            }
            return m;
        }
        static string Key(Mesh mesh){
            return mesh.name.Replace('/','_').Replace('\\','_')+"_"+mesh.vertexCount;
        }
        public static void Build(){
            var prefab=AssetDatabase.LoadAssetAtPath<GameObject>(ModelPath);
            if(!prefab)throw new InvalidOperationException("Survivor.fbx is missing. No scripts were replaced.");
            AnimationClip clip=null;
            foreach(var obj in AssetDatabase.LoadAllAssetsAtPath(ModelPath))
                if(obj is AnimationClip item&&item.name.EndsWith("CenterSlash",StringComparison.Ordinal)){clip=item;break;}
            if(!clip)throw new InvalidOperationException("Survivor CenterSlash is missing. No scripts were replaced.");
            var model=UnityEngine.Object.Instantiate(prefab);
            model.hideFlags=HideFlags.HideAndDontSave;
            var baked=new Mesh();
            int edited=0,variants=0;
            try {
                clip.SampleAnimation(model,0f);
                var foot=Find(model.transform,"foot_r"); var toe=Find(model.transform,"ball_r");
                var left=Find(model.transform,"foot_l"); var head=Find(model.transform,"head");var pelvis=Find(model.transform,"pelvis");
                if(!foot||!toe||!left||!head||!pelvis)throw new InvalidOperationException("Survivor rig is missing required markers.");
                var spine=(head.position-pelvis.position).normalized;
                if(Vector3.Dot(spine,Vector3.up)<.55f)
                    model.transform.rotation=Quaternion.FromToRotation(spine,Vector3.up)*model.transform.rotation;
                var forward=Vector3.ProjectOnPlane(toe.position-foot.position,Vector3.up);
                float unit=forward.magnitude/.144f;
                if(unit<.55f||unit>1.65f)throw new InvalidOperationException("Survivor foot markers are out of range.");
                forward.Normalize();
                var outward=Vector3.Cross(Vector3.up,forward);
                if(Vector3.Dot(outward,foot.position-left.position)<0f)outward=-outward;
                if(!AssetDatabase.IsValidFolder(RootPath))AssetDatabase.CreateFolder("Assets/Iskazhenie","Resources");
                if(!AssetDatabase.IsValidFolder(BootPath))AssetDatabase.CreateFolder(RootPath,"IskazhenieBootHand");
                foreach(var renderer in model.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                    var src=renderer.sharedMesh;
                    if(!src)continue;
                    var assetPath=BootPath+"/"+Key(src)+".asset";
                    if(AssetDatabase.LoadAssetAtPath<Mesh>(assetPath)){variants++;continue;}
                    var bones=renderer.bones;
                    var bp=src.bindposes;
                    if(bones.Length==0||bones.Length!=bp.Length)continue;
                    var skin=new Matrix4x4[bones.Length];
                    for(int i=0;i<skin.Length;i++)skin[i]=bones[i]?bones[i].localToWorldMatrix*bp[i]:Matrix4x4.identity;
                    var weights=src.boneWeights;var vertices=src.vertices;
                    if(weights.Length!=vertices.Length)continue;
                    renderer.BakeMesh(baked,false);
                    var posed=baked.vertices;
                    if(posed.Length!=vertices.Length)continue;
                    int count=0;
                    for(int i=0;i<vertices.Length;i++){
                        if(Influence(weights[i],bones,foot,toe)<.45f)continue;
                        var d=(renderer.transform.TransformPoint(posed[i])-foot.position)/unit;
                        float t=Vector3.Dot(d,forward),x=Vector3.Dot(d,outward);
                        if(d.y>-.028f||d.y<-.30f||Mathf.Abs(x)>.115f||t<.040f||t>.28f)continue;
                        float mask=Ramp((t-.05f)/.12f)*Ramp((-.028f-d.y)/.055f);
                        if(mask<.0005f)continue;
                        // Right last: move the toe box to its medial (big-toe) side,
                        // leave the ankle/heel alone, taper the small-toe side.
                        float deltaAlong=Mathf.Lerp(.003f,-.010f,Ramp((x+.020f)/.067f));
                        var delta=(outward*(-.017f)+forward*deltaAlong)*(unit*mask);
                        var m=SkinMatrix(weights[i],skin);
                        if(Mathf.Abs(m.determinant)<.00001f)continue;
                        vertices[i]+=m.inverse.MultiplyVector(delta);
                        count++;
                    }
                    if(count==0)continue;
                    var variant=UnityEngine.Object.Instantiate(src);
                    variant.name=Key(src);
                    variant.vertices=vertices;
                    variant.RecalculateBounds();
                    AssetDatabase.CreateAsset(variant,assetPath);
                    edited+=count;variants++;
                }
                if(variants==0)throw new InvalidOperationException("No right boot geometry matched; no scripts were replaced.");
                AssetDatabase.SaveAssets();
                Debug.Log($"Right boot variant: {variants} mesh part(s), {edited} right-foot vertex edits. Original FBX kept.");
            }finally{
                UnityEngine.Object.DestroyImmediate(baked);
                UnityEngine.Object.DestroyImmediate(model);
            }
        }
    }
}
