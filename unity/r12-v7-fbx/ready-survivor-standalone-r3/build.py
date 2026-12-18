from pathlib import Path,PurePosixPath
import gzip,hashlib,io,re,tarfile,uuid
p=Path(__file__).resolve().parent
handoff=p.parent
r2=handoff/'unity-duel-full/ISKAZHENIE_Duel_R2.unitypackage'
dest=p/'ISKAZHENIE_Ready_Survivor_Duel_R3.unitypackage'
oldroot='Assets/Iskazhenie/'
newroot='Assets/IskazhenieReadyDuel/'
data={};oldGuids=set()
with tarfile.open(r2,mode='r:gz') as tar:
    names=set(tar.getnames())
    for item in tar.getmembers():
        if not item.name.endswith('/pathname'):continue
        origin=item.name.split('/')[0]
        oldGuids.add(origin)
        path=tar.extractfile(item).read().decode().strip()
        if path.startswith(oldroot) and origin+'/asset' in names:
            data[path[len(oldroot):]]=tar.extractfile(origin+'/asset').read()
assert set(k for k in data if k.endswith('.cs'))=={'Editor/CreateDuelScene.cs','Editor/FbxDuelImport.cs','Runtime/DuelPreview.cs','Runtime/TurnDuel.cs'}
assert set(k for k in data if k.endswith('.fbx'))=={'Models/Machete.fbx','Models/Scavenger.fbx','Models/Survivor.fbx'}
assert len([k for k in data if k.endswith('.bytes')])==6
originalModel=data['Models/Survivor.fbx']
ready=handoff/'unity-duel-ready-asset'
verification=(ready/'Fbx_Verification.json').read_text()
assert '"changed_boot_vertices": 2403' in verification
assert '"bones": 53' in verification
data['Models/Survivor.fbx']=(ready/'Survivor_RightBoot.fbx').read_bytes()
assert data['Models/Survivor.fbx']!=originalModel
assert hashlib.sha256(data['Models/Survivor.fbx']).hexdigest()=='470fb77c8b4e81368c3bf2bc78cb998a9ce14104b96f6608fa172d7a2df1976c'
source=(ready/'DuelPreview.cs').read_text()
s=source.replace('namespace Iskazhenie {','namespace IskazhenieReadyDuel {',1)
s=s.replace('            ApplyRightBootVariant();\n','')
a=s.index('        void ApplyRightBootVariant(){')
b=s.index('        void ResetFight()',a)
s=s[:a]+s[b:]
s=s.replace('ИСКАЖЕНИЕ · R12 V7','ИСКАЖЕНИЕ · READY SURVIVOR R3')
assert 'Resources.Load' not in s and 'ApplyRightBootVariant' not in s
assert 'RestLeftArm(heroPhase);' in s and 'FitUprightPelvis(l,r,relaxWeight);' in s and 'PoseHeroDirect(heroClip,p);' in s
(p/'DuelPreview.cs').write_text(s)
data['Runtime/DuelPreview.cs']=s.encode()
for n in ('Editor/FbxDuelImport.cs','Runtime/TurnDuel.cs'):
    buf=data[n].decode('utf-8-sig')
    assert buf.count('namespace Iskazhenie')==1
    buf=buf.replace('namespace Iskazhenie','namespace IskazhenieReadyDuel').replace(oldroot,newroot)
    data[n]=buf.encode()
    (p/Path(n).name).write_text(buf)
scene=data['Editor/CreateDuelScene.cs'].decode('utf-8-sig').replace('namespace Iskazhenie {','namespace IskazhenieReadyDuel {').replace(oldroot,newroot)
a=scene.index('        [MenuItem(')
b=scene.index('            var original=AssetDatabase.LoadAssetAtPath',a)
scene=scene[:a]+'''        const string ReadyScene="Assets/IskazhenieReadyDuel/Ready_Survivor_Duel_R3.unity";
        [MenuItem("Iskazhenie/Play Ready Survivor Duel R3")]
        static void BuildAndPlay() {
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            if(!AssetDatabase.LoadAssetAtPath<SceneAsset>(ReadyScene)&&!Build())return;
            if(SceneManager.GetActiveScene().path!=ReadyScene||SceneManager.sceneCount!=1)
                EditorSceneManager.OpenScene(ReadyScene,OpenSceneMode.Single);
            EditorApplication.delayCall+=()=>{
                if(SceneManager.GetActiveScene().path==ReadyScene)EditorApplication.isPlaying=true;
            };
        }
        static bool Build(){
'''+scene[b:]
scene=scene.replace('if(!original||!enemy||!blade){Debug.LogError("Place the three FBX files into Assets/IskazhenieReadyDuel/Models, then retry.");return;}',
    '''if(!original||!enemy||!blade){
                EditorUtility.DisplayDialog("Ready Survivor Duel R3","A model from the R3 package is missing. Import the whole R3 package first.","OK");
                return false;
            }''')
