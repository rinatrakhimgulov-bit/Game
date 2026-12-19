using System;
using System.Collections.Generic;
using System.Linq;
using IskazhenieCampaign.Integration;
using IskazhenieFieldHit;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using Object=UnityEngine.Object;

namespace IskazhenieCampaign.Editor {
    public static class ApprovedCenterBaker {
        const string Root="Assets/IskazhenieCampaign";
        const string Arena=Root+"/Scenes/"+CampaignSession.BattleScene+".unity";
        const string Home=Root+"/Scenes/"+CampaignSession.HomeScene+".unity";
        const string Folder=Root+"/Animations";
        const string Path=Folder+"/Survivor_Center_Approved.anim";
        const int Samples=101;
        static readonly string[] Names={"pelvis","spine_01","thigh_l","calf_l","foot_l","ball_l",
            "thigh_r","calf_r","foot_r","ball_r","hand_r"};
        static readonly string[] Properties={"m_LocalPosition.x","m_LocalPosition.y","m_LocalPosition.z",
            "m_LocalRotation.x","m_LocalRotation.y","m_LocalRotation.z","m_LocalRotation.w"};

        [MenuItem("Iskazhenie/Campaign/Apply Approved Center and Play")]
        public static void ApplyAndPlay(){
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Arena)||!AssetDatabase.LoadAssetAtPath<SceneAsset>(Home)){
                CampaignBuilder.BuildScenes();
                if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(Arena)||!AssetDatabase.LoadAssetAtPath<SceneAsset>(Home))return;
            }
            var scene=EditorSceneManager.OpenScene(Arena,OpenSceneMode.Single);
            var controller=scene.GetRootGameObjects().SelectMany(g=>g.GetComponentsInChildren<FieldHitDuel>(true))
                .Where(f=>f.campaignScene&&f.enabled).ToArray();
            if(controller.Length!=1){
                Debug.LogError("Approved center: expected exactly one active campaign duel controller; no scene changes saved.");
                return;
            }
            var fx=controller[0];
            try {
                var baked=Bake(fx.hero,fx.centerSlash);
                if(!AssetDatabase.IsValidFolder(Folder))AssetDatabase.CreateFolder(Root,"Animations");
                var shared=AssetDatabase.LoadAssetAtPath<AnimationClip>(Path);
                if(shared){EditorUtility.CopySerialized(baked,shared);Object.DestroyImmediate(baked);}
                else {AssetDatabase.CreateAsset(baked,Path);shared=baked;}
                EditorUtility.SetDirty(shared);
                AssetDatabase.SaveAssets();
                fx.approvedNativeStrike=shared;
                fx.centerCombo=fx.highSlash=fx.highCombo=fx.lowSlash=fx.lowCombo=shared;
                EditorUtility.SetDirty(fx);
                EditorSceneManager.MarkSceneDirty(scene);
                if(!EditorSceneManager.SaveScene(scene,Arena))throw new InvalidOperationException("Failed to save the arena.");
                Debug.Log("V2.28: all three buttons and combos use Survivor_Center_Approved.anim on "+fx.hero.name);
                if(!RepairCampaignHome.Ensure(EditorSceneManager.OpenScene(Home,OpenSceneMode.Single)))return;
                EditorApplication.delayCall+=()=>{if(SceneManager.GetActiveScene().path==Home)EditorApplication.isPlaying=true;};
            } catch(Exception e){
                Debug.LogError("Approved center was not applied: "+e.Message);
            }
        }

        static AnimationClip Bake(GameObject actor,AnimationClip source){
            if(!actor||!source||source.length<.05f)throw new InvalidOperationException("Original campaign Survivor or center clip is missing.");
            var probe=Object.Instantiate(actor,actor.transform.parent,false);
            probe.hideFlags=HideFlags.HideAndDontSave;
            AnimationClip clip=null;
            try {
                var all=probe.GetComponentsInChildren<Transform>(true);
                Transform Find(string n){
                    var found=all.Where(t=>t.name==n).ToArray();
                    return found.Length==1?found[0]:null;
                }
                var bones=Names.Select(Find).ToArray();
                var markers=bones.Concat(new[]{Find("Grip_R"),Find("BladeTip_R")}).ToArray();
                if(markers.Any(b=>!b))throw new InvalidOperationException("Some Survivor bones are missing or duplicated.");
                source.SampleAnimation(probe,0f);
                var take=ApprovedCenterStrike.Load(Find,"ApprovedCenterStrike");
                if(take==null)throw new InvalidOperationException("The center capture does not match this model.");
                var paths=bones.Select(b=>AnimationUtility.CalculateTransformPath(b,probe.transform)).ToArray();
                var data=new float[bones.Length,Properties.Length,Samples];
                var pos=new Vector3[Samples,markers.Length];
                var rot=new Quaternion[Samples,markers.Length];
                var last=new Quaternion[bones.Length];
                for(int i=0;i<Samples;i++){
                    float phase=i/(float)(Samples-1);
                    take.Clear();
                    source.SampleAnimation(probe,phase*source.length);
                    take.Apply(phase);
                    for(int j=0;j<bones.Length;j++){
                        var t=bones[j];var v=t.localPosition;var q=t.localRotation;
                        if(i>0&&Quaternion.Dot(q,last[j])<0f)q=new Quaternion(-q.x,-q.y,-q.z,-q.w);
                        last[j]=q;
                        data[j,0,i]=v.x;data[j,1,i]=v.y;data[j,2,i]=v.z;
                        data[j,3,i]=q.x;data[j,4,i]=q.y;data[j,5,i]=q.z;data[j,6,i]=q.w;
                    }
                    for(int j=0;j<markers.Length;j++){pos[i,j]=markers[j].position;rot[i,j]=markers[j].rotation;}
                }
                take.Clear();
                clip=Object.Instantiate(source);
                clip.name="Survivor_Center_Approved";
                clip.hideFlags=HideFlags.None;
                var old=AnimationUtility.GetCurveBindings(clip).Where(b=>b.type==typeof(Transform)&&paths.Contains(b.path)&&
                    (b.propertyName.StartsWith("m_LocalPosition",StringComparison.Ordinal)||
                     b.propertyName.StartsWith("m_LocalRotation",StringComparison.Ordinal)||
                     b.propertyName.IndexOf("Euler",StringComparison.OrdinalIgnoreCase)>=0)).ToArray();
                if(old.Length>0)AnimationUtility.SetEditorCurves(clip,old,new AnimationCurve[old.Length]);
                var bindings=new List<EditorCurveBinding>();
                var curves=new List<AnimationCurve>();
                float dt=source.length/(Samples-1);
                for(int j=0;j<bones.Length;j++)for(int k=0;k<Properties.Length;k++){
                    var keys=new Keyframe[Samples];
                    for(int i=0;i<Samples;i++){
                        float v=data[j,k,i];
                        float incoming=i>0?(v-data[j,k,i-1])/dt:0f;
                        float outgoing=i+1<Samples?(data[j,k,i+1]-v)/dt:0f;
                        keys[i]=new Keyframe(i==Samples-1?source.length:i*dt,v,incoming,outgoing);
                    }
                    bindings.Add(EditorCurveBinding.FloatCurve(paths[j],typeof(Transform),Properties[k]));
                    curves.Add(new AnimationCurve(keys));
                }
                AnimationUtility.SetEditorCurves(clip,bindings.ToArray(),curves.ToArray());
                clip.EnsureQuaternionContinuity();
                if(Mathf.Abs(clip.length-source.length)>.001f)
                    throw new InvalidOperationException("Baked clip duration changed.");
                float pMax=0f,qMax=0f;
                for(int i=0;i<Samples;i++){
                    float t=i==Samples-1?source.length:i*dt;
                    clip.SampleAnimation(probe,t);
                    for(int j=0;j<markers.Length;j++){
                        pMax=Mathf.Max(pMax,Vector3.Distance(markers[j].position,pos[i,j]));
                        qMax=Mathf.Max(qMax,Quaternion.Angle(markers[j].rotation,rot[i,j]));
                    }
                }
                if(pMax>.0015f||qMax>.4f)
                    throw new InvalidOperationException($"Clip validation differs: {pMax*1000f:F2} mm, {qMax:F2} degrees.");
                Debug.Log($"Approved center .anim verified on the same Survivor: {Samples} poses, {pMax*1000f:F2} mm max, {qMax:F2} degrees max.");
                return clip;
            } catch { if(clip)Object.DestroyImmediate(clip);throw; }
            finally { Object.DestroyImmediate(probe); }
        }
    }
}
