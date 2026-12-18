using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallReadySurvivorAsset {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/ReadySurvivorAssetUpdate/DuelPreview.txt";
        const string After="ab727f2142cf0b7c63600fa281e63480b7763500c3201de8d6e8278b6a1fa5dd";
        const string ModelPath="Assets/Iskazhenie/Models/Resources/IskazhenieBootHandModel/Survivor_RightBoot.fbx";
        static readonly string[] Bases={
            "b27ebcffc2661db2cc846609103fd01c71cf7bb5533598949a9298887d9e86c4", // Boot and Hand
            "5985bc081fd7ec38c17dc4fee2854f870a67d3f1e83d59b7a9ed6a3351fb7ded", // ISKAZHENIE_Authored_Wrists DuelPreview.Ready.txt
            "5eb8ccf256e1a05b8c7425f59c655b566746d9c76a00ed29c9a89b4c4ec01c50", // ISKAZHENIE_Authored_Wrists DuelPreview.Weighted.txt
            "d1ec30a8be07c5ec482b4fcab73b48ff1f23a4b2658d626af81fff19c0fc3001", // ISKAZHENIE_Compact_Stance DuelPreview.txt
            "3fb7fce458fe91861914f44c36e783d7f015f60d203412a57fa394f52421d5e3", // ISKAZHENIE_Direct_Strike DuelPreview.txt
            "e3fdc39c26193b90cb1d68480ffabfcc244733a2177be802cd4486c9933cc1e1", // ISKAZHENIE_Focus_and_Feet DuelPreview.txt
            "c2cce874366fd006cb1b2df44735e1674b4fe31946f6cdf90d561cf549d8331f", // ISKAZHENIE_Duel_R2 DuelPreview.cs, R2 serialized baseline, R2 serialized baseline
            "d3c60ae21d774b24961976640d7d772cd185e193b1616267555a99bdcdbb4e34", // ISKAZHENIE_Survivor_Step DuelPreview.txt
            "b606d6565cf2362aa1f93d065921e16db3d9e0b15ddd0877d981965bf707e19e", // ISKAZHENIE_Living_Idle DuelPreview.txt
            "0d3872693723e0a38a36c3535aac6f21130f701df1fd664cdcd465e2b8f0248e", // ISKAZHENIE_Scavenger_Lunge DuelPreview.txt
            "9446e304b91b495f20f8a64799d35a11b12687e94969a87074fc525442f335bb", // ISKAZHENIE_Lunge_Joint_Fix DuelPreview.txt
            "c43807412d1be2939205235e7aaf4cea3207fcd9587edcbb25380af95e317e4b", // ISKAZHENIE_Combat_Ready DuelPreview.txt
            "83deb968971df7a870406a3aa60a17751f319e91918b6da215186f4eac1026e3", // ISKAZHENIE_Reference_Grounded DuelPreview.txt
            "260c96abd7986bf8b84cd7bafeb6878cc7ac61400bd91627ab6f5844bbf4b5c2", // ISKAZHENIE_Reference_Strike DuelPreview.txt
            "1ed86142143e340b0080ec9ae37dc562a1710189ec039292cce18d4d5684114f", // ISKAZHENIE_Screen_Stance DuelPreview.txt
            "7ca453ade5a521a1e3bc4ad7eb22243f64c3e67ee2e480f291d131aac3d2cb89", // ISKAZHENIE_Straight_Support DuelPreview.txt
            "1e959ee1b6e3093ce5d8c35c4e249bd736914e6993623ead9bed1a0cb4c97455", // ISKAZHENIE_Survivor_Stance DuelPreview.txt
            "5cf64a16f9fe748036db9b6c11f6ff21c35cb25d0ff7fc7cc255e7f4a54ece9e", // ISKAZHENIE_Weight_Shift DuelPreview.txt
            "305a733cf132f8286a93de267ed9f796663062aef7d2f37bc14f8d456d74f9eb", // ISKAZHENIE_Weighted_Strike DuelPreview.txt
        };
        static bool SameMeshLayout(Mesh a,Mesh b){
            return a&&b&&a.vertexCount==b.vertexCount&&a.subMeshCount==b.subMeshCount;
        }
        static void ValidatePreparedModel(){
            var original=AssetDatabase.LoadAssetAtPath<GameObject>("Assets/Iskazhenie/Models/Survivor.fbx");
            var authored=AssetDatabase.LoadAssetAtPath<GameObject>(ModelPath);
            if(!original||!authored)throw new InvalidOperationException("Import the complete package: a Survivor FBX asset is missing. No script was replaced.");
            var from=original.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            var to=authored.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            if(from.Length==0||to.Length==0)throw new InvalidOperationException("Unity did not import the authored skin. No script was replaced.");
            foreach(var a in from){
                if(!a.sharedMesh)continue;
                bool exact=false;
                int layouts=0;
                foreach(var b in to){
                    if(!SameMeshLayout(a.sharedMesh,b.sharedMesh))continue;
                    layouts++;
                    if(a.sharedMesh.name==b.sharedMesh.name)exact=true;
                }
                if(!exact&&layouts!=1)throw new InvalidOperationException("Prepared boot model has a different skin layout: "+a.sharedMesh.name+". No script was replaced.");
            }
        }
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Ready Survivor Asset")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Ready Survivor Asset","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Ready Survivor Asset is already installed.");return;}
                if(Array.IndexOf(Bases,before)<0){
                    EditorGUIUtility.systemCopyBuffer=before;
                    EditorUtility.DisplayDialog("Ready Survivor Asset",
                        "This project has an unrecognized local DuelPreview.cs. No project files were changed.\n\n"
                        +"Its version code has been copied. Paste it into the chat to identify this copy.","OK");
                    return;
                }
                string next=File.ReadAllText(Path.Combine(root,Payload));
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                ValidatePreparedModel();
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-ready-survivor-asset-"+before.Substring(0,12)+".cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.ready-survivor-asset.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Ready Survivor Asset installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){
                Debug.LogError("Ready Survivor Asset could not be applied: "+ex.Message);
                EditorUtility.DisplayDialog("Ready Survivor Asset",ex.Message,"OK");
            }
        }
    }
}
