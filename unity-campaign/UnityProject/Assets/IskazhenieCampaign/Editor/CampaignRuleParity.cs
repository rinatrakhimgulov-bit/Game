using System;
using UnityEngine;
using UnityEditor;
using IskazhenieCampaign.Content;
using IskazhenieCampaign.Core;

namespace IskazhenieCampaign.Editor {
    public static class CampaignRuleParity {
        [Serializable] sealed class FixtureSet { public Fixture[] runs; }
        [Serializable] sealed class Fixture { public string winner; public Step[] steps; }
        [Serializable] sealed class Step {
            public int kind,dir,enemyDirection,amount,armorReduction,heroHp,enemyHp;
            public double roll,decisionRoll;
            public bool hit;
            public string combo;
        }
        [MenuItem("Iskazhenie/Campaign/Verify Astra Combat Parity")]
        public static void Verify(){
            var c=JsonUtility.FromJson<Catalog>(Resources.Load<TextAsset>("AstraCampaign").text);
            var reference=JsonUtility.FromJson<FixtureSet>(Resources.Load<TextAsset>("AstraCombatOracle").text);
            var foe=c.Enemy("scavenger");int checkedSteps=0;
            foreach(var r in reference.runs){
                var hero=new Combatant(new StatsRow{hp=188,attack=77,armor=20,hitChance=.85,items=new ItemCounts{food=2,heal=2,power=2,guard=2}},188);
                var state=new CampaignBattle(hero,new Combatant(foe.stats,foe.stats.hp),c.Patterns(foe),c.Policy(foe.policy),c.rules);
                foreach(var e in r.steps){
                    if(e.enemyDirection>=0&&(int)state.EnemyChoice(e.decisionRoll)!=e.enemyDirection)
                        throw new InvalidOperationException($"Astra AI parity failed at action {checkedSteps}.");
                    var result=state.Resolve((BattleInput)e.kind,(HitZone)e.dir,e.roll);
                    if(result==null||result.Hit!=e.hit||result.Amount!=e.amount||result.HeroHp!=e.heroHp||result.EnemyHp!=e.enemyHp||
                       result.ArmorReduction!=e.armorReduction||(result.Combo??"")!=(e.combo??""))
                        throw new InvalidOperationException($"Astra combat parity failed at action {checkedSteps}.");
                    checkedSteps++;
                }
                if((state.Finished?(state.Hero.HP==0?"enemy":"hero"):"")!=(r.winner??""))throw new InvalidOperationException("Astra winner parity mismatch.");
            }
            Debug.Log($"Astra combat parity passed: {checkedSteps} actions.");
        }
    }
}
