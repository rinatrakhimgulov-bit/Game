using System;
using UnityEngine;
using UnityEngine.SceneManagement;
using IskazhenieCampaign.Content;
using IskazhenieCampaign.Core;
using IskazhenieCampaign.Profile;

namespace IskazhenieCampaign.Integration {
    public sealed class BattleReport {
        public bool Win;
        public string Enemy,Zone;
        public int XP,Credits,Damage,Taken,HP;
    }
    public sealed class Run {
        public CampaignBattle Battle;
        public EnemyRow Enemy;
        public ZoneRow Zone;
        public int Damage,Taken;
        public bool Settled,Boost,Test;
    }
    public static class CampaignSession {
        public const string HomeScene="IskazhenieCampaign";
        public const string BattleScene="IskazhenieCampaignBattle";
        public static Catalog Content {get;private set;}
        public static CampaignProfile Profile {get;private set;}
        public static Run Active {get;private set;}
        public static BattleReport Report {get;private set;}
        public static bool Ready=>Content!=null&&Profile!=null;
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void ResetRunOnPlay(){
            Active=null;
            Report=null;
        }
        public static void ResetAbandonedRunInMenu(){
            if(SceneManager.GetActiveScene().name==HomeScene)Active=null;
        }
        public static void Load(){
            if(Content==null){
                TextAsset a=Resources.Load<TextAsset>("AstraCampaign");
                if(!a)throw new InvalidOperationException("AstraCampaign catalog missing.");
                Content=JsonUtility.FromJson<Catalog>(a.text);
            }
            if(Profile==null)Profile=ProfileStore.Load();
            Progression.Refresh(Profile,ProfileStore.UtcNow());
        }
        public static void New(string name){
            Load();Profile=ProfileStore.New();Profile.name=name;Active=null;Report=null;ProfileStore.Save(Profile);
        }
        public static bool CanEnter(EnemyRow e,out string reason){
            reason="";
            if(!Ready||e==null||!Content.ChapterOpen(e.chapter,Profile.Level))reason="Глава ещё не открыта.";
            else if(!CampaignEnemyModels.Available(e))reason="Боевая модель ещё не перенесена.";
            else if(Active!=null)reason="Пока идёт бой.";
            else if(Profile.hp==0)reason="Сначала восстанови здоровье в медпункте.";
            else if(Profile.energy<Progression.EnergyCost)reason="Для боя нужно 5 энергии.";
            return reason.Length==0;
        }
        public static bool Enter(EnemyRow e,out string reason){
            Load();if(!CanEnter(e,out reason))return false;
            if(!Application.CanStreamedLevelBeLoaded(BattleScene)){reason="Сцена арены ещё не собрана. Запусти сборку кампании в меню Unity.";return false;}
            if(e.places==null||e.places.Length==0){reason="Для этого противника ещё нет локации.";return false;}
            var zone=Content.Zone(e.places[UnityEngine.Random.Range(0,e.places.Length)]);
            bool boost=Training.Active(Profile,ProfileStore.UtcNow());
            var stats=Progression.HeroStats(Profile,Content);
            if(boost){stats.hp+=Training.BonusHP;stats.attack+=Training.BonusAttack;}
            var h=new Combatant(stats,Profile.hp+(boost?Training.BonusHP:0));
            var f=new Combatant(e.stats,e.stats.hp);
            Active=new Run{Enemy=e,Zone=zone,Boost=boost,Battle=new CampaignBattle(h,f,Content.Patterns(e),Content.Policy(e.policy),Content.rules)};
            Report=null;if(!Active.Test){Profile.energy-=Progression.EnergyCost;ProfileStore.Save(Profile);}
            SceneManager.LoadScene(BattleScene);return true;
        }
        public const int ArenaTestHP=1000;
        public static bool IsArenaTest=>Active!=null&&Active.Test;
        public static bool CanEnterArenaTest(EnemyRow e){
            return Ready&&e!=null&&Active==null&&
                Content.ChapterOpen(e.chapter,Profile.Level)&&CampaignEnemyModels.Available(e)&&
                Application.CanStreamedLevelBeLoaded(BattleScene);
        }
        public static bool EnterArenaTest(EnemyRow e){
            Load();
            if(!CanEnterArenaTest(e))return false;
            var zone=e.places!=null&&e.places.Length>0?Content.Zone(e.places[0]):null;
            var run=new Run{Enemy=e,Zone=zone,Test=true};
            run.Battle=NewArenaTestBattle(run);
            Active=run;Report=null;
            SceneManager.LoadScene(BattleScene);
            return true;
        }
        static CampaignBattle NewArenaTestBattle(Run run){
            var stats=Progression.HeroStats(Profile,Content);
            stats.hp=ArenaTestHP;
            var e=run.Enemy;
            return new CampaignBattle(new Combatant(stats,ArenaTestHP),new Combatant(e.stats,e.stats.hp),
                Content.Patterns(e),Content.Policy(e.policy),Content.rules);
        }
        public static bool RepeatArenaTest(){
            if(!IsArenaTest)return false;
            var run=Active;
            run.Battle=NewArenaTestBattle(run);run.Damage=run.Taken=0;run.Settled=false;
            return true;
        }
        public static void LeaveArenaTest(){
            if(!IsArenaTest)return;
            Active=null;Report=null;
            SceneManager.LoadScene(HomeScene);
        }
        public static bool Practice(){
            if(Active!=null||!Application.CanStreamedLevelBeLoaded(BattleScene))return false;
            Report=null;SceneManager.LoadScene(BattleScene);return true;
        }
        public static void BackFromPractice(){
            if(Active==null)SceneManager.LoadScene(HomeScene);
        }
        public static void OnAction(CampaignHit hit){
            if(Active==null||Active.Settled)return;
            if(Active.Test){
                // Keep the hit amount for the HUD/VFX, but the tester never loses HP.
                Active.Battle.Hero.HP=Active.Battle.Hero.MaxHP;
                hit.HeroHp=Active.Battle.Hero.HP;
            }
            if(hit.Input!=BattleInput.Attack)return;
            if(hit.Actor==BattleSide.Hero)Active.Damage+=hit.Amount;else Active.Taken+=hit.Amount;
        }
        public static void Finish(){
            var run=Active;
            if(run==null||run.Settled||!run.Battle.Finished)return;
            if(run.Test){LeaveArenaTest();return;}
            run.Settled=true;
            var win=run.Battle.Enemy.HP==0;
            if(win)Progression.ApplyWin(Profile,run.Enemy,Math.Max(0,run.Battle.Hero.HP-(run.Boost?Training.BonusHP:0)),run.Battle.Hero.Items,
                run.Zone!=null&&UnityEngine.Random.value<run.Zone.medChance);
            else Progression.ApplyLoss(Profile,run.Battle.Hero.Items);
            Report=new BattleReport{Win=win,Enemy=run.Enemy.name,Zone=run.Zone?.name,
                XP=win?run.Enemy.reward.xp:0,Credits=win?run.Enemy.reward.credits:0,Damage=run.Damage,Taken=run.Taken,HP=Profile.hp};
            BattleHistory.Append(Profile,new BattleHistoryEntry{
                finishedAt=ProfileStore.UtcNow(),chapter=run.Enemy.chapter,enemy=Report.Enemy,zone=Report.Zone,
                win=Report.Win,xp=Report.XP,credits=Report.Credits
            });
            Active=null;ProfileStore.Save(Profile);
            SceneManager.LoadScene(HomeScene);
        }
        public static void DismissReport(){Report=null;}
    }
}
