using System;
using UnityEngine;
using IskazhenieCampaign.Content;

namespace IskazhenieCampaign.Integration {
    // The pilot uses its own actor and clips. Existing duels keep the original scene actor.
    public static class CampaignEnemyModels {
        public const string Medic = "medic_ch1";
        const string Resource = "ChapterOneMedic/Medic";
        static readonly string[] Names = {"MedicIdle", "MedicAttack", "MedicHeavy", "MedicHit", "MedicDeath"};

        public static bool Available(EnemyRow enemy) {
            if(enemy==null)return false;
            if(enemy.nativeRig=="scavenger")return true;
            if(enemy.nativeRig==ColossusBattleActor.Rig)return ColossusBattleActor.Available();
            if(enemy.nativeRig!=Medic)return false;
            return Load(out _,out _);
        }

        static bool Load(out GameObject prefab,out AnimationClip[] clips) {
            prefab=Resources.Load<GameObject>(Resource);
            clips=new AnimationClip[Names.Length];
            if(!prefab || !prefab.GetComponentInChildren<SkinnedMeshRenderer>(true))return false;
            foreach(string marker in new[]{"Head","Chest","Toe.L","Toe.R","Foot.L","Foot.R"})
                if(!Find(prefab,marker))return false;
            var found=Resources.LoadAll<AnimationClip>(Resource);
            for(int i=0;i<Names.Length;i++){
                string name=Names[i];
                clips[i]=Array.Find(found,c=>c.name==name || c.name.EndsWith("|"+name,StringComparison.Ordinal));
                if(!clips[i]||clips[i].length<=0f)return false;
            }
            return true;
        }

        public static bool TryInstall(EnemyRow row,Transform stage,Transform hero,GameObject original,
            out GameObject actor,out Transform target,out AnimationClip[] clips) {
            actor=null;target=null;clips=null;
            if(row==null||row.nativeRig!=Medic||!stage||!hero||!original||!Load(out var prefab,out clips))return false;
            actor=UnityEngine.Object.Instantiate(prefab,stage,false);
            actor.name="Infected Medic";
            var actorRoot=actor.transform;
            var skull=Find(actor,"Head");
            var chest=Find(actor,"Chest");
            var left=Find(actor,"Toe.L");
            var right=Find(actor,"Toe.R");
            var lFoot=Find(actor,"Foot.L");
            var rFoot=Find(actor,"Foot.R");
            if(!skull||!chest||!left||!right||!lFoot||!rFoot){
                UnityEngine.Object.Destroy(actor);actor=null;return false;
            }
            var up=Vector3.up;
            var toes=(left.position+right.position)*.5f;
            var feet=(lFoot.position+rFoot.position)*.5f;
            float height=skull.position.y-toes.y;
            if(height<=.01f){UnityEngine.Object.Destroy(actor);actor=null;return false;}
            actorRoot.localScale*=1.43f/height;
            toes=(left.position+right.position)*.5f;
            feet=(lFoot.position+rFoot.position)*.5f;
            var current=Vector3.ProjectOnPlane(toes-feet,up);
            var toward=Vector3.ProjectOnPlane(hero.position-stage.position,up);
            if(current.sqrMagnitude>.000001f&&toward.sqrMagnitude>.000001f)
                actorRoot.RotateAround(toes,up,Vector3.SignedAngle(current,toward,up));
            toes=(left.position+right.position)*.5f;
            actorRoot.position+=stage.position-toes+up*.044f;
            AssignMedicSurface(actor,original);
            target=new GameObject("Medic impact target").transform;
            target.SetParent(chest,false);
            original.SetActive(false);
            return true;
        }

