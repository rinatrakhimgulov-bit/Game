using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallCombatReady {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/CombatReadyUpdate/DuelPreview.txt";
        const string Before="e3fdc39c26193b90cb1d68480ffabfcc244733a2177be802cd4486c9933cc1e1";
        const string Alternate="260c96abd7986bf8b84cd7bafeb6878cc7ac61400bd91627ab6f5844bbf4b5c2";
        const string After="c43807412d1be2939205235e7aaf4cea3207fcd9587edcbb25380af95e317e4b";
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Combat Ready")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Combat Ready","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            var payload=Path.Combine(root,Payload);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Combat Ready is already installed. Press Play in the duel scene.");return;}
                if(before!=Before&&before!=Alternate){EditorUtility.DisplayDialog("Combat Ready","DuelPreview differs from the verified Focus and Feet or Reference Strike base. No files changed.","OK");return;}
                string next=File.ReadAllText(payload);
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-combat-ready.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.combat-ready.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Combat Ready installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Combat Ready could not be applied: "+ex.Message);}
        }
    }
}
