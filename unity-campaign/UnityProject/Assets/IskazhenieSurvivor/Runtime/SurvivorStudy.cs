using UnityEngine;

namespace IskazhenieSurvivor {
    public sealed class SurvivorStudy : MonoBehaviour {
        public GameObject model;
        public Camera orbit;
        public AnimationClip[] clips;
        public Transform hip,heel,hand,shoulderL,shoulderR;
        public Renderer gear;
        static readonly string[] Names={"Покой","Верх","Центр","Низ","Комбо ↑","Комбо →","Комбо ↓"};
        float angle, phase, speed=1f, zoom=1f;
        int selected;
        bool playing=true, bag=true;
        Vector3 planted,axis;
        void Start(){
            clips[0].SampleAnimation(model,0);
            planted=heel.position;
            axis=ShoulderAxis();
        }
        Vector3 ShoulderAxis(){return Vector3.ProjectOnPlane(shoulderL.position-shoulderR.position,Vector3.up);}
        void LateUpdate(){
            float duration=selected==0?3.52f:TurnDuel.DurationMs*.001f;
            if(playing)phase=Mathf.Repeat(phase+Time.unscaledDeltaTime*speed/duration,1);
            var clip=clips[selected];
            clip.SampleAnimation(model,clip.length*phase);
            if(gear)gear.enabled=bag;
            float aspect=Mathf.Max(.12f,orbit.aspect);
            float baseSize=Mathf.Max(1.34f,1.10f/aspect);
            var center=new Vector3(selected==0? .08f:.46f,.92f-.135f*baseSize*zoom,0f);
            orbit.orthographicSize=baseSize*zoom;
            orbit.transform.position=center+Quaternion.AngleAxis(angle,Vector3.up)*new Vector3(0,.35f,-6f);
            orbit.transform.LookAt(center);
        }
        void StepTo(float value){phase=value;playing=false;}
        void OnGUI(){
            float scale=Mathf.Max(.45f,Mathf.Min(Screen.width/860f,Screen.height/590f));
            GUI.matrix=Matrix4x4.Scale(new Vector3(scale,scale,1f));
            float width=Screen.width/scale, h=Screen.height/scale;
            GUI.Box(new Rect(8,6,width-16,47),"");
            int choice=GUI.Toolbar(new Rect(13,11,width-26,36),selected,Names);
            if(choice!=selected){selected=choice;phase=0;playing=true;}
            GUI.Box(new Rect(8,h-129,width-16,121),"");
            if(GUI.Button(new Rect(15,h-122,95,31),playing?"Пауза":"Пуск"))playing=!playing;
            if(GUI.Button(new Rect(116,h-122,75,31),speed==1f?"×1":"×0,25"))speed=speed==1f? .25f:1f;
            if(GUI.Button(new Rect(197,h-122,89,31),"Старт"))StepTo(0);
            if(GUI.Button(new Rect(292,h-122,85,31),"Шаг")){if(selected==0)selected=2;StepTo(.21f);}
            if(GUI.Button(new Rect(383,h-122,91,31),"Контакт")){if(selected==0)selected=2;StepTo((float)TurnDuel.Contact);}
            if(GUI.Button(new Rect(480,h-122,86,31),"Возврат")){if(selected==0)selected=2;StepTo(.73f);}
            bag=GUI.Toggle(new Rect(580,h-116,100,28),bag,"Сумка");
            GUI.Label(new Rect(681,h-117,150,26),$"Фаза {phase*100:F1} %");
            float next=GUI.HorizontalSlider(new Rect(17,h-82,width-34,18),phase,0f,1f);
            if(Mathf.Abs(phase-next)>.0001f)StepTo(next);
            GUI.Label(new Rect(16,h-57,96,24),"Ракурс");
            angle=GUI.HorizontalSlider(new Rect(80,h-54,201,23),angle,-180f,180f);
            if(GUI.Button(new Rect(292,h-62,85,29),"Арена")){angle=0;zoom=1;}
            GUI.Label(new Rect(392,h-57,95,24),"Масштаб");
            zoom=GUI.HorizontalSlider(new Rect(464,h-54,122,22),zoom,.57f,1.45f);
            GUI.Label(new Rect(601,h-60,width-610,28),$"Плечи {Vector3.SignedAngle(axis,ShoulderAxis(),Vector3.up):F0}°   Таз {hip.position.y:F2} м");
            GUI.Label(new Rect(16,h-32,width-36,24),$"Смещение правой стопы {Vector3.Distance(planted,heel.position)*1000:F2} мм     Высота кисти {hand.position.y:F2} м");
        }
    }
}
