using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallReferenceStrike {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/ReferenceStrikeUpdate/DuelPreview.txt";
        const string Before="1e959ee1b6e3093ce5d8c35c4e249bd736914e6993623ead9bed1a0cb4c97455";
        const string Alternate="d3c60ae21d774b24961976640d7d772cd185e193b1616267555a99bdcdbb4e34";
        const string After="260c96abd7986bf8b84cd7bafeb6878cc7ac61400bd91627ab6f5844bbf4b5c2";
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Reference Strike")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Reference Strike","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            var payload=Path.Combine(root,Payload);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Reference Strike is already installed. Press Play in the duel scene.");return;}
                if(before!=Before&&before!=Alternate){EditorUtility.DisplayDialog("Reference Strike","DuelPreview differs from the verified Survivor Stance or Survivor Step base. No files changed.","OK");return;}
                string next=File.ReadAllText(payload);
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-reference-strike.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.reference-strike.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Reference Strike installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Reference Strike could not be applied: "+ex.Message);}
        }
    }
}
