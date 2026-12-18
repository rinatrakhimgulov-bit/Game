using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallDirectStrike {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/DirectStrikeUpdate/DuelPreview.txt";
        const string After="3fb7fce458fe91861914f44c36e783d7f015f60d203412a57fa394f52421d5e3";
        static readonly string[] Bases={"5eb8ccf256e1a05b8c7425f59c655b566746d9c76a00ed29c9a89b4c4ec01c50","5985bc081fd7ec38c17dc4fee2854f870a67d3f1e83d59b7a9ed6a3351fb7ded","c43807412d1be2939205235e7aaf4cea3207fcd9587edcbb25380af95e317e4b","305a733cf132f8286a93de267ed9f796663062aef7d2f37bc14f8d456d74f9eb"};
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Direct Strike")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Direct Strike","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Direct Strike is already installed.");return;}
                if(Array.IndexOf(Bases,before)<0){
                    EditorUtility.DisplayDialog("Direct Strike","DuelPreview is not a verified supported version. Nothing was changed.","OK");return;
                }
                string next=File.ReadAllText(Path.Combine(root,Payload));
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-direct-strike.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.direct-strike.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Direct Strike installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Direct Strike could not be applied: "+ex.Message);}
        }
    }
}
