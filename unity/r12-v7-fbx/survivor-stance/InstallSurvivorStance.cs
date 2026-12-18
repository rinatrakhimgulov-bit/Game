using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallSurvivorStance {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/SurvivorStanceUpdate/DuelPreview.txt";
        const string Before="d3c60ae21d774b24961976640d7d772cd185e193b1616267555a99bdcdbb4e34";
        const string Alternate="9446e304b91b495f20f8a64799d35a11b12687e94969a87074fc525442f335bb";
        const string After="1e959ee1b6e3093ce5d8c35c4e249bd736914e6993623ead9bed1a0cb4c97455";
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Survivor Stance")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Survivor Stance","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            var payload=Path.Combine(root,Payload);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Survivor Stance is already installed. Press Play in the duel scene.");return;}
                if(before!=Before&&before!=Alternate){EditorUtility.DisplayDialog("Survivor Stance","DuelPreview differs from the verified Lunge Joint Fix or Survivor Step base. No files changed.","OK");return;}
                string next=File.ReadAllText(payload);
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-survivor-stance.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.survivor-stance.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Survivor Stance installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Survivor Stance could not be applied: "+ex.Message);}
        }
    }
}
