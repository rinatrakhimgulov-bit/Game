using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallReferenceGrounded {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/ReferenceGroundedUpdate/DuelPreview.txt";
        const string After="83deb968971df7a870406a3aa60a17751f319e91918b6da215186f4eac1026e3";
        static readonly string[] Bases={"1ed86142143e340b0080ec9ae37dc562a1710189ec039292cce18d4d5684114f","3fb7fce458fe91861914f44c36e783d7f015f60d203412a57fa394f52421d5e3"};
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Reference Grounded")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Reference Grounded","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Reference Grounded is already installed.");return;}
                if(Array.IndexOf(Bases,before)<0){
                    EditorUtility.DisplayDialog("Reference Grounded","DuelPreview is not a verified Screen Stance or Direct Strike version. Nothing was changed.","OK");return;
                }
                string next=File.ReadAllText(Path.Combine(root,Payload));
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-reference-grounded.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.reference-grounded.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Reference Grounded installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Reference Grounded could not be applied: "+ex.Message);}
        }
    }
}
