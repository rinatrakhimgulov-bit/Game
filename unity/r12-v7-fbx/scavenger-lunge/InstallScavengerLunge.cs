using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallScavengerLunge {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/LungeUpdate/DuelPreview.txt";
        const string Before="5cf64a16f9fe748036db9b6c11f6ff21c35cb25d0ff7fc7cc255e7f4a54ece9e";
        const string After="0d3872693723e0a38a36c3535aac6f21130f701df1fd664cdcd465e2b8f0248e";
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Scavenger Lunge")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Scavenger Lunge","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            var payload=Path.Combine(root,Payload);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Scavenger Lunge is already installed. Press Play in the duel scene.");return;}
                if(before!=Before){EditorUtility.DisplayDialog("Scavenger Lunge","DuelPreview differs from the verified Weight Shift base. No files changed.","OK");return;}
                string next=File.ReadAllText(payload);
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-scavenger-lunge.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.scavenger-lunge.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Scavenger Lunge installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Scavenger Lunge could not be applied: "+ex.Message);}
        }
    }
}
