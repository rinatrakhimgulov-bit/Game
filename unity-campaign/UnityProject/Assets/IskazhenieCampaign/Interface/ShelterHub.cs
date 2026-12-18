using UnityEngine;
using IskazhenieCampaign.Profile;

namespace IskazhenieCampaign.Interface {
    // All coordinates are relative to the background plate, never to the cropped screen.
    internal static class ShelterHub {
        internal enum Destination {None,Arena,Hero,Shop,Gear,Recovery,Training,Title,Settings}
        const float Width=1672f,Height=941f;
        static readonly Color Ink=new Color(.91f,.86f,.76f);
        static readonly Color Soft=new Color(.79f,.75f,.66f);
        static readonly Color Brass=new Color(.74f,.52f,.29f);
        static readonly Color Gold=new Color(.95f,.65f,.26f);
        static GUIStyle heading,label,sub,center,command,big;

        internal static Destination Draw(Texture2D backdrop,CampaignProfile profile,bool chooseChapter){
            Init();
            var old=GUI.matrix;var oldColor=GUI.color;
            float w=Screen.width,h=Screen.height;
            if(w<=0f||h<=0f)return Destination.None;
            GUI.color=Color.white;
            try {
                Paint(new Rect(0,0,w,h),Color.black);
                float zoom=Mathf.Min(w/Width,h/Height);
                GUI.matrix=old*Matrix4x4.TRS(new Vector3((w-Width*zoom)*.5f,(h-Height*zoom)*.5f,0f),
                    Quaternion.identity,new Vector3(zoom,zoom,1f));
                GUI.DrawTexture(new Rect(0,0,Width,Height),backdrop,ScaleMode.StretchToFill);
                Paint(new Rect(0,0,1672,75),new Color(.045f,.046f,.042f,.97f));
                Paint(new Rect(0,74,1672,1),new Color(.38f,.29f,.19f,.8f));
                GUI.Label(new Rect(34,2,330,43),"УБЕЖИЩЕ",heading);
                GUI.Label(new Rect(36,43,360,25),$"СЕКТОР 01   ·   УР. {profile.Level}",sub);
                GUI.Label(new Rect(705,12,175,48),$"{profile.hp}/{profile.MaxHp} HP",center);
                GUI.Label(new Rect(892,12,226,48),$"ЭНЕРГИЯ {profile.energy}/100",center);
                GUI.Label(new Rect(1133,12,125,48),$"{profile.credits} CR",center);
                Paint(new Rect(887,18,1,35),Brass);
                Paint(new Rect(1120,18,1,35),Brass);
                Destination target=Destination.None;
                if(Button(new Rect(1285,12,193,51),"‹ ГЛАВНОЕ МЕНЮ",false))target=Destination.Title;
                if(Button(new Rect(1490,12,149,51),"НАСТРОЙКИ",false))target=Destination.Settings;

                Paint(new Rect(1040,372,250,214),new Color(.04f,.035f,.028f,.72f));
                GUI.Label(new Rect(1040,380,250,67),"АРЕНА",big);
                Paint(new Rect(1082,451,168,2),Brass);
                GUI.Label(new Rect(1040,455,250,42),chooseChapter?"ГЛАВЫ":"ГЛАВА 1",center);
                if(Button(new Rect(1062,510,206,57),"К БОЯМ",true))target=Destination.Arena;

                if(Card(42,270,"МОЙ ГЕРОЙ","Профиль · Рюкзак",0))target=Destination.Hero;
                if(Card(326,309,"МАГАЗИН","Продукты · Медикаменты",1))target=Destination.Shop;
                if(Card(649,323,"СНАРЯЖЕНИЕ","Экипировка · Оружие",2))target=Destination.Gear;
                if(Card(986,293,"МЕДПУНКТ","Восстановление HP",3))target=Destination.Recovery;
                if(Button(new Rect(42,854,236,55),"ТРЕНИРОВКА",false))target=Destination.Training;
                return target;
            }finally{
                GUI.matrix=old;GUI.color=oldColor;
            }
        }

        static bool Card(int x,int w,string name,string detail,int icon){
            var box=new Rect(x,746,w,92);
            bool clicked=Panel(box,false);
            var col=new Color(.96f,.72f,.41f,.9f);
            Paint(new Rect(x+16,763,54,54),new Color(.17f,.12f,.075f,.9f));
            Icon(x+16,763,icon,col);
            GUI.Label(new Rect(x+83,757,w-91,36),name,label);
            Paint(new Rect(x+84,793,w-103,2),Brass);
            GUI.Label(new Rect(x+84,797,w-91,29),detail,sub);
            return clicked;
        }

        static void Icon(int x,int y,int kind,Color col){
            switch(kind){
                case 0:
                    Paint(new Rect(x+20,y+9,14,16),col);
                    Paint(new Rect(x+13,y+29,28,13),col);
                    break;
                case 1:
                    Paint(new Rect(x+11,y+17,32,5),col);
                    Paint(new Rect(x+11,y+25,32,17),col);
                    Paint(new Rect(x+24,y+27,6,6),new Color(.22f,.13f,.06f));
                    break;
                case 2:
                    Paint(new Rect(x+8,y+13,11,15),col);
                    Paint(new Rect(x+35,y+13,11,15),col);
                    Paint(new Rect(x+19,y+13,16,30),col);
                    Paint(new Rect(x+26,y+16,2,25),new Color(.22f,.13f,.06f));
                    break;
                default:
                    Paint(new Rect(x+22,y+10,10,34),col);
                    Paint(new Rect(x+10,y+22,34,10),col);
                    break;
            }
        }

        static bool Button(Rect rect,string text,bool primary){
            bool clicked=Panel(rect,primary);
            GUI.Label(rect,text,primary?command:center);
            return clicked;
        }
        static bool Panel(Rect rect,bool primary){
            var evt=Event.current;
            bool hover=evt!=null&&rect.Contains(evt.mousePosition);
            Paint(rect,primary?(hover?new Color(1f,.77f,.41f):Gold):Brass);
            Paint(new Rect(rect.x+1,rect.y+1,rect.width-2,rect.height-2),
                primary?(hover?new Color(1f,.77f,.41f):Gold):
                hover?new Color(.20f,.145f,.09f,.99f):new Color(.068f,.061f,.05f,.98f));
            return GUI.Button(rect,GUIContent.none,GUIStyle.none);
        }
        static void Paint(Rect r,Color color){
            var previous=GUI.color;
            GUI.color=color;
            GUI.DrawTexture(r,Texture2D.whiteTexture);
            GUI.color=previous;
        }
        static GUIStyle Style(int size,Color text,TextAnchor anchor,bool bold){
            var s=new GUIStyle(GUI.skin.label){fontSize=size,alignment=anchor,wordWrap=false,
                fontStyle=bold?FontStyle.Bold:FontStyle.Normal,padding=new RectOffset(0,0,0,0)};
            s.normal.textColor=text;s.hover.textColor=text;s.active.textColor=text;s.focused.textColor=text;
            return s;
        }
        static void Init(){
            if(heading!=null)return;
            heading=Style(34,Ink,TextAnchor.MiddleLeft,true);
            label=Style(25,Ink,TextAnchor.MiddleLeft,true);
            sub=Style(19,Soft,TextAnchor.MiddleLeft,false);
            center=Style(21,Ink,TextAnchor.MiddleCenter,true);
            command=Style(29,new Color(.12f,.08f,.041f),TextAnchor.MiddleCenter,true);
            big=Style(51,Ink,TextAnchor.MiddleCenter,true);
        }
    }
}
