from pathlib import Path
root=Path(__file__).resolve().parent.parent/'UnityProject'/'Assets'
p=root/'IskazhenieSurvivor'/'Runtime'/'TurnDuel.cs'
p.write_text(p.read_text().replace('public enum Command { Attack, Heal, Timeout }','public enum Command { Attack, Heal, Timeout, Food, Power, Guard }'))
p=root/'IskazhenieFieldHit'/'Runtime'/'FieldHitDuel.cs'
s=p.read_text()
fix={
'using IskazhenieSurvivor;':'using IskazhenieSurvivor;\nusing IskazhenieCampaign.Integration;',
'        TurnDuel rules;':'        IFieldRules rules;\n        public bool campaignScene;',
'rules=new TurnDuel(); active=last=null; now=start=enemyAt=0; deadline=TurnDuel.TurnMs;':'rules=DuelRulesBridge.Open(campaignScene); active=last=null; now=start=enemyAt=0; deadline=rules.TurnTime;',
'            active=last=evt; start=now; deadline=now+TurnDuel.TurnMs;':'            active=last=evt; start=now; deadline=now+rules.TurnTime;',
'label=evt.Kind==Command.Timeout?"Время вышло":evt.Kind==Command.Heal?"Аптечка: +"+evt.Amount+" HP":':'label=evt.Kind==Command.Timeout?"Время вышло":evt.Kind==Command.Heal?"Аптечка: +"+evt.Amount+" HP":\n                evt.Kind==Command.Food?"Паёк: +"+evt.Amount+" HP":evt.Kind==Command.Power?"Стимулятор":evt.Kind==Command.Guard?"Щит":',
'else enemyAt=now+TurnDuel.EnemyDelayMs;':'else enemyAt=now+rules.EnemyDelay;',
'''            GUI.Box(new Rect(8,8,w-16,65),"ИСКАЖЕНИЕ · ВЫЖИВШИЙ / ЭФФЕКТ УДАРА V2.15");
            GUI.Label(new Rect(20,33,w-40,25),$"Выживший {heroHp}/{TurnDuel.HeroMaxHp}  ·  Падальщик {foeHp}/{TurnDuel.EnemyMaxHp}");''':'''            GUI.Box(new Rect(8,8,w-16,65),rules.Campaign?"ИСКАЖЕНИЕ · "+(CampaignSession.Active.Zone?.name??"Арена"):"ИСКАЖЕНИЕ · ЭФФЕКТ УДАРА V2.15");
            GUI.Label(new Rect(20,33,w-40,25),$"{(rules.Campaign?CampaignSession.Profile.name:"Выживший")} {heroHp}/{rules.HeroLimit}  ·  Падальщик {foeHp}/{rules.EnemyLimit}");''',
'''            GUI.enabled=PlayerTurn()&&rules.CanHeal;
            if(GUI.Button(new Rect(12,h-76,bw,30),"Аптечка ×"+rules.Heals))Begin(Command.Heal,Direction.Center);
            GUI.enabled=!paused&&active==null&&last!=null;
            if(GUI.Button(new Rect(16+bw,h-76,bw,30),"Повтор ×2,7")){
                ClearHitArt();active=last;replay=true;start=replayStart=now;
            }
            GUI.enabled=true;
            if(GUI.Button(new Rect(20+2*bw,h-76,bw,30),paused?"Продолжить":"Пауза"))paused=!paused;
            if(GUI.Button(new Rect(12,h-40,bw,30),"Новый бой"))ResetFight();''':'''            if(rules.Campaign){
                float cell=(w-32)/4;
                CampaignItem(new Rect(12,h-76,cell,30),Command.Heal,"Аптечка");
                CampaignItem(new Rect(16+cell,h-76,cell,30),Command.Food,"Паёк");
                CampaignItem(new Rect(20+cell*2,h-76,cell,30),Command.Power,"Стимулятор");
                CampaignItem(new Rect(24+cell*3,h-76,cell,30),Command.Guard,"Щит");
                GUI.enabled=rules.Finished&&active==null;
                if(GUI.Button(new Rect(12,h-40,bw,30),"Результат боя")){
                    GUI.enabled=true;GUI.matrix=old;CampaignSession.Finish();return;
                }
                GUI.enabled=!paused&&active==null&&last!=null;
                if(GUI.Button(new Rect(16+bw,h-40,bw,30),"Повтор ×2,7")){
                    ClearHitArt();active=last;replay=true;start=replayStart=now;
                }
                GUI.enabled=true;
                if(GUI.Button(new Rect(20+2*bw,h-40,bw,30),paused?"Продолжить":"Пауза"))paused=!paused;
            }else{
                GUI.enabled=PlayerTurn()&&rules.CanUse(Command.Heal);
                if(GUI.Button(new Rect(12,h-76,bw,30),"Аптечка ×"+rules.Count(Command.Heal)))Begin(Command.Heal,Direction.Center);
                GUI.enabled=!paused&&active==null&&last!=null;
                if(GUI.Button(new Rect(16+bw,h-76,bw,30),"Повтор ×2,7")){
                    ClearHitArt();active=last;replay=true;start=replayStart=now;
                }
                GUI.enabled=true;
                if(GUI.Button(new Rect(20+2*bw,h-76,bw,30),paused?"Продолжить":"Пауза"))paused=!paused;
                if(GUI.Button(new Rect(12,h-40,bw,30),"Новый бой"))ResetFight();
            }
            GUI.enabled=true;''',
'        void OnGUI(){':'''        void CampaignItem(Rect rect,Command item,string name){
            GUI.enabled=PlayerTurn()&&rules.CanUse(item);
            if(GUI.Button(rect,name+" ×"+rules.Count(item)))Begin(item,Direction.Center);
        }
        void OnGUI(){'''
}
for a,b in fix.items():
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
p.write_text(s)
