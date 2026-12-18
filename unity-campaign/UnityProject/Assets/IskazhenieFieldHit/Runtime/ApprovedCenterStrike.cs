using System;
using UnityEngine;

namespace IskazhenieFieldHit {
    // Approved Blender performance relative to the original CenterSlash FBX.
    // Restore the base pose between frames; never stack the old procedural offsets.
    public sealed class ApprovedCenterStrike {
        const int Components=7;
        [Serializable] sealed class Track {
            public int schema;
            public float span;
            public string[] names;
            public float[] pelvis,hand,toe;
            public Sample[] frames;
        }
        [Serializable] sealed class Sample { public float[] v; }

        readonly Track track;
        readonly Transform[] bones;
        readonly Vector3[] basePositions,localPositions;
        readonly Quaternion[] baseRotations,localRotations;
        readonly Vector3 x,y,z;
        readonly Quaternion sceneBasis,sceneBasisInverse;
        readonly bool mirrored;
        readonly float units;
        bool applied;

        ApprovedCenterStrike(Track track,Transform[] bones,Vector3 x,Vector3 y,Vector3 z,float units){
            this.track=track;this.bones=bones;
            this.x=x;this.y=y;this.z=z;this.units=units;
            sceneBasis=Quaternion.LookRotation(z,y);
            sceneBasisInverse=Quaternion.Inverse(sceneBasis);
            mirrored=Vector3.Dot(sceneBasis*Vector3.right,x)<0f;
            basePositions=new Vector3[bones.Length];localPositions=new Vector3[bones.Length];
            baseRotations=new Quaternion[bones.Length];localRotations=new Quaternion[bones.Length];
        }
        Vector3 ToWorld(float a,float b,float c){return units*(x*a+y*b+z*c);}
        static bool ValidNumber(float f){return !float.IsNaN(f)&&!float.IsInfinity(f);}
        static bool Point(float[] v){return v!=null&&v.Length==3&&ValidNumber(v[0])&&ValidNumber(v[1])&&ValidNumber(v[2]);}

        // Called with the unmodified source clip sampled at t=0. Align from actual
        // physical landmarks rather than assuming an FBX axis convention.
        public static ApprovedCenterStrike Load(Func<string,Transform> find,string trackName){
            var file=Resources.Load<TextAsset>(trackName);
            if(!file)return null;
            Track t;
            try { t=JsonUtility.FromJson<Track>(file.text); }
            catch(ArgumentException e){Debug.LogWarning("Approved center strike: "+e.Message);return null;}
            if(t==null||t.schema!=1||!ValidNumber(t.span)||t.span<.1f||
                t.names==null||t.names.Length!=11||t.frames==null||t.frames.Length!=101||
                !Point(t.pelvis)||!Point(t.hand)||!Point(t.toe))return null;
            var bones=new Transform[t.names.Length];
            for(int i=0;i<bones.Length;i++){
                bones[i]=find(t.names[i]);if(!bones[i])return null;
                for(int j=0;j<i;j++)if(bones[i]==bones[j]||bones[j].IsChildOf(bones[i]))return null;
            }
            foreach(var frame in t.frames){
                if(frame==null||frame.v==null||frame.v.Length!=bones.Length*Components)return null;
                for(int i=0;i<frame.v.Length;i++)if(!ValidNumber(frame.v[i]))return null;
            }
            var fr=find("foot_r");var fl=find("foot_l");var tr=find("ball_r");
            var hip=find("pelvis");var hand=find("hand_r");
            if(!fr||!fl||!tr||!hip||!hand)return null;
            var across=Vector3.ProjectOnPlane(fl.position-fr.position,Vector3.up);
            var extent=across.magnitude;
            if(extent<.1f)return null;
            var x=across/extent;
            var z=Vector3.Cross(x,Vector3.up);
            if(Vector3.Dot(z,tr.position-fr.position)<0f)z=-z;
            var player=new ApprovedCenterStrike(t,bones,x,Vector3.up,z,extent/t.span);
            bool Near(Transform b,float[] expected){
                return Vector3.Distance(b.position-fr.position,player.ToWorld(expected[0],expected[1],expected[2]))<=.065f;
            }
            if(!Near(hip,t.pelvis)||!Near(hand,t.hand)||!Near(tr,t.toe)){
                Debug.LogWarning("Approved center strike: this Survivor rig does not match the capture.");
                return null;
            }
            Debug.Log("Approved strike: "+trackName+", 101 poses, calibrated.");
            return player;
        }
        public void Clear(){
            if(!applied)return;
            for(int i=0;i<bones.Length;i++)if(bones[i]){
                bones[i].localPosition=localPositions[i];
                bones[i].localRotation=localRotations[i];
            }
            applied=false;
        }
        Quaternion WorldRotation(float[] keys,int n){
            var q=new Quaternion(keys[n+3],mirrored?-keys[n+4]:keys[n+4],
                mirrored?-keys[n+5]:keys[n+5],keys[n+6]);
            return sceneBasis*q*sceneBasisInverse;
        }
        public void Apply(float phase){
            float sample=Mathf.Clamp01(phase)*(track.frames.Length-1);
            int i0=Mathf.FloorToInt(sample),i1=Mathf.Min(i0+1,track.frames.Length-1);
            float alpha=sample-i0;
            var a=track.frames[i0].v;var b=track.frames[i1].v;
            for(int j=0;j<bones.Length;j++){
                basePositions[j]=bones[j].position;baseRotations[j]=bones[j].rotation;
                localPositions[j]=bones[j].localPosition;localRotations[j]=bones[j].localRotation;
            }
            applied=true;
            for(int j=0;j<bones.Length;j++){
                int n=j*Components;
                var translation=ToWorld(Mathf.Lerp(a[n],b[n],alpha),
                    Mathf.Lerp(a[n+1],b[n+1],alpha),Mathf.Lerp(a[n+2],b[n+2],alpha));
                var rotation=Quaternion.Slerp(WorldRotation(a,n),WorldRotation(b,n),alpha);
                bones[j].SetPositionAndRotation(basePositions[j]+translation,rotation*baseRotations[j]);
            }
        }
    }
}
