using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallAuthoredWrists {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/AuthoredWristsUpdate/DuelPreview.";
        const string BeforeWeighted="305a733cf132f8286a93de267ed9f796663062aef7d2f37bc14f8d456d74f9eb",AfterWeighted="5eb8ccf256e1a05b8c7425f59c655b566746d9c76a00ed29c9a89b4c4ec01c50";
        const string BeforeReady="c43807412d1be2939205235e7aaf4cea3207fcd9587edcbb25380af95e317e4b",AfterReady="5985bc081fd7ec38c17dc4fee2854f870a67d3f1e83d59b7a9ed6a3351fb7ded";
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Authored Wrists")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Authored Wrists","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==AfterWeighted||before==AfterReady){Debug.Log("Authored Wrists is already installed.");return;}
                bool weighted=before==BeforeWeighted;
                if(!weighted&&before!=BeforeReady){
                    EditorUtility.DisplayDialog("Authored Wrists","DuelPreview is not a verified Weighted Strike or Combat Ready source. Nothing was changed.","OK");return;
                }
                string next=File.ReadAllText(Path.Combine(root,Payload+(weighted?"Weighted":"Ready")+".txt"));
                if(Hash(next)!=(weighted?AfterWeighted:AfterReady))throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-authored-wrists.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.authored-wrists.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Authored Wrists installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Authored Wrists could not be applied: "+ex.Message);}
        }
    }
}
