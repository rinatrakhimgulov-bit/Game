using System;
using UnityEngine;
using IskazhenieCampaign.Content;
using IskazhenieCampaign.Integration;
using IskazhenieCampaign.Profile;

namespace IskazhenieCampaign.Interface {
    public sealed class CampaignShell : MonoBehaviour {
        enum View {Title,Create,Hub,Chapters,Arena,Hero,Shop,Gear,Recovery,History,Training,Settings,Result}
        View view,settingsBack;
        CampaignProfile P=>CampaignSession.Profile;
        Catalog C=>CampaignSession.Content;
        Texture2D background,chapterTwoBackground,shelterBackground;
        bool shopMedicine,gearWeapons;
        bool triedChapterTwoBackground;
        GUIStyle panel,title,body,muted,menu,button,pill;
        Vector2 scroll;
        string nameInput="Выживший",status="";
        int chapter=1;
        string openDossier;
        float volume=1;
        long lastRefresh;

        void Awake(){
            CampaignSession.Load();
            background=Resources.Load<Texture2D>("MenuBackground");
            shelterBackground=Resources.Load<Texture2D>("ShelterHub");
            volume=PlayerPrefs.GetFloat("iskazhenie.campaign.volume",1);AudioListener.volume=volume;
            if(CampaignSession.Report!=null)view=View.Result;
        }
        void Update(){
            var now=ProfileStore.UtcNow();
            if(now-lastRefresh<1000)return;
            lastRefresh=now;Progression.Refresh(P,now);
        }
        void Styles(){
            if(panel!=null)return;
            panel=new GUIStyle(GUI.skin.box){padding=new RectOffset(26,26,20,20)};
            title=new GUIStyle(GUI.skin.label){fontSize=44,fontStyle=FontStyle.Bold,wordWrap=true};
            body=new GUIStyle(GUI.skin.label){fontSize=19,wordWrap=true,alignment=TextAnchor.MiddleLeft};
            muted=new GUIStyle(body){fontSize=15};muted.normal.textColor=new Color(.65f,.70f,.68f);
            menu=new GUIStyle(GUI.skin.button){fontSize=27,alignment=TextAnchor.MiddleLeft,fontStyle=FontStyle.Bold,padding=new RectOffset(17,12,8,8)};
            menu.normal.background=null;menu.hover.background=null;menu.active.background=null;menu.focused.background=null;
            menu.normal.textColor=new Color(.78f,.81f,.79f);menu.hover.textColor=new Color(1f,.98f,.90f);
            menu.active.textColor=new Color(1f,.81f,.70f);
            button=new GUIStyle(GUI.skin.button){fontSize=18,alignment=TextAnchor.MiddleLeft,wordWrap=true,padding=new RectOffset(14,12,7,7)};
            pill=new GUIStyle(GUI.skin.label){fontSize=17,fontStyle=FontStyle.Bold,wordWrap=true};
        }
        void Jump(View v){view=v;status="";scroll=Vector2.zero;openDossier=null;}
        void Save(string message){ProfileStore.Save(P);status=message;}
        bool B(string label){return GUILayout.Button(label,button,GUILayout.MinHeight(38),GUILayout.ExpandWidth(true));}
        void Note(string label){GUILayout.Label(label,muted);}
        void Nav(string label,View to){if(B(label))Jump(to);}
        Texture2D SelectMenuBackground(){
            // The chapter list, shop, and menu use the same unlock rule.
            if(!ProfileStore.Exists||!C.ChapterOpen(2,P.Level))return background;
            if(!triedChapterTwoBackground){
                triedChapterTwoBackground=true;
                chapterTwoBackground=Resources.Load<Texture2D>("MenuBackgroundChapterTwo");
            }
            return chapterTwoBackground?chapterTwoBackground:background;
        }
        void OnGUI(){
            if(!CampaignSession.Ready)return;
            if(view==View.Hub&&shelterBackground){DrawShelter();return;}
            Styles();
            var menuBackground=SelectMenuBackground();
            if(menuBackground)GUI.DrawTexture(new Rect(0,0,Screen.width,Screen.height),menuBackground,ScaleMode.ScaleAndCrop);
            else {var color=GUI.color;GUI.color=new Color(.075f,.10f,.105f);GUI.DrawTexture(new Rect(0,0,Screen.width,Screen.height),Texture2D.whiteTexture);GUI.color=color;}
            var old=GUI.matrix;
            float scale=Mathf.Max(.60f,Mathf.Min(1.45f,Mathf.Min(Screen.width/980f,Screen.height/610f)));
            GUI.matrix=Matrix4x4.Scale(new Vector3(scale,scale,1));
            float w=Screen.width/scale,h=Screen.height/scale;
            if(view==View.Title){DrawTitle(w,h);GUI.matrix=old;return;}
            float pageW=Mathf.Min(942,w-54),pageH=h-64;
            GUILayout.BeginArea(new Rect((w-pageW)*.5f,32,pageW,pageH),panel);
            GUILayout.Label(PageName(),title,GUILayout.Height(64));
            if(view!=View.Create&&view!=View.Settings)GUILayout.Label($"{P.name}     Ур. {P.Level}     {P.hp}/{P.MaxHp} HP     Энергия {P.energy}/100     {P.credits} CR",pill,GUILayout.MinHeight(27));
            if(status.Length>0)Note(status);
            scroll=GUILayout.BeginScrollView(scroll);
            switch(view){
                case View.Create: DrawCreate();break;
                case View.Hub: DrawHub();break;
                case View.Chapters: DrawChapters();break;
                case View.Arena: DrawArena();break;
                case View.History: DrawHistory();break;
                case View.Hero: DrawHero();break;
                case View.Shop: DrawShop();break;
                case View.Gear: DrawGear();break;
                case View.Recovery: DrawRecovery();break;
                case View.Training: DrawTraining();break;
                case View.Settings: DrawSettings();break;
                case View.Result: DrawResult();break;
            }
            GUILayout.EndScrollView();
            if(view!=View.Hub&&view!=View.Create&&view!=View.Settings&&view!=View.Result)
                {
                    View back=view==View.History?View.Hero:view==View.Arena&&HasChapterChoice()?View.Chapters:View.Hub;
                    if(B(back==View.Hero?"‹ Мой герой":back==View.Chapters?"‹ Главы":"‹ Убежище"))Jump(back);
                }
            GUILayout.EndArea();GUI.matrix=old;
        }
        string PageName(){
            switch(view){
                case View.Create:return "Новая игра";case View.Hub:return "Убежище";
                case View.Chapters:return "Главы";case View.Arena:return C.Chapter(chapter)?.name??"Арена";
                case View.Hero:return "Мой герой";case View.Shop:return "Магазин";case View.Gear:return "Снаряжение";
                case View.Recovery:return "Медпункт";case View.History:return "История боёв";case View.Training:return "Тренировка";
                case View.Settings:return "Настройки";case View.Result:return CampaignSession.Report?.Win==true?"Победа":"Поражение";
                default:return "Искажение";
            }
        }
        void DrawTitle(float w,float h){
            float left=w*.085f, top=h*.145f, width=Mathf.Clamp(w*.34f,270,500);
            GUI.Label(new Rect(left,top,width+55,85),"ИСКАЖЕНИЕ",title);
            float y=top+116;
            var accent=GUI.color;GUI.color=new Color(.70f,.19f,.15f);
            GUI.DrawTexture(new Rect(left-13,y+(ProfileStore.Exists?23:77),21,3),Texture2D.whiteTexture);
            GUI.color=accent;
            GUI.enabled=ProfileStore.Exists;
            if(GUI.Button(new Rect(left,y,width,49),"Продолжить",menu))Jump(View.Hub);
            GUI.enabled=true;
            if(GUI.Button(new Rect(left,y+54,width,49),"Новая игра",menu))Jump(View.Create);
            if(GUI.Button(new Rect(left,y+108,width,49),"Настройки",menu)){settingsBack=view;Jump(View.Settings);}
            if(GUI.Button(new Rect(left,y+162,width,49),"Выход",menu))Application.Quit();
        }
        void DrawCreate(){
            GUILayout.Label("Имя Выжившего",body);
            nameInput=GUILayout.TextField(nameInput,24,GUILayout.Height(35));
            if(ProfileStore.Exists)Note("Начало новой игры заменит локальное сохранение Unity. Версия Astra останется нетронутой.");
            GUI.enabled=nameInput.Trim().Length>=2;
            if(B("Создать Выжившего")){CampaignSession.New(nameInput.Trim());Jump(View.Hub);}
            GUI.enabled=true;Nav("‹ Главное меню",View.Title);
        }
        void GoToArena(){
            if(HasChapterChoice())Jump(View.Chapters);
            else {chapter=1;Jump(View.Arena);}
        }
        void DrawShelter(){
            switch(ShelterHub.Draw(shelterBackground,P,HasChapterChoice())){
                case ShelterHub.Destination.Arena: GoToArena();break;
                case ShelterHub.Destination.Hero: Jump(View.Hero);break;
                case ShelterHub.Destination.Shop: Jump(View.Shop);break;
                case ShelterHub.Destination.Gear: Jump(View.Gear);break;
                case ShelterHub.Destination.Recovery: Jump(View.Recovery);break;
                case ShelterHub.Destination.Training: Jump(View.Training);break;
                case ShelterHub.Destination.Title: Jump(View.Title);break;
                case ShelterHub.Destination.Settings: settingsBack=view;Jump(View.Settings);break;
            }
        }
        void DrawHub(){
            Note("Сектор 01 · Убежище");
            if(B(HasChapterChoice()?"Арена · выбрать главу":"Арена · Глава 1"))GoToArena();
            Nav("Мой герой",View.Hero);
            Nav("Снаряжение",View.Gear);Nav("Магазин",View.Shop);Nav("Медпункт",View.Recovery);
            Nav("Тренировка",View.Training);
            if(B("Настройки")){settingsBack=view;Jump(View.Settings);}
            Nav("‹ Главное меню",View.Title);
        }
        bool HasChapterChoice(){
            int count=0;
            foreach(var x in C.chapters)
                if(C.ChapterOpen(x.id,P.Level)&&++count>1)return true;
            return false;
        }
        void DrawChapters(){
            foreach(var x in C.chapters){
                if(!C.ChapterOpen(x.id,P.Level))continue;
                if(B($"{x.id:00}   {x.name}")){chapter=x.id;Jump(View.Arena);}
            }
        }
        void DrawArena(){
            bool hasEnemy=false;
            foreach(var e in C.enemies){
                if(e.nativeRig!="scavenger"||!C.ChapterOpen(e.chapter,P.Level)||e.chapter!=chapter)continue;
                hasEnemy=true;
                GUILayout.Label(e.name+"  ·  Ур. "+e.level,body);
                bool expanded=openDossier==e.id;
                if(expanded){
                    Note(e.description+"    Побед: "+P.Kills(e.id));
                    Note($"HP {e.stats.hp}   ATK {e.stats.attack}   Броня {e.stats.armor}%");
                }
                if(B(expanded?"Скрыть досье":"Досье"))openDossier=expanded?null:e.id;
                GUI.enabled=CampaignSession.CanEnter(e,out var reason);
                if(B("Начать бой · 5 энергии")){if(!CampaignSession.Enter(e,out reason))status=reason;}
                GUI.enabled=true;if(reason.Length>0)Note(reason);
                if(B("Тестовая дуэль · без расхода энергии и наград")&&!CampaignSession.Practice())status="Сначала собери сцену арены.";
            }
            if(!hasEnemy)Note("В этой главе пока нет готовых противников.");
        }
        void DrawHistory(){
            GUILayout.Label($"Победы: {P.wins}    Поражения: {P.losses}",pill,GUILayout.MinHeight(32));
            var history=P.battleHistory;
            if(history==null||history.Count==0){
                Note("Здесь появятся завершённые бои кампании. Тестовые дуэли не записываются.");
                return;
            }
            Note("Последние 100 боёв кампании");
            foreach(var entry in history){
                if(entry==null||!C.ChapterOpen(entry.chapter,P.Level))continue;
                GUILayout.Label((entry.win?"Победа":"Поражение")+" · "+entry.enemy,body);
                string date=DateTimeOffset.FromUnixTimeMilliseconds(entry.finishedAt).ToLocalTime().ToString("dd.MM.yyyy HH:mm");
                string zone=string.IsNullOrEmpty(entry.zone)?"":" · "+entry.zone;
                Note($"{date}  ·  Глава {entry.chapter}{zone}  ·  +{entry.xp} XP  ·  +{entry.credits} CR");
                GUILayout.Space(10);
            }
        }
        void DrawHero(){
            var s=Progression.HeroStats(P,C);
            GUILayout.Label($"{P.name}  ·  Уровень {P.Level}",body);
            Note($"Атака {s.attack}   Броня {s.armor}%   Опыт {P.xp}   Победы {P.wins}   Поражения {P.losses}");
            if(P.Level<Progression.LevelCap)Note("До следующего уровня: "+(Progression.Threshold(P.Level+1)-P.xp)+" XP");
            Note($"Рюкзак: паёк {P.items.food}, аптечка {P.items.heal}, стимулятор {P.items.power}, щит {P.items.guard}.");
            Nav("Управлять снаряжением",View.Gear);
            Nav("История боёв",View.History);
        }
        bool SectionTabs(string first,string second,bool selected){
            GUILayout.BeginHorizontal();
            if(B((selected?"":"● ")+first)&&selected){selected=false;scroll=Vector2.zero;status="";}
            if(B((selected?"● ":"")+second)&&!selected){selected=true;scroll=Vector2.zero;status="";}
            GUILayout.EndHorizontal();
            GUILayout.Space(8);
            return selected;
        }
        void DrawSupply(SupplyRow supply){
            GUI.enabled=P.credits>=supply.price;
            if(B($"{supply.name}  ·  {supply.price} CR")&&Progression.BuySupply(P,supply))Save("Куплено: "+supply.name);
            GUI.enabled=true;
            Note(supply.description);
        }
        void DrawShop(){
            bool selected=SectionTabs("Продукты","Медикаменты",shopMedicine);
            if(selected!=shopMedicine){shopMedicine=selected;GUIUtility.ExitGUI();return;}
            foreach(var supply in C.consumables){
                if(supply.id=="guard"||(shopMedicine?(supply.id!="heal"&&supply.id!="power"):supply.id!="food"))continue;
                DrawSupply(supply);
            }
        }
        void DrawGear(){
            bool selected=SectionTabs("Экипировка","Оружие",gearWeapons);
            if(selected!=gearWeapons){gearWeapons=selected;GUIUtility.ExitGUI();return;}
            foreach(var s in C.slots){
                if((s=="weapon")!=gearWeapons)continue;
                var equipped=C.Gear(P.InSlot(s));
                if(equipped!=null&&!C.ChapterOpen(equipped.chapter,P.Level))equipped=null;
                Note($"{Slot(s)}: {equipped?.name??"—"}");
            }
            GUILayout.Space(8);
            foreach(var item in C.equipment){
                if((item.slot=="weapon")!=gearWeapons||!C.ChapterOpen(item.chapter,P.Level))continue;
                bool owned=P.Owns(item.id);
                if(owned&&P.InSlot(item.slot)==item.id)continue;
                GUI.enabled=P.Level>=item.level&&(owned||P.credits>=item.price);
                string buttonText=owned?"Надеть: "+item.name:$"Купить: {item.name}  ·  ур. {item.level}  ·  {item.price} CR";
                if(B(buttonText)){
                    if(owned&&Progression.Equip(P,C,item))Save("Экипировано: "+item.name);
                    if(!owned&&Progression.Buy(P,C,item))Save("Куплено: "+item.name);
                }
                GUI.enabled=true;
            }
            if(!gearWeapons){
                foreach(var supply in C.consumables)if(supply.id=="guard")DrawSupply(supply);
            }
            Note("Параметры экипировки действуют в бою. 3D-внешность пока подготовлена для одного комплекта Выжившего.");
        }
        static string Slot(string s){switch(s){case "weapon":return "Оружие";case "armor":return "Броня";case "head":return "Голова";case "hands":return "Руки";case "legs":return "Ноги";case "feet":return "Обувь";case "backpack":return "Рюкзак";default:return "Аксессуар";}}
        void DrawRecovery(){
            GUI.enabled=P.hp==0;
            if(B("Экстренное восстановление · бесплатно")){P.hp=P.MaxHp;Save("Здоровье восстановлено.");}
            GUI.enabled=P.hp>0&&P.hp<P.MaxHp&&P.credits>=10;
            if(B("Перевязка · +30 HP за 10 CR")){P.credits-=10;P.hp=Math.Min(P.MaxHp,P.hp+30);Save("Повязка наложена.");}
            GUI.enabled=P.hp<P.MaxHp&&P.items.heal>0;
            if(B("Использовать аптечку · +30 HP")){P.items.heal--;P.hp=Math.Min(P.MaxHp,P.hp+30);Save("Аптечка использована.");}
            GUI.enabled=P.hp<P.MaxHp&&P.items.food>0;
            if(B("Съесть паёк · +15 HP")){P.items.food--;P.hp=Math.Min(P.MaxHp,P.hp+15);Save("Паёк использован.");}
            GUI.enabled=P.energy<100&&P.credits>=100;
            if(B("Восстановить 20 энергии · 100 CR")){P.credits-=100;P.energy=Math.Min(100,P.energy+20);Save("Энергия восстановлена.");}
            GUI.enabled=true;
        }
        void DrawTraining(){
            var now=ProfileStore.UtcNow();
            Note(Training.Active(P,now)?"OVERDRIVE работает: +20 атаки и +50 HP в бою.":"Тренировочный удар даёт 1% шанс включить OVERDRIVE.");
            Note("Активное время: "+(P.trainingMs/1000)+" с.");
            GUI.enabled=now-P.lastStrike>=Training.BurstMs;
            if(B("Удар по манекену")&&Training.Strike(P,now,UnityEngine.Random.value,out bool granted))
                Save(granted?"OVERDRIVE активирован.":"Удар засчитан.");
            GUI.enabled=true;
        }
        void DrawSettings(){
            GUILayout.Label("Громкость",body);
            float next=GUILayout.HorizontalSlider(volume,0f,1f);
            if(!Mathf.Approximately(next,volume)){volume=next;AudioListener.volume=volume;PlayerPrefs.SetFloat("iskazhenie.campaign.volume",volume);PlayerPrefs.Save();}
            if(B(Screen.fullScreen?"Оконный режим":"На весь экран"))Screen.fullScreen=!Screen.fullScreen;
            Nav("Назад",settingsBack);
        }
        void DrawResult(){
            var r=CampaignSession.Report;
            if(r!=null){
                GUILayout.Label(r.Enemy+" · "+r.Zone,body);
                Note($"Урон: нанесено {r.Damage}, получено {r.Taken}.");
                Note(r.Win?$"+{r.XP} XP и +{r.Credits} CR.":"Можно вернуться в убежище и восстановить здоровье.");
            }
            if(B("Вернуться в убежище")){CampaignSession.DismissReport();Jump(View.Hub);}
        }
    }
}
