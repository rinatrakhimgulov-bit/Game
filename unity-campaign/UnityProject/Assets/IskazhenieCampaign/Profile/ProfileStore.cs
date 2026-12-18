using UnityEngine;
using System;
using System.IO;
using IskazhenieCampaign.Content;

namespace IskazhenieCampaign.Profile {
    public static class ProfileStore {
        const string Key="iskazhenie.campaign.unity.v1";
        public static long UtcNow()=>DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        public static CampaignProfile New(){
            var p=new CampaignProfile{energyAt=UtcNow()};
            // The first native build uses the Field Survivor's authored starter blade.
            p.owned.Add("basicBlade");p.equipped.Add(new EquippedItem{slot="weapon",id="basicBlade"});
            return p;
        }
        public static bool Exists=>PlayerPrefs.HasKey(Key);
        public static CampaignProfile Load(){
            try{
                var raw=PlayerPrefs.GetString(Key,"");
                if(raw.Length==0)return New();
                var p=JsonUtility.FromJson<CampaignProfile>(raw);
                if(p==null||p.version!=1||p.xp<0||p.credits<0||p.items==null||p.owned==null||p.equipped==null||p.kills==null)return New();
                if(p.battleHistory==null)p.battleHistory=new System.Collections.Generic.List<BattleHistoryEntry>();
                p.hp=Mathf.Clamp(p.hp,0,p.MaxHp);p.energy=Mathf.Clamp(p.energy,0,100);
                Progression.Refresh(p,UtcNow());return p;
            }catch(ArgumentException){return New();}
        }
        public static void Save(CampaignProfile p){
            PlayerPrefs.SetString(Key,JsonUtility.ToJson(p));PlayerPrefs.Save();
        }
    }
}
