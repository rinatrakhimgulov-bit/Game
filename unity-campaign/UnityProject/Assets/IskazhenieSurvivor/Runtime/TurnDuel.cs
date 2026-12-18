using System;
using System.Collections.Generic;

namespace IskazhenieSurvivor {
    public enum Direction { Up, Center, Down }
    public enum Command { Attack, Heal, Timeout, Food, Power, Guard }
    public enum Side { Hero, Enemy }
    public sealed class DuelEvent {
        public Command Kind;
        public Direction Direction;
        public Side Actor;
        public bool Hit;
        public int Amount, HeroHp, EnemyHp;
        public string Combo;
    }
    public sealed class TurnDuel {
        public const int TurnMs=12000, DurationMs=760, HitStopMs=75, EnemyDelayMs=260;
        public const double Contact=.37, ReplayScale=2.7;
        public const int HeroMaxHp=188, EnemyMaxHp=400;
        static readonly Direction[][] Patterns = {
            new[] { Direction.Up, Direction.Up, Direction.Down },
            new[] { Direction.Down, Direction.Center, Direction.Up, Direction.Center }
        };
        static readonly double[] Multipliers={1.5,1.75};
        static readonly string[] ComboIds={"crush","break"};
        readonly List<Direction> heroCombo=new List<Direction>(), enemyCombo=new List<Direction>();
        Direction? enemyPrevious;
        public int HeroHp { get; private set; }=HeroMaxHp;
        public int EnemyHp { get; private set; }=EnemyMaxHp;
        public int Heals { get; private set; }=1;
        public int Turn { get; private set; }=1;
        public Side Actor { get; private set; }
        public bool Finished { get { return HeroHp==0 || EnemyHp==0; } }
        public bool CanHeal { get { return !Finished && Actor==Side.Hero && Heals>0 && HeroHp<HeroMaxHp; } }

        static bool Suffix(List<Direction> history, Direction[] seq,int length) {
            if(history.Count<length)return false;
            for(int i=0;i<length;i++)if(history[history.Count-length+i]!=seq[i])return false;
            return true;
        }
        static int Match(List<Direction> history) {
            for(int i=Patterns.Length-1;i>=0;i--)
                if(Suffix(history,Patterns[i],Patterns[i].Length))return i;
            return -1;
        }
        static int Damage(bool hero, int combo) {
            double amount=(hero?77:37)*(combo<0?1:Multipliers[combo])*(hero? .76:.80);
            return Math.Max(1,(int)Math.Floor(amount+.5));
        }
        public DuelEvent Resolve(Command kind, Direction dir, double roll) {
            if(Finished || (kind==Command.Heal&&!CanHeal)) return null;
            var e=new DuelEvent { Kind=kind, Direction=dir, Actor=Actor };
            bool hero=Actor==Side.Hero;
            var chain=hero?heroCombo:enemyCombo;
            if(kind==Command.Attack) {
                if(!(roll>=0 && roll<1)) throw new ArgumentOutOfRangeException(nameof(roll));
                if(!hero)enemyPrevious=dir;
                e.Hit=roll<(hero? .85:.83);
                if(e.Hit) {
                    chain.Add(dir);
                    if(chain.Count>4)chain.RemoveAt(0);
                    var combo=Match(chain);
                    if(combo>=0){ e.Combo=ComboIds[combo]; chain.Clear(); }
                    e.Amount=Math.Min(hero?EnemyHp:HeroHp,Damage(hero,combo));
                    if(hero)EnemyHp-=e.Amount;else HeroHp-=e.Amount;
                }else chain.Clear();
            }else{
                chain.Clear();
                if(kind==Command.Heal){ e.Amount=Math.Min(30,HeroMaxHp-HeroHp); HeroHp+=e.Amount; Heals--; }
            }
            e.HeroHp=HeroHp;e.EnemyHp=EnemyHp;
            if(!Finished){ Actor=hero?Side.Enemy:Side.Hero; Turn++; }
            return e;
        }
        static int Pick(double[] weights,double roll){
            double sum=0;foreach(var w in weights)sum+=w;
            double cursor=roll*sum;
            for(int i=0;i<weights.Length;i++){cursor-=weights[i];if(cursor<0)return i;}
            return weights.Length-1;
        }
        public Direction EnemyChoice(double roll) {
            if(!(roll>=0 && roll<1))throw new ArgumentOutOfRangeException(nameof(roll));
            double[] weights={3,4,3};
            if(enemyPrevious.HasValue) weights[(int)enemyPrevious.Value]*=.55;
            var finish=new List<Direction>();
            for(int i=0;i<3;i++){
                var temporary=new List<Direction>(enemyCombo){(Direction)i};
                if(Damage(false,Match(temporary))>=HeroHp)finish.Add((Direction)i);
            }
            if(finish.Count>0) return finish[Pick(finish.ConvertAll(v=>weights[(int)v]).ToArray(),roll)];
            int[] n={0,0};
            int complete=-1;
            for(int i=0;i<2;i++){
                for(int k=Patterns[i].Length-1;k>0;k--) if(Suffix(enemyCombo,Patterns[i],k)){n[i]=k;break;}
                if(n[i]==Patterns[i].Length-1)complete=i;
            }
            bool follows=n[0]>0||n[1]>0;
            double chance=follows? .32:.28;
            if(roll<chance){
                if(complete>=0)return Patterns[complete][n[complete]];
                double[] scores={0,0};
                for(int i=0;i<2;i++) if(!follows||n[i]>0)scores[i]=(1.0+n[i]*n[i]*3)/(1+Patterns[i].Length-n[i]);
                int i2=Pick(scores,roll/chance);
                return Patterns[i2][n[i2]];
            }
            return (Direction)Pick(weights,(roll-chance)/(1-chance));
        }
        public static double Progress(double age,bool liveHit,bool replay) {
            if(replay)return Math.Max(0,Math.Min(1,age/(DurationMs*ReplayScale)));
            var impact=DurationMs*Contact;
            if(liveHit&&age>=impact&&age<=impact+HitStopMs)return Contact;
            if(liveHit&&age>impact+HitStopMs)age-=HitStopMs;
            return Math.Max(0,Math.Min(1,age/DurationMs));
        }
    }
}
