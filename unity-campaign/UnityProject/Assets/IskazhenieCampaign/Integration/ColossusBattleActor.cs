using System;
using UnityEngine;
using IskazhenieCampaign.Content;

namespace IskazhenieCampaign.Integration {
    // Colossus has independent rig + clips; the Scavenger and Medic actors are untouched.
    public static class ColossusBattleActor {
        public const string Rig="colossus_ch1";
        const string Resource="ChapterOneColossus/";
        static readonly string[] Names={"ColossusIdle","ColossusAttack","ColossusHeavy","ColossusHit","ColossusDeath"};
        static readonly string[] Markers={"Head","Chest","Toe.L","Toe.R","Foot.L","Foot.R"};
        public static bool Available()=>Load(out _,out _);
        static bool Load(out GameObject prefab,out AnimationClip[] clips){
            prefab=Resources.Load<GameObject>(Resource+"Colossus");
            clips=new AnimationClip[Names.Length];
            if(!prefab||!prefab.GetComponentInChildren<SkinnedMeshRenderer>(true))return false;
            foreach(string marker in Markers)if(!Find(prefab,marker))return false;
            var found=Resources.LoadAll<AnimationClip>(Resource+"Colossus");
            for(int i=0;i<Names.Length;i++){
                string name=Names[i];
                clips[i]=Array.Find(found,c=>c.name==name||c.name.EndsWith("|"+name,StringComparison.Ordinal));
                if(!clips[i]||clips[i].length<=0f)return false;
            }
            return true;
        }

        public static bool TryInstall(EnemyRow row,Transform stage,Transform hero,GameObject original,
            out GameObject actor,out Transform target,out AnimationClip[] clips){
            actor=null;target=null;clips=null;
            if(row==null||row.nativeRig!=Rig||!stage||!hero||!original||!Load(out var prefab,out clips))return false;
            actor=UnityEngine.Object.Instantiate(prefab,stage,false);
            actor.name="Colossus";
            var root=actor.transform;
            var head=Find(actor,"Head");
            var chest=Find(actor,"Chest");
            var tl=Find(actor,"Toe.L"); var tr=Find(actor,"Toe.R");
            var fl=Find(actor,"Foot.L");var fr=Find(actor,"Foot.R");
            var up=Vector3.up;
            float headToToes=head.position.y-(tl.position.y+tr.position.y)*.5f;
            if(headToToes<=.02f){UnityEngine.Object.Destroy(actor);actor=null;return false;}
            root.localScale*=1.82f/headToToes;  // head bone, not the mesh crown, is the scale marker.
            Vector3 toes=(tl.position+tr.position)*.5f;
            var front=Vector3.ProjectOnPlane(toes-(fl.position+fr.position)*.5f,up);
            var toward=Vector3.ProjectOnPlane(hero.position-stage.position,up);
            if(front.sqrMagnitude>.00001f&&toward.sqrMagnitude>.00001f)
                root.RotateAround(toes,up,Vector3.SignedAngle(front,toward,up));
            toes=(tl.position+tr.position)*.5f;
            root.position+=stage.position-toes;
            var renderers=actor.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            var sample=new Mesh();
            var verts=new System.Collections.Generic.List<Vector3>();
            float lowest=float.PositiveInfinity;
            foreach(var r in renderers){
                if(!r.sharedMesh)continue;
                r.BakeMesh(sample,false);sample.GetVertices(verts);
                foreach(var local in verts)lowest=Mathf.Min(lowest,r.transform.TransformPoint(local).y);
            }
            UnityEngine.Object.Destroy(sample);
            if(!float.IsInfinity(lowest))root.position+=up*(stage.position.y-lowest+.0015f);
            ApplySurface(actor,renderers);
            target=new GameObject("Colossus impact target").transform;
            target.SetParent(chest,false);
            original.SetActive(false);
            return true;
        }
        static void ApplySurface(GameObject root,SkinnedMeshRenderer[] renderers){
            var bytes=Resources.Load<TextAsset>(Resource+"ColossusColor");
            var shader=Resources.Load<Shader>(Resource+"ColossusSurface");
            if(!shader||!shader.isSupported)shader=Shader.Find("Unlit/Texture");
            if(!shader||!shader.isSupported||!bytes){Debug.LogError("Colossus: missing color resource or shader.");return;}
            var color=new Texture2D(2,2,TextureFormat.RGBA32,true,false){
                name="Colossus color map",filterMode=FilterMode.Trilinear,anisoLevel=4
            };
            if(!ImageConversion.LoadImage(color,bytes.bytes,true)){
                UnityEngine.Object.Destroy(color);
                Debug.LogError("Colossus: color map failed to decode.");
                return;
            }
            var normal=Resources.Load<Texture2D>(Resource+"ColossusNormal");
            var mat=new Material(shader){name="Colossus skin and stone"};
            var props=new MaterialPropertyBlock();
            foreach(string key in new[]{"_MainTex","_ColossusAlbedo"})
                if(mat.HasProperty(key)){mat.SetTexture(key,color);props.SetTexture(key,color);}
            if(normal&&mat.HasProperty("_ColossusNormal")){
                mat.SetTexture("_ColossusNormal",normal);
                mat.SetFloat("_NormalStrength",.65f);
            }
            var surface=root.AddComponent<ColossusSurfaceLifetime>();
            surface.Owned=mat;surface.OwnedColor=color;
            foreach(var r in renderers){
                r.updateWhenOffscreen=true;
                var slots=r.sharedMaterials;
                if(slots.Length==0)slots=new Material[1];
                for(int i=0;i<slots.Length;i++)slots[i]=mat;
                r.sharedMaterials=slots;
                for(int i=0;i<slots.Length;i++)r.SetPropertyBlock(props,i);
            }
        }
        static Transform Find(GameObject root,string name){
            foreach(var t in root.GetComponentsInChildren<Transform>(true))if(t.name==name)return t;
            return null;
        }
    }
}
