using System;
namespace IskazhenieCampaign.Profile {
    public static class Training {
        public const int BurstMs=760, CapMs=600000, BoostMs=7200000, CooldownMs=86400000;
        public const int BonusHP=50,BonusAttack=20;
        public static bool Active(CampaignProfile p,long now)=>now<p.boostUntil;
        public static bool Strike(CampaignProfile p,long now,double roll,out bool granted){
            granted=false;
            now=Math.Max(now,p.lastStrike);
            long d=now-p.lastStrike;
            if(p.lastStrike>0&&d<BurstMs)return false;
            p.trainingMs=Math.Min(CapMs,p.trainingMs+(p.lastStrike==0||d>2500?BurstMs:(int)Math.Min(1000,d)));
            p.lastStrike=now;
            if((p.lastBoost==0||now-p.lastBoost>=CooldownMs)&&roll>=0&&roll<.01){
                p.lastBoost=now;p.boostUntil=now+BoostMs;p.trainingMs=0;granted=true;
            }
            return true;
        }
    }
}
