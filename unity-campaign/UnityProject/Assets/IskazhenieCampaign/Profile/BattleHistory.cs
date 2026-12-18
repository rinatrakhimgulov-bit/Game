using System;
using System.Collections.Generic;

namespace IskazhenieCampaign.Profile {
    [Serializable] public sealed class BattleHistoryEntry {
        public long finishedAt;
        public string enemy,zone;
        public int chapter,xp,credits;
        public bool win;
    }

    public static class BattleHistory {
        public const int Limit=100;

        public static void Append(CampaignProfile profile,BattleHistoryEntry entry){
            if(profile.battleHistory==null)profile.battleHistory=new List<BattleHistoryEntry>();
            profile.battleHistory.Insert(0,entry);
            int overflow=profile.battleHistory.Count-Limit;
            if(overflow>0)profile.battleHistory.RemoveRange(Limit,overflow);
        }
    }
}
