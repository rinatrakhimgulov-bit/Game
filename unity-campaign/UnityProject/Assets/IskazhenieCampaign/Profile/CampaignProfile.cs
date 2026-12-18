using System;
using System.Collections.Generic;
using System.Linq;
using IskazhenieCampaign.Content;

namespace IskazhenieCampaign.Profile {
    [Serializable] public sealed class EquippedItem { public string slot,id; }
    [Serializable] public sealed class KillCount { public string id; public int value; }
    [Serializable] public sealed class CampaignProfile {
        public int version=1;
        public string name="Выживший";
        public int xp,credits=100,hp=100,energy=100,wins,losses;
        public long energyAt,lastStrike,lastBoost,boostUntil;
        public int trainingMs;
        public ItemCounts items=new ItemCounts{heal=2,power=1};
        public List<string> owned=new List<string>();
        public List<EquippedItem> equipped=new List<EquippedItem>();
        public List<KillCount> kills=new List<KillCount>();
        public List<BattleHistoryEntry> battleHistory=new List<BattleHistoryEntry>();

        public int Level=>Progression.LevelForXP(xp);
        public int MaxHp=>Progression.MaxHp(Level);
        public string InSlot(string slot)=>equipped.Find(x=>x.slot==slot)?.id;
        public bool Owns(string id)=>owned.Contains(id);
        public int Kills(string id)=>kills.Find(x=>x.id==id)?.value??0;
        public void AddKill(string id){var old=kills.Find(x=>x.id==id);if(old==null)kills.Add(new KillCount{id=id,value=1});else old.value++;}
    }
    public static class Progression {
        public const int LevelCap=60, EnergyMax=100,EnergyCost=5;
        public const long RegenMs=180000;
        public static int Threshold(int level)=>25*(level-1)*level;
        public static int LevelForXP(int xp){int level=1;while(level<LevelCap&&xp>=Threshold(level+1))level++;return level;}
        public static int MaxHp(int level)=>100+8*(level-1);
        public static void Refresh(CampaignProfile p,long now){
            if(p.energyAt<=0||p.energyAt>now)p.energyAt=now;
            long regen=(now-p.energyAt)/RegenMs;
            if(regen>0){
                p.energy=Math.Min(EnergyMax,p.energy+(int)Math.Min(int.MaxValue-100,regen));
                p.energyAt=p.energy==EnergyMax?now:p.energyAt+regen*RegenMs;
            }else if(p.energy==EnergyMax)p.energyAt=now;
        }
        public static StatsRow HeroStats(CampaignProfile p,Catalog c){
            var level=p.Level;
            var gear=p.equipped.Select(x=>c.Gear(x.id)).Where(x=>x!=null);
            return new StatsRow{id="outlaw",hp=p.MaxHp,attack=22+6*(level-1)+gear.Sum(x=>x.attack),
                armor=gear.Sum(x=>x.armor),hitChance=.85,items=p.items.Clone()};
        }
        public static bool Equip(CampaignProfile p,Catalog c,GearRow item){
            if(item==null||p.Level<item.level||!c.ChapterOpen(item.chapter,p.Level)||!p.Owns(item.id))return false;
            p.equipped.RemoveAll(x=>x.slot==item.slot);p.equipped.Add(new EquippedItem{slot=item.slot,id=item.id});
            return true;
        }
        public static bool Buy(CampaignProfile p,Catalog c,GearRow item){
            if(item==null||p.CreditsInsufficient(item.price)||p.Level<item.level||p.Owns(item.id)||!c.ChapterOpen(item.chapter,p.Level))return false;
            p.credits-=item.price;p.owned.Add(item.id);return true;
        }
        static bool CreditsInsufficient(this CampaignProfile p,int value)=>value<0||p.credits<value;
        public static bool BuySupply(CampaignProfile p,SupplyRow item){
            if(item==null||p.CreditsInsufficient(item.price))return false;
            switch(item.id){
                case "food":p.items.food++;break;case "heal":p.items.heal++;break;case "power":p.items.power++;break;case "guard":p.items.guard++;break;default:return false;
            }
            p.credits-=item.price;return true;
        }
        public static void ApplyWin(CampaignProfile p,EnemyRow enemy,int resultingHP,ItemCounts items,bool extraHeal){
            int oldMax=p.MaxHp;
            p.xp+=enemy.reward.xp;p.credits+=enemy.reward.credits;p.wins++;
            p.AddKill(enemy.id);
            p.hp=Math.Min(p.MaxHp,Math.Max(0,resultingHP)+p.MaxHp-oldMax);
            p.items=items.Clone();if(extraHeal)p.items.heal++;
        }
        public static void ApplyLoss(CampaignProfile p,ItemCounts items){
            p.hp=0;p.items=items.Clone();p.losses++;
        }
    }
}
