using System;
using System.IO;
using System.Text.Json;
using IskazhenieCampaign.Content;
using IskazhenieCampaign.Core;
using IskazhenieCampaign.Profile;

sealed class FixtureSet { public Fixture[] runs; }
sealed class Fixture { public string winner; public Step[] steps; }
sealed class Step {
    public int kind,dir,enemyDirection,amount,armorReduction,heroHp,enemyHp;
    public double roll,decisionRoll;
    public bool hit;
    public string combo;
}
static class CoreParity {
    static T Load<T>(string file)=>JsonSerializer.Deserialize<T>(File.ReadAllText(file),new JsonSerializerOptions{IncludeFields=true});
    public static void Main(string[] args){
        var folder=args[0];
        var catalog=Load<Catalog>(Path.Combine(folder,"AstraCampaign.json"));
        var golden=Load<FixtureSet>(Path.Combine(folder,"AstraCombatOracle.json"));
        var foe=catalog.Enemy("scavenger");int count=0;
        foreach(var run in golden.runs){
            var hero=new Combatant(new StatsRow{hp=188,attack=77,armor=20,hitChance=.85,items=new ItemCounts{food=2,heal=2,power=2,guard=2}},188);
            var battle=new CampaignBattle(hero,new Combatant(foe.stats,foe.stats.hp),catalog.Patterns(foe),catalog.Policy(foe.policy),catalog.rules);
            foreach(var e in run.steps){
                if(e.enemyDirection>=0&&(int)battle.EnemyChoice(e.decisionRoll)!=e.enemyDirection)throw new Exception($"AI {count}");
                var x=battle.Resolve((BattleInput)e.kind,(HitZone)e.dir,e.roll);
                if(x==null||x.Hit!=e.hit||x.Amount!=e.amount||x.HeroHp!=e.heroHp||x.EnemyHp!=e.enemyHp||x.Combo!=e.combo||x.ArmorReduction!=e.armorReduction)
                    throw new Exception($"Combat {count}: expected {e.amount}/{e.heroHp}/{e.enemyHp}, got {x?.Amount}/{x?.HeroHp}/{x?.EnemyHp}");
                count++;
            }
            if((battle.Finished?(battle.Hero.HP==0?"enemy":"hero"):null)!=run.winner)throw new Exception("Winner mismatch.");
        }
        var p=new CampaignProfile();
        if(catalog.ChapterOpen(2,p.Level)||!catalog.ChapterOpen(2,20))throw new Exception("Chapter gate mismatch.");
        var gear=catalog.Gear("harvestBlade");
        p.credits=5000;
        if(Progression.Buy(p,catalog,gear))throw new Exception("Locked chapter gear leaked.");
        p.xp=Progression.Threshold(20);
        if(!Progression.Buy(p,catalog,gear)||!Progression.Equip(p,catalog,gear))throw new Exception("Unlocked chapter gear not available.");
        Console.WriteLine($"Passed {count} Astra combat actions and chapter equipment gates.");
    }
}
