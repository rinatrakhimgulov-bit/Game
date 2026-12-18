using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallStraightSupport {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/StraightSupportUpdate/DuelPreview.txt";
        const string After="7ca453ade5a521a1e3bc4ad7eb22243f64c3e67ee2e480f291d131aac3d2cb89";
        static readonly string[] Bases={"d1ec30a8be07c5ec482b4fcab73b48ff1f23a4b2658d626af81fff19c0fc3001","83deb968971df7a870406a3aa60a17751f319e91918b6da215186f4eac1026e3"};
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Straight Support")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Straight Support","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Straight Support is already installed.");return;}
                if(Array.IndexOf(Bases,before)<0){
                    EditorUtility.DisplayDialog("Straight Support","DuelPreview is not a verified Reference Grounded or Screen Stance version. Nothing was changed.","OK");return;
                }
                string next=File.ReadAllText(Path.Combine(root,Payload));
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-straight-support.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.straight-support.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Straight Support installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Straight Support could not be applied: "+ex.Message);}
        }
    }
}
