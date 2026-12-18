using System;
using System.Linq;

namespace IskazhenieCampaign.Content {
    [Serializable] public sealed class ChapterRow { public int id,level; public string name; }
    [Serializable] public sealed class ItemCounts {
        public int food,heal,power,guard;
        public ItemCounts Clone()=>new ItemCounts{food=food,heal=heal,power=power,guard=guard};
    }
    [Serializable] public sealed class StatsRow { public string id; public int hp,attack,armor; public double hitChance; public ItemCounts items; }
    [Serializable] public sealed class RewardRow { public int credits,xp; }
    [Serializable] public sealed class EnemyRow {
        public string id,name,description,policy,nativeRig;
        public int level,chapter,comboCount;
        public StatsRow stats;
        public RewardRow reward;
        public string[] places;
    }
    [Serializable] public sealed class ComboRow { public string id; public int[] sequence; public double multiplier; }
    [Serializable] public sealed class ZoneRow { public string id,name; public double medChance; }
    [Serializable] public sealed class PolicyRow {
        public string id; public double[] weights,prefer; public double follow,starts,repeat;
        public int delay; public bool mirror,cycle,boss;
    }
    [Serializable] public sealed class GearRow { public string id,name,slot,description; public int chapter,level,price,attack,armor; }
    [Serializable] public sealed class SupplyRow { public string id,name,description; public int price; }
    [Serializable] public sealed class RulesRow { public int healAmount,guardAttempts,turnMs; public double powerMultiplier,guardMultiplier; }
    [Serializable] public sealed class Catalog {
        public string source;
        public ChapterRow[] chapters;
        public EnemyRow[] enemies;
        public GearRow[] equipment;
        public SupplyRow[] consumables;
        public ComboRow[] patterns;
        public ZoneRow[] zones;
        public PolicyRow[] policies;
        public RulesRow rules;
        public string[] slots;
        public EnemyRow Enemy(string id)=>Array.Find(enemies,x=>x.id==id);
        public GearRow Gear(string id)=>Array.Find(equipment,x=>x.id==id);
        public ZoneRow Zone(string id)=>Array.Find(zones,x=>x.id==id);
        public ChapterRow Chapter(int id)=>Array.Find(chapters,x=>x.id==id);
        public bool ChapterOpen(int id,int level){var x=Chapter(id);return x!=null&&level>=x.level;}
        public ComboRow[] Patterns(EnemyRow e)=>patterns.Take(e.comboCount).ToArray();
        public PolicyRow Policy(string v)=>Array.Find(policies,x=>x.id==v);
    }
}
