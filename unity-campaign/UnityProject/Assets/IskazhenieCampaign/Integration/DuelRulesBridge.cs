using IskazhenieCampaign.Core;
using IskazhenieSurvivor;

namespace IskazhenieCampaign.Integration {
    public interface IFieldRules {
        int HeroHp {get;} int EnemyHp {get;} int HeroLimit {get;} int EnemyLimit {get;}
        int Turn {get;} int TurnTime {get;} int EnemyDelay {get;}
        Side Actor {get;} bool Finished {get;} bool Campaign {get;}
        int Count(Command type);
        bool CanUse(Command type);
        Direction EnemyChoice(double roll);
        DuelEvent Resolve(Command kind,Direction dir,double roll);
    }
    public static class DuelRulesBridge {
        public static IFieldRules Open(bool campaignScene){
            if(campaignScene&&CampaignSession.Active!=null)return new NativeRules(CampaignSession.Active.Battle);
            return new PracticeRules();
        }
        sealed class PracticeRules:IFieldRules {
            readonly TurnDuel rules=new TurnDuel();
            public int HeroHp=>rules.HeroHp;public int EnemyHp=>rules.EnemyHp;
            public int HeroLimit=>TurnDuel.HeroMaxHp;public int EnemyLimit=>TurnDuel.EnemyMaxHp;
            public int Turn=>rules.Turn;public Side Actor=>rules.Actor;public bool Finished=>rules.Finished;
            public int TurnTime=>TurnDuel.TurnMs;public int EnemyDelay=>TurnDuel.EnemyDelayMs;public bool Campaign=>false;
            public int Count(Command type)=>type==Command.Heal?rules.Heals:0;
            public bool CanUse(Command type)=>type==Command.Heal&&rules.CanHeal;
            public Direction EnemyChoice(double roll)=>rules.EnemyChoice(roll);
            public DuelEvent Resolve(Command kind,Direction dir,double roll)=>rules.Resolve(kind,dir,roll);
        }
        sealed class NativeRules:IFieldRules {
            readonly CampaignBattle rules;
            public NativeRules(CampaignBattle b){rules=b;}
            public int HeroHp=>rules.Hero.HP;public int EnemyHp=>rules.Enemy.HP;
            public int HeroLimit=>rules.Hero.MaxHP;public int EnemyLimit=>rules.Enemy.MaxHP;
            public int Turn=>rules.Turn;public Side Actor=>(Side)rules.Actor;public bool Finished=>rules.Finished;
            public int TurnTime=>rules.Rules.turnMs;public int EnemyDelay=>rules.Policy?.delay??400;public bool Campaign=>true;
            public int Count(Command type){
                switch(type){
                    case Command.Heal:return rules.Hero.Items.heal;
                    case Command.Food:return rules.Hero.Items.food;
                    case Command.Power:return rules.Hero.Items.power;
                    case Command.Guard:return rules.Hero.Items.guard;
                    default:return 0;
                }
            }
            public bool CanUse(Command type)=>rules.PlayerCanUse((BattleInput)type);
            public Direction EnemyChoice(double roll)=>(Direction)rules.EnemyChoice(roll);
            public DuelEvent Resolve(Command kind,Direction dir,double roll){
                var hit=rules.Resolve((BattleInput)kind,(HitZone)dir,roll);
                if(hit==null)return null;
                CampaignSession.OnAction(hit);
                return new DuelEvent{Kind=kind,Direction=dir,Actor=(Side)hit.Actor,Hit=hit.Hit,Amount=hit.Amount,
                    HeroHp=hit.HeroHp,EnemyHp=hit.EnemyHp,Combo=hit.Combo};
            }
        }
    }
}
