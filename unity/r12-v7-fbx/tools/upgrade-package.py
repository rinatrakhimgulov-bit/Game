from pathlib import Path
import io, gzip, hashlib, tarfile, uuid
from PIL import Image
p=Path(__file__).resolve().parent
src=p/'ISKAZHENIE_Duel.unitypackage'
dest=p/'ISKAZHENIE_Duel_R2.unitypackage'
entries={}
with tarfile.open(src,'r:gz') as t:
    for m in t.getmembers():
        if not m.name.endswith('/pathname'):continue
        parent=m.name.split('/')[0]
        path=t.extractfile(m).read().decode()
        try:data=t.extractfile(parent+'/asset').read()
        except KeyError:data=None
        entries[path]=data
maps={}
for name,x in list(entries.items()):
    if '/Maps/' in name and name.endswith(('.jpg','.png')):
        key=name.rsplit('.',1)[0]+'.bytes'
        with Image.open(io.BytesIO(x)) as im:
            im.verify()
        maps[key]=x
        del entries[name]
entries.update(maps)
assert len(maps)==6
scene='Assets/Iskazhenie/Editor/CreateDuelScene.cs'
s=entries[scene].decode()
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('using System.Linq;','using System.Linq;\nusing System.IO;')
rep('''            var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Additive);
            SceneManager.SetActiveScene(scene);
            try {''','''            Scene scene=default;
            try {
                var mode=old.IsValid()&&!string.IsNullOrEmpty(old.path)?NewSceneMode.Additive:NewSceneMode.Single;
                scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,mode);
                SceneManager.SetActiveScene(scene);''')
rep('''                EditorSceneManager.CloseScene(scene,true);
                if(old.IsValid()&&old.isLoaded)SceneManager.SetActiveScene(old);''','''                if(scene.IsValid()&&scene.isLoaded){
                    if(old.IsValid()&&old.isLoaded){EditorSceneManager.CloseScene(scene,true);SceneManager.SetActiveScene(old);}
                    else EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
                }''')
rep('''                var baseMap=AssetDatabase.LoadAssetAtPath<Texture2D>(maps+"_Base.jpg");
                var normal=AssetDatabase.LoadAssetAtPath<Texture2D>(maps+"_Normal.png");
                var metal=AssetDatabase.LoadAssetAtPath<Texture2D>(maps+"_MetalSmooth.png");
                if(!baseMap||!normal||!metal)throw new InvalidOperationException("Maps missing for "+label);''','''                var baseMap=ReadMap(maps+"_Base",false);
                var normal=ReadMap(maps+"_Normal",true);
                var metal=ReadMap(maps+"_MetalSmooth",true);''')
at=s.index('        static void PoseInitial')
s=s[:at]+'''        static Texture2D ReadMap(string path,bool linear){
            var name=Path.GetFileName(path);
            string generated="Assets/Iskazhenie/"+name+"_Decoded.asset";
            var cached=AssetDatabase.LoadAssetAtPath<Texture2D>(generated);
            if(cached)return cached;
            string bytesPath=path+".bytes";
            var info=AssetDatabase.LoadAssetAtPath<TextAsset>(bytesPath);
            byte[] data=info?info.bytes:null;
            if(data==null){
                var diskPath=Path.Combine(Directory.GetParent(Application.dataPath).FullName,bytesPath);
                if(File.Exists(diskPath))data=File.ReadAllBytes(diskPath);
            }
            if(data==null)throw new FileNotFoundException("Texture bytes missing: "+bytesPath);
            var tex=new Texture2D(2,2,TextureFormat.RGBA32,true,linear) { name=name, wrapMode=TextureWrapMode.Repeat };
            if(!ImageConversion.LoadImage(tex,data,false)){UnityEngine.Object.DestroyImmediate(tex);throw new InvalidOperationException("Cannot decode "+bytesPath);}
            AssetDatabase.CreateAsset(tex,generated);
            return tex;
        }
'''+s[at:]
entries[scene]=s.encode()
assert all(('_'+m+'",') in s for m in ['Base','Normal','MetalSmooth'])
assert 'LoadAssetAtPath<Texture2D>(maps+' not in s
assert 'NewSceneMode.Single' in s
namespace=uuid.UUID('1315db77-01bf-4c48-b95e-d650eee7f6bd')
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as file,gzip.GzipFile(filename='',fileobj=file,mode='wb',mtime=0,compresslevel=5) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for name,data in sorted(entries.items()):
        g=uuid.uuid5(namespace,name).hex
        d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;d.mode=0o755;tar.addfile(d)
        info=f'fileFormatVersion: 2\nguid: {g}\n'
        if data is None:info+='folderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n  userData: \n  assetBundleName: \n  assetBundleVariant: \n'
        add(tar,g+'/pathname',name.encode());add(tar,g+'/asset.meta',info.encode())
        if data is not None:add(tar,g+'/asset',data)
with tarfile.open(dest,mode='r:gz') as tar:
    found=set()
    for entry in tar.getmembers():
        if not entry.name.endswith('/pathname'):continue
        parent=entry.name.split('/')[0]; path=tar.extractfile(entry).read().decode()
        assert path in entries and path not in found
        assert path.startswith('Assets/Iskazhenie') and not path.startswith('Assets/Assets/')
        info=tar.extractfile(parent+'/asset.meta').read()
        assert f'guid: {parent}'.encode() in info
        if entries[path] is not None:
            data=tar.extractfile(parent+'/asset').read()
            assert hashlib.sha256(data).digest()==hashlib.sha256(entries[path]).digest()
        found.add(path)
    assert found==set(entries)
(p/'CreateDuelScene-R2.cs').write_text(s)
print(dest.name,dest.stat().st_size,len(entries),'verified paths; six embedded images decode')
