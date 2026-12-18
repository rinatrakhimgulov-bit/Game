using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallScavengerLungeFix {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/LungeFixUpdate/DuelPreview.txt";
        const string Before="0d3872693723e0a38a36c3535aac6f21130f701df1fd664cdcd465e2b8f0248e";
        const string After="9446e304b91b495f20f8a64799d35a11b12687e94969a87074fc525442f335bb";
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Scavenger Lunge Fix")]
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
                if(before!=Before){EditorUtility.DisplayDialog("Scavenger Lunge","DuelPreview differs from the verified Scavenger Lunge base. No files changed.","OK");return;}
                string next=File.ReadAllText(payload);
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-lunge-joint-fix.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.lunge-joint-fix.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Scavenger Lunge installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Scavenger Lunge could not be applied: "+ex.Message);}
        }
    }
}
