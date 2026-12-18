from pathlib import Path
import gzip, hashlib, io, tarfile, time, uuid

here=Path(__file__).resolve().parent
r2=here.parent/'unity-duel-full/ISKAZHENIE_Duel_R2.unitypackage'
with tarfile.open(r2,'r:gz') as t:
    member=next(m for m in t.getmembers() if m.name.endswith('/pathname') and t.extractfile(m).read()==b'Assets/Iskazhenie/Runtime/DuelPreview.cs')
    original=t.extractfile(member.name.split('/')[0]+'/asset').read().decode()
s=original
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        int framedWidth,framedHeight;', '''        int framedWidth,framedHeight;
        Transform foeSpineIdle,foeChestIdle,foeNeckIdle,foeHeadIdle,foeShoulderLIdle,foeShoulderRIdle;''')
rep('        void Start(){ ResetFight(); }','''        void Start(){
            foeSpineIdle=Bone(foe,"Spine");foeChestIdle=Bone(foe,"Chest");
            foeNeckIdle=Bone(foe,"Neck");foeHeadIdle=Bone(foe,"Head");
            foeShoulderLIdle=Bone(foe,"Clavicle.L");foeShoulderRIdle=Bone(foe,"Clavicle.R");
            ResetFight();
        }''')
rep('            ApplyGuard(heroAttacks?GuardEnvelope(p):1f);','''            if(centerSlash)ApplyGuard(heroAttacks?GuardEnvelope(p):1f,heroAttacks?GuardEnvelope(p):attack ? .32f:1f);''')
rep('            else Pose(foe,foeIdle,foeIdle&&foeIdle.length>0?(float)(now*.001%foeIdle.length/foeIdle.length):0);','''            else {
                Pose(foe,foeIdle,foeIdle&&foeIdle.length>0?(float)(now*.001%foeIdle.length/foeIdle.length):0);
                if(!attack&&foeIdle&&foeHp>0)ApplyFoeIdle();
            }''')
a=s.index('        void ApplyGuard(')
b=s.index('        void OnGUI()',a)
s=s[:a]+'''        static Transform Bone(GameObject actor,string name){
            if(actor)foreach(var bone in actor.GetComponentsInChildren<Transform>(true))
                if(bone.name==name)return bone;
            return null;
        }
        static float Breath(float seconds,float period,float inhalePart){
            float p=Mathf.Repeat(seconds,period)/period;
            return p<inhalePart?Mathf.SmoothStep(-1f,1f,p/inhalePart):
                Mathf.SmoothStep(1f,-1f,(p-inhalePart)/(1f-inhalePart));
        }
        void ApplyGuard(float weight,float living){
            if(weight<=0||!heroStage||!foeStage||!heroSpine||!heroChest||!heroNeck||!leftElbow||!leftHand)return;
            var forward=Vector3.ProjectOnPlane(foeStage.position-heroStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            var leanAxis=Vector3.Cross(Vector3.up,forward);
            float seconds=(float)(now*.001);
            float inhale=Breath(seconds,3.52f,.42f)*living;
            float sway=Mathf.Sin(seconds*.84f+.42f)*living;
            float follow=Breath(seconds+3.40f,3.52f,.42f)*living;
            // Each frame starts from the sampled clip. Root, pelvis, legs and grip are not edited.
            TurnWorld(heroSpine,leanAxis,(5.5f+inhale*1.65f)*weight);
            TurnWorld(heroSpine,forward,sway*1.05f*weight);
            TurnWorld(heroChest,Vector3.up,(-4f+sway*1.3f+follow*.7f)*weight);
            TurnWorld(heroChest,leanAxis,follow*1.10f*weight);
            TurnWorld(heroNeck,leanAxis,(-3f-follow*.95f)*weight);
            TurnWorld(heroNeck,Vector3.up,(4f-sway*.95f)*weight);
            var current=leftHand.position-leftElbow.position;
            if(current.sqrMagnitude>1e-6f){
                var toward=current+forward*(.095f+follow*.014f)+Vector3.up*(.071f+inhale*.018f);
                var delta=Quaternion.FromToRotation(current,toward);
                leftElbow.rotation=Quaternion.RotateTowards(Quaternion.identity,delta,21f*weight)*leftElbow.rotation;
            }
        }
        void ApplyFoeIdle(){
            if(!heroStage||!foeStage||!foeSpineIdle||!foeChestIdle)return;
            var forward=Vector3.ProjectOnPlane(heroStage.position-foeStage.position,Vector3.up).normalized;
            if(forward.sqrMagnitude<.1f)return;
            float seconds=(float)(now*.001);
            float inhale=Breath(seconds+.61f,2.65f,.33f);
            float delayed=Breath(seconds+.38f,2.65f,.33f);
            float restless=Mathf.Sin(seconds*1.17f+1.6f)*.65f+Mathf.Sin(seconds*2.83f+.1f)*.35f;
            var leanAxis=Vector3.Cross(Vector3.up,forward);
            TurnWorld(foeSpineIdle,leanAxis,inhale*1.9f);
            TurnWorld(foeSpineIdle,forward,restless*1.7f);
            TurnWorld(foeChestIdle,leanAxis,delayed*2.25f);
            TurnWorld(foeChestIdle,Vector3.up,restless*1.6f);
            TurnWorld(foeNeckIdle,leanAxis,-delayed*1.15f);
            TurnWorld(foeHeadIdle,Vector3.up,-restless*1.35f);
            TurnWorld(foeShoulderLIdle,forward,delayed*1.85f+.35f*restless);
            TurnWorld(foeShoulderRIdle,forward,-delayed*1.8f+.4f*restless);
        }
'''+s[b:]
(here/'DuelPreview.base.cs').write_text(original)
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
installer='''using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallLivingIdle {
        const string Target="Assets/Iskazhenie/Runtime/DuelPreview.cs";
        const string Payload="Assets/Iskazhenie/IdleUpdate/DuelPreview.txt";
        const string Before="__BEFORE__";
        const string After="__AFTER__";
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\\r\\n","\\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Living Idle")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Living Idle","Stop Play first.","OK");return;
            }
            var root=Directory.GetParent(Application.dataPath).FullName;
            var target=Path.Combine(root,Target);
            var payload=Path.Combine(root,Payload);
            try {
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Living Idle is already installed. Press Play in the duel scene.");return;}
                if(before!=Before){EditorUtility.DisplayDialog("Living Idle","DuelPreview differs from the verified R2 base. No files changed.","OK");return;}
                string next=File.ReadAllText(payload);
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-idle.cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);
                Debug.Log("Living Idle installed. Open the saved duel scene and press Play.");
            } catch(Exception ex){Debug.LogError("Living Idle could not be applied: "+ex.Message);}
        }
    }
}
'''.replace('__BEFORE__',before).replace('__AFTER__',after)
(here/'InstallLivingIdle.cs').write_text(installer)
paths={
    'Assets/Iskazhenie/Editor/InstallLivingIdle.cs':installer.encode(),
    'Assets/Iskazhenie/IdleUpdate/DuelPreview.txt':s.encode(),
}
dest=here/'ISKAZHENIE_Living_Idle.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;inf.mtime=int(time.time())
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-living-idle-v1:'+path).hex
        d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;d.mode=0o755;tar.addfile(d)
        add(tar,g+'/pathname',path.encode());add(tar,g+'/asset.meta',f'fileFormatVersion: 2\nguid: {g}\n'.encode())
        add(tar,g+'/asset',data)
with tarfile.open(dest,mode='r:gz') as tar:
    found={}
    for m in tar.getmembers():
        if m.name.endswith('/pathname'):
            name=tar.extractfile(m).read().decode()
            found[name]=tar.extractfile(m.name.split('/')[0]+'/asset').read()
    assert found==paths
assert before!=after and len(paths)==2
print(dest.name,dest.stat().st_size,'base',before[:12],'updated',after[:12])
