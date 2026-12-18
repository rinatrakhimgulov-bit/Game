from pathlib import Path, PurePosixPath
import io,hashlib,gzip,tarfile,uuid,zipfile
p=Path(__file__).resolve().parent
archive=p/'ISKAZHENIE_Duel_Complete.zip'
dest=p/'ISKAZHENIE_Duel.unitypackage'
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    original={'Assets/'+name:z.read(name) for name in z.namelist()}
files=dict(original)
scene='Assets/Iskazhenie/Editor/CreateDuelScene.cs'
s=files[scene].decode()
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        [MenuItem("Iskazhenie/Create R12 V7 Duel (Stance)")]', '''        [MenuItem("Iskazhenie/Play R12 V7 Duel")]
        static void BuildAndPlay() {
            if(EditorApplication.isPlayingOrWillChangePlaymode)return;
            var oldPath=SceneManager.GetActiveScene().path;
            Build();
            var newPath=SceneManager.GetActiveScene().path;
            if(newPath==oldPath||!newPath.StartsWith("Assets/Iskazhenie/R12_V7_Duel_Stance",StringComparison.Ordinal))return;
            EditorApplication.delayCall+=()=>{
                if(SceneManager.GetActiveScene().path==newPath)EditorApplication.isPlaying=true;
            };
        }
        [MenuItem("Iskazhenie/Create R12 V7 Duel (Stance)")]''')
rep('            var shader=Shader.Find("Universal Render Pipeline/Lit");\n            if(!shader)throw new InvalidOperationException("The duel needs a Universal 3D (URP) project.");','            var shader=DuelLit();')
rep('                mat.SetTexture("_BaseMap",baseMap);','                mat.mainTexture=baseMap;')
rep('        static void ApplyBodyMaterial(GameObject actor,string label){','''        static Shader DuelLit(){
            var name=UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline==null?"Standard":"Universal Render Pipeline/Lit";
            var shader=Shader.Find(name);
            if(!shader)throw new InvalidOperationException("Duel material shader unavailable: "+name);
            return shader;
        }
        static void ApplyBodyMaterial(GameObject actor,string label){''')
assert s.count('new Material(Shader.Find("Universal Render Pipeline/Lit"))')==2
s=s.replace('new Material(Shader.Find("Universal Render Pipeline/Lit"))','new Material(DuelLit())')
s=s.replace('mat.SetColor("_BaseColor",color)','mat.color=color')
files[scene]=s.encode()
files['Assets/Iskazhenie/START-RU.txt']=(
 'Импортируйте этот пакет в существующий проект Unity с Input System.\n'
 'В меню Iskazhenie нажмите Play R12 V7 Duel. Сцена создаётся автоматически.\n'
 'Пакет не меняет ProjectSettings, Packages или чужие Assets. glTFast не нужен.\n'
 'Это тестовая дуэль; пока у Выжившего один отдельный клип центрального удара.\n'
).encode()
folders={str(d) for n in files for d in PurePosixPath(n).parents if str(d).startswith('Assets/')}
expected={**{f:None for f in folders},**files}
namespace=uuid.UUID('1315db77-01bf-4c48-b95e-d650eee7f6bd')
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as file,gzip.GzipFile(filename='',fileobj=file,mode='wb',mtime=0,compresslevel=5) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for name,data in sorted(expected.items()):
        guid=uuid.uuid5(namespace,name).hex
        d=tarfile.TarInfo(guid);d.type=tarfile.DIRTYPE;d.mode=0o755;tar.addfile(d)
        info=f'fileFormatVersion: 2\nguid: {guid}\n'
        if data is None: info+='folderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n  userData: \n  assetBundleName: \n  assetBundleVariant: \n'
        add(tar,guid+'/pathname',name.encode())
        add(tar,guid+'/asset.meta',info.encode())
        if data is not None:add(tar,guid+'/asset',data)
with tarfile.open(dest,mode='r:gz') as tar:
    found=set()
    for entry in tar.getmembers():
        if not entry.name.endswith('/pathname'):continue
        parent=entry.name.split('/')[0]
        path=tar.extractfile(entry).read().decode()
        assert path in expected and path not in found
        assert path.startswith('Assets/Iskazhenie') and not path.startswith('Assets/Assets/')
        info=tar.extractfile(parent+'/asset.meta').read()
        assert (f'guid: {parent}'.encode() in info)
        if expected[path] is not None:
            data=tar.extractfile(parent+'/asset').read()
            assert hashlib.sha256(data).digest()==hashlib.sha256(expected[path]).digest()
        found.add(path)
    assert found==set(expected)
assert sum(k.endswith('.fbx') for k in files)==3
assert sum(k.endswith(('.jpg','.png')) for k in files)==6
assert sum(k.endswith('.cs') for k in files)==4
print(dest.name,dest.stat().st_size,len(files),len(folders))