# Save prompt belongs to entry point. Build changes only the new scene and its own materials.
a=scene.index('        static bool Build(){')
b=scene.index('        static Shader DuelLit()',a)
part=scene[a:b]
part=part.replace('            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;\n','')
part=part.replace('new GameObject("R12 V7 Duel")','new GameObject("Ready Survivor Duel R3")')
part=part.replace('                var path=AssetDatabase.GenerateUniqueAssetPath("Assets/IskazhenieReadyDuel/R12_V7_Duel_Stance.unity");\n','')
part=part.replace('if(!EditorSceneManager.SaveScene(scene,path))','if(!EditorSceneManager.SaveScene(scene,ReadyScene))')
part=part.replace('                Debug.Log("Saved: "+path+". Open the scene and press Play.");','                Debug.Log("Ready Survivor Duel R3 saved: "+ReadyScene);\n                return true;')
part=part.replace('                Debug.LogException(e);','                Debug.LogException(e);\n                EditorUtility.DisplayDialog("Ready Survivor Duel R3",e.Message,"OK");\n                return false;')
scene=scene[:a]+part+scene[b:]
assert oldroot not in scene and 'R12_V7_Duel_Stance' not in scene
assert 'return false;' in part and 'return true;' in part
assert 'if(!EditorSceneManager.SaveScene(scene,ReadyScene))' in scene
assert scene.count('[MenuItem(')==1
p.joinpath('CreateDuelScene.cs').write_text(scene)
data['Editor/CreateDuelScene.cs']=scene.encode()
data['START-RU.txt']=(
 'Импортируйте весь пакет целиком в текущий проект Unity с Input System.\n'
 'Выйдите из Play. После импорта выберите Iskazhenie → Play Ready Survivor Duel R3.\n'
 'При первом запуске появится отдельная сцена Assets/IskazhenieReadyDuel/Ready_Survivor_Duel_R3.unity.\n'
 'Старые пакеты, Apply и восстановление Runtime не нужны. Старые сцены и файлы не заменяются.\n'
).encode()
files={newroot+k:v for k,v in data.items()}
folders={str(d) for n in files for d in PurePosixPath(n).parents if str(d).startswith(newroot.rstrip('/'))}
all_entries={**{f:None for f in folders},**files}
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as file,gzip.GzipFile(filename='',fileobj=file,mode='wb',mtime=0,compresslevel=5) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for name,value in sorted(all_entries.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-ready-duel-r3-isolated:'+name).hex
        assert g not in oldGuids
        d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;d.mode=0o755;tar.addfile(d)
        meta=f'fileFormatVersion: 2\nguid: {g}\n'
        if value is None:meta+='folderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n  userData: \n  assetBundleName: \n  assetBundleVariant: \n'
        add(tar,g+'/pathname',name.encode());add(tar,g+'/asset.meta',meta.encode())
        if value is not None:add(tar,g+'/asset',value)
with tarfile.open(dest,mode='r:gz') as tar:
    found={}
    paths=set(tar.getnames())
    for e in tar.getmembers():
        if not e.name.endswith('/pathname'):continue
        guid=e.name.split('/')[0]
        path=tar.extractfile(e).read().decode()
        assert path==newroot.rstrip('/') or path.startswith(newroot)
        assert not path.startswith(oldroot) and guid not in oldGuids
        assert path not in found
        found[path]=tar.extractfile(guid+'/asset').read() if guid+'/asset' in paths else None
assert found==all_entries
print(dest.name,dest.stat().st_size,len(files),'assets,',len(folders),'isolated folders, all old GUIDs left intact')
