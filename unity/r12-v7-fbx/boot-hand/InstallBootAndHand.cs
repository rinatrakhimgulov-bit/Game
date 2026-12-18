using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallBootAndHand {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/BootAndHandUpdate/DuelPreview.txt";
        const string After="b27ebcffc2661db2cc846609103fd01c71cf7bb5533598949a9298887d9e86c4";
        static readonly string[] Bases={"7ca453ade5a521a1e3bc4ad7eb22243f64c3e67ee2e480f291d131aac3d2cb89","d1ec30a8be07c5ec482b4fcab73b48ff1f23a4b2658d626af81fff19c0fc3001"};
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Boot and Hand")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Boot and Hand","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Boot and Hand is already installed.");return;}
                if(Array.IndexOf(Bases,before)<0){
                    EditorUtility.DisplayDialog("Boot and Hand","DuelPreview is not a verified Reference Grounded or Screen Stance version. Nothing was changed.","OK");return;
                }
                string next=File.ReadAllText(Path.Combine(root,Payload));
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                BakeRightBoot.Build();
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-boot-hand.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.boot-hand.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Boot and Hand installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Boot and Hand could not be applied: "+ex.Message);}
        }
    }
}