        static void AssignMedicSurface(GameObject actor,GameObject original){
            const string maps="ChapterOneMedic/";
            var pipeline=UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline;
            var shader=Shader.Find(pipeline==null?"Standard":"Universal Render Pipeline/Lit");
            if(!shader||!shader.isSupported){
                foreach(var r in original.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                    foreach(var sample in r.sharedMaterials){
                        if(!sample||!sample.shader||!sample.shader.isSupported)continue;
                        if(!sample.HasProperty("_MainTex")&&!sample.HasProperty("_BaseMap"))continue;
                        shader=sample.shader;break;
                    }
                    if(shader&&shader.isSupported)break;
                }
            }
            if(!shader||!shader.isSupported)shader=Shader.Find("Unlit/Texture");
            if(!shader||!shader.isSupported){
                Debug.LogError("Medic material: no supported shader found.");
                return;
            }

            // Prefer a decoded backup channel, independent of the model's PNG or material import settings.
            Texture2D owned=null;
            var backup=Resources.Load<TextAsset>(maps+"MedicBaseFallback");
            if(backup){
                owned=new Texture2D(2,2,TextureFormat.RGBA32,true,false){name="Medic base color decoded"};
                if(!ImageConversion.LoadImage(owned,backup.bytes,true)){
                    UnityEngine.Object.Destroy(owned);
                    owned=null;
                }
            }
            var albedo=owned?owned:Resources.Load<Texture2D>(maps+"MedicBase");
            var normal=Resources.Load<Texture2D>(maps+"MedicNormal");
            var metal=Resources.Load<Texture2D>(maps+"MedicMetalSmooth");
            var mat=new Material(shader){name="Medic textured material"};
            var tint=albedo?Color.white:new Color(.37f,.32f,.28f);
            var props=new MaterialPropertyBlock();
            SwapTexture(mat,props,"_MainTex",albedo);
            SwapTexture(mat,props,"_BaseMap",albedo);
            SwapTexture(mat,props,"_BaseColorMap",albedo);
            SetTint(mat,props,"_Color",tint);
            SetTint(mat,props,"_BaseColor",tint);
            if(mat.HasProperty("_Glossiness"))mat.SetFloat("_Glossiness",.21f);
            if(mat.HasProperty("_Smoothness"))mat.SetFloat("_Smoothness",.31f);
            if(mat.HasProperty("_GlossMapScale"))mat.SetFloat("_GlossMapScale",.58f);
            if(mat.HasProperty("_Metallic"))mat.SetFloat("_Metallic",.02f);
            if(normal&&mat.HasProperty("_BumpMap")){
                mat.SetTexture("_BumpMap",normal);mat.EnableKeyword("_NORMALMAP");
                if(mat.HasProperty("_BumpScale"))mat.SetFloat("_BumpScale",.78f);
            }
            if(metal&&mat.HasProperty("_MetallicGlossMap")){
                mat.SetTexture("_MetallicGlossMap",metal);
                mat.EnableKeyword(shader.name=="Standard"?"_METALLICGLOSSMAP":"_METALLICSPECGLOSSMAP");
            }
            var lifetime=actor.AddComponent<CampaignEnemySurface>();
            lifetime.Owned=mat;lifetime.OwnedColor=owned;
            foreach(var r in actor.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                r.updateWhenOffscreen=true;
                var slots=r.sharedMaterials;
                if(slots.Length==0)slots=new Material[1];
                for(int i=0;i<slots.Length;i++)slots[i]=mat;
                r.sharedMaterials=slots;
                for(int i=0;i<slots.Length;i++)r.SetPropertyBlock(props,i);
            }
            if(!albedo)Debug.LogError("Medic material: base color unavailable; verify the Assets folder was copied.");
            else Debug.Log($"Medic material: {shader.name}, {albedo.width}x{albedo.height} color map.");
        }
        static void SwapTexture(Material mat,MaterialPropertyBlock props,string slot,Texture2D texture){
            if(!texture||!mat.HasProperty(slot))return;
            mat.SetTexture(slot,texture);props.SetTexture(slot,texture);
        }
        static void SetTint(Material mat,MaterialPropertyBlock props,string slot,Color tint){
            if(!mat.HasProperty(slot))return;
            mat.SetColor(slot,tint);props.SetColor(slot,tint);
        }

        static Transform Find(GameObject root,string name){
            foreach(var t in root.GetComponentsInChildren<Transform>(true))
                if(t.name==name)return t;
            return null;
        }
    }

}
