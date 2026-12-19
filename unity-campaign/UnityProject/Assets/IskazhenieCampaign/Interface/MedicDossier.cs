using UnityEngine;

namespace IskazhenieCampaign.Interface {
    internal static class MedicDossier {
        public static void Draw(){
            var art=Resources.Load<Texture2D>("ChapterOneMedic/Dossier");
            if(art){
                var rect=GUILayoutUtility.GetRect(140f,215f,GUILayout.Height(215f),GUILayout.ExpandWidth(true));
                GUI.DrawTexture(rect,art,ScaleMode.ScaleToFit,true);
            }
            GUILayout.Label("Особенность: мутировавшая рука. При попадании на Выжившем на миг проступают прожилки Искажения.");
            GUILayout.Space(4);
        }
    }
}
