using System;
using System.Collections.Generic;
using System.Linq;
using IskazhenieCampaign.Content;

namespace IskazhenieCampaign.Core {
    public enum BattleSide {Hero,Enemy}
    public enum HitZone {Up,Center,Down}
    public enum BattleInput {Attack,Heal,Timeout,Food,Power,Guard}
    public sealed class Combatant {
        public readonly int MaxHP, Attack, Armor;
        public readonly double Accuracy;
        public readonly ItemCounts Items;
        public readonly List<int> Combo=new List<int>();
        public int HP,GuardLeft;
        public bool Power;
        public bool Guard=>GuardLeft>0;
        public Combatant(StatsRow s,int hp) {MaxHP=s.hp;Attack=s.attack;Armor=s.armor;Accuracy=s.hitChance;HP=Math.Max(0,Math.Min(hp,s.hp));Items=s.items?.Clone()??new ItemCounts();}
    }
    public sealed class CampaignHit {
        public BattleInput Input; public HitZone Zone; public BattleSide Actor;
        public bool Hit; public int Amount,HeroHp,EnemyHp,ArmorReduction;
        public string Combo;
    }
    public sealed class CampaignBattle {
        public readonly Combatant Hero,Enemy;
        public readonly ComboRow[] Patterns;
        public readonly PolicyRow Policy;
        public readonly RulesRow Rules;
        readonly List<int> heroHistory=new List<int>(),enemyHistory=new List<int>();
        public BattleSide Actor {get;private set;}
        public int Turn {get;private set;}=1;
        public bool Finished=>Hero.HP==0||Enemy.HP==0;
        public CampaignBattle(Combatant hero,Combatant foe,ComboRow[] patterns,PolicyRow policy,RulesRow rules){Hero=hero;Enemy=foe;Patterns=patterns;Policy=policy;Rules=rules;}
        Combatant Active=>Actor==BattleSide.Hero?Hero:Enemy;
        public static double Reduction(int armor)=>Math.Min(.75,Math.Max(0,armor/100.0));
        public static int Damage(int attack,int armor,double factor)=>Math.Max(1,(int)Math.Floor(attack*factor*(1-Reduction(armor))+.5));
        public static bool CanUse(Combatant a,BattleInput input){
            switch(input){
                case BattleInput.Heal:return a.Items.heal>0&&a.HP<a.MaxHP;
                case BattleInput.Food:return a.Items.food>0&&a.HP<a.MaxHP;
                case BattleInput.Power:return a.Items.power>0&&!a.Power;
                case BattleInput.Guard:return a.Items.guard>0&&!a.Guard;
                default:return false;
            }
        }
        public bool PlayerCanUse(BattleInput kind)=>!Finished&&Actor==BattleSide.Hero&&CanUse(Hero,kind);
        static void Remember(List<int> list,int n){list.Add(n);if(list.Count>6)list.RemoveAt(0);}
        static bool Suffix(List<int> list,int[] seq,int length){
            if(list.Count<length)return false;
            for(int i=0;i<length;i++)if(list[list.Count-length+i]!=seq[i])return false;
            return true;
        }
        static ComboRow ComboAt(List<int> history,int dir,ComboRow[] patterns){
            var next=new List<int>(history){dir};
            ComboRow best=null;
            foreach(var p in patterns)if((best==null||p.sequence.Length>best.sequence.Length)&&Suffix(next,p.sequence,p.sequence.Length))best=p;
            return best;
        }
        public CampaignHit Resolve(BattleInput input,HitZone zone,double roll){
            if(Finished)return null;
            var a=Active;var d=Actor==BattleSide.Hero?Enemy:Hero;
            if(input!=BattleInput.Attack&&input!=BattleInput.Timeout&&!CanUse(a,input))return null;
            var r=new CampaignHit{Input=input,Zone=zone,Actor=Actor};
            int i=(int)zone;
            if(input==BattleInput.Attack){
                if(i<0||i>2||double.IsNaN(roll)||roll<0||roll>=1)return null;
                r.Hit=roll<(a.Power?1:a.Accuracy);
                double factor=d.Guard?Rules.guardMultiplier:1;
                a.Power=false;if(d.Guard)d.GuardLeft--;
                Remember(Actor==BattleSide.Hero?heroHistory:enemyHistory,i);
                if(r.Hit){
                    var matched=ComboAt(a.Combo,i,Patterns);r.Combo=matched?.id;
                    if(matched!=null)a.Combo.Clear();
                    else{
                        a.Combo.Add(i);int limit=Patterns.Length>0?Patterns.Max(x=>x.sequence.Length):1;
                        if(a.Combo.Count>limit)a.Combo.RemoveAt(0);
                    }
                    double m=(matched?.multiplier??1)*factor;
                    var damage=Damage(a.Attack,d.Armor,m);
                    r.ArmorReduction=Math.Max(0,Damage(a.Attack,0,m)-damage);
                    r.Amount=Math.Min(d.HP,damage);d.HP-=r.Amount;
                }else a.Combo.Clear();
            }else{
                a.Combo.Clear();
                if(input==BattleInput.Heal){a.Items.heal--;r.Amount=Math.Min(a.MaxHP-a.HP,Rules.healAmount);a.HP+=r.Amount;}
                else if(input==BattleInput.Food){a.Items.food--;r.Amount=Math.Min(a.MaxHP-a.HP,15);a.HP+=r.Amount;}
                else if(input==BattleInput.Power){a.Items.power--;a.Power=true;}
                else if(input==BattleInput.Guard){a.Items.guard--;a.GuardLeft=Rules.guardAttempts;}
            }
            r.HeroHp=Hero.HP;r.EnemyHp=Enemy.HP;
            if(!Finished){Actor=Actor==BattleSide.Hero?BattleSide.Enemy:BattleSide.Hero;Turn++;}
            return r;
        }
        static int Weighted(IList<double> w,double roll){double x=roll*w.Sum();for(int i=0;i<w.Count;i++){x-=w[i];if(x<0)return i;}return w.Count-1;}
        static int Prefix(List<int> history,ComboRow p){
            for(int n=Math.Min(history.Count,p.sequence.Length-1);n>0;n--)if(Suffix(history,p.sequence,n))return n;
            return 0;
        }
        sealed class Option { public ComboRow Pattern; public int N; public double Weight; }
        public HitZone EnemyChoice(double roll){
            if(Policy==null)return (HitZone)Math.Min(2,(int)(roll*3));
            var weights=(double[])Policy.weights.Clone();
            int last=enemyHistory.Count>0?enemyHistory[enemyHistory.Count-1]:-1;
            if(last>=0){weights[last]*=Policy.repeat;if(Policy.cycle)weights[(last+1)%3]*=3;}
            if(Policy.mirror)for(int i=Math.Max(0,heroHistory.Count-3);i<heroHistory.Count;i++)weights[heroHistory[i]]*=1.35;
            var finish=new List<int>();
            double factor=Hero.Guard?Rules.guardMultiplier:1;
            for(int i=0;i<3;i++)if(Damage(Enemy.Attack,Hero.Armor,(ComboAt(Enemy.Combo,i,Patterns)?.multiplier??1)*factor)>=Hero.HP)finish.Add(i);
            if(finish.Count==3)return (HitZone)Weighted(weights,roll);
            if(finish.Count>0)return (HitZone)finish[Weighted(finish.Select(x=>weights[x]).ToArray(),roll)];
            var options=Patterns.Select((p,i)=>new Option{Pattern=p,N=Prefix(Enemy.Combo,p),Weight=i<Policy.prefer.Length?Policy.prefer[i]:0}).ToArray();
            var complete=options.Where(o=>o.N==o.Pattern.sequence.Length-1).OrderByDescending(o=>o.Pattern.multiplier).FirstOrDefault();
            var follow=options.Where(o=>o.N>0&&o.Weight>0).ToArray();
            double chance=follow.Length>0?Policy.follow:Policy.starts;
            if(Policy.boss&&Enemy.HP/(double)Enemy.MaxHP<=.35)chance=Math.Min(.98,chance+.04);
            if(complete!=null&&roll<chance)return (HitZone)complete.Pattern.sequence[complete.N];
            var candidates=follow.Length>0?follow:options.Where(o=>o.Weight>0).ToArray();
            if(candidates.Length>0&&roll<chance){
                var scores=candidates.Select(o=>o.Weight*(1+3.0*o.N*o.N)/(1+o.Pattern.sequence.Length-o.N)).ToArray();
                var x=candidates[Weighted(scores,roll/chance)];
                return (HitZone)x.Pattern.sequence[x.N];
            }
            return (HitZone)Weighted(weights,roll>=chance&&chance<1?(roll-chance)/(1-chance):roll);
        }
    }
}
