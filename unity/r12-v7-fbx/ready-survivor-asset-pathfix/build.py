from pathlib import Path
import base64, gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
prior=p.parent/'unity-duel-ready-asset'
source=(prior/'DuelPreview.cs').read_bytes()
old=(prior/'InstallReadySurvivorAsset.cs').read_text()
v=old.replace('using System.IO;','using System.IO;\nusing System.IO.Compression;\nusing System.Collections.Generic;')
v=re.sub(r'^        const string (Target|Payload)=.*\n','',v,flags=re.M)
encoded=base64.b64encode(gzip.compress(source,mtime=0)).decode()
chunks=[encoded[i:i+100] for i in range(0,len(encoded),100)]
embed='        const string EncodedUpdate =\n'+'\n'.join('            "'+x+'"'+(' +' if i<len(chunks)-1 else ';') for i,x in enumerate(chunks))+'\n'
a=v.index('        static bool SameMeshLayout')
v=v[:a]+embed+'''        static string ReadEmbeddedUpdate(){
            using(var bytes=new MemoryStream(Convert.FromBase64String(EncodedUpdate),false))
            using(var zip=new GZipStream(bytes,CompressionMode.Decompress))
            using(var reader=new StreamReader(zip,Encoding.UTF8))
                return reader.ReadToEnd();
        }
        static bool IsDuelSource(string path){
            return !string.IsNullOrEmpty(path)&&path.StartsWith("Assets/",StringComparison.Ordinal)
                &&string.Equals(Path.GetFileName(path),"DuelPreview.cs",StringComparison.OrdinalIgnoreCase);
        }
        static string ResolveDuelScript(){
            var candidates=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach(var behaviour in Resources.FindObjectsOfTypeAll<MonoBehaviour>()){
                if(!behaviour||EditorUtility.IsPersistent(behaviour)||!behaviour.gameObject.scene.IsValid()
                        ||!behaviour.gameObject.scene.isLoaded||behaviour.GetType().FullName!="Iskazhenie.DuelPreview")continue;
                var mono=MonoScript.FromMonoBehaviour(behaviour);
                var path=mono?AssetDatabase.GetAssetPath(mono):null;
                if(IsDuelSource(path))candidates.Add(path);
            }
            if(candidates.Count==0){
                foreach(string guid in AssetDatabase.FindAssets("DuelPreview t:MonoScript",new[]{"Assets"})){
                    string path=AssetDatabase.GUIDToAssetPath(guid);
                    if(!IsDuelSource(path))continue;
                    var mono=AssetDatabase.LoadAssetAtPath<MonoScript>(path);
                    if(mono&&mono.GetClass()?.FullName=="Iskazhenie.DuelPreview")candidates.Add(path);
                }
            }
            if(candidates.Count==1)foreach(string path in candidates)return path;
            if(candidates.Count>1)throw new InvalidOperationException("More than one DuelPreview.cs is in use. No scripts were replaced. Open only your duel scene and retry.");
            throw new InvalidOperationException("Unity cannot find a DuelPreview.cs linked to the duel. No scripts were replaced. Open your saved duel scene and retry.");
        }
'''+v[a:]
a=v.index('            var root=Directory.GetParent(Application.dataPath).FullName;')
b=v.index('                var old=File.ReadAllText(target);',a)
v=v[:a]+'''            try {
                string assetPath=ResolveDuelScript();
                string root=Directory.GetParent(Application.dataPath).FullName;
                string assets=Path.GetFullPath(Application.dataPath).TrimEnd(Path.DirectorySeparatorChar,Path.AltDirectorySeparatorChar)+Path.DirectorySeparatorChar;
                string target=Path.GetFullPath(Path.Combine(root,assetPath));
                if(!target.StartsWith(assets,StringComparison.OrdinalIgnoreCase)||!File.Exists(target))
                    throw new InvalidOperationException("Unity identified the script but it is unavailable on disk: "+assetPath);
'''+v[b:]
v=v.replace('string next=File.ReadAllText(Path.Combine(root,Payload));','string next=ReadEmbeddedUpdate();')
v=v.replace('AssetDatabase.ImportAsset(Target,ImportAssetOptions.ForceUpdate);','AssetDatabase.ImportAsset(assetPath,ImportAssetOptions.ForceUpdate);')
v=v.replace('Debug.Log("Ready Survivor Asset installed. Open the saved duel scene and press Play.");','Debug.Log("Ready Survivor Asset installed from embedded update. Press Play in the duel scene.");')
(p/'InstallReadySurvivorAsset.cs').write_text(v)
modelPath='Assets/Iskazhenie/Models/Resources/IskazhenieBootHandModel/Survivor_RightBoot.fbx'
paths={'Assets/Iskazhenie/Editor/InstallReadySurvivorAsset.cs':v.encode(),
       modelPath:(prior/'Survivor_RightBoot.fbx').read_bytes()}
dest=p/'ISKAZHENIE_Ready_Survivor_Path_Fix.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-ready-survivor-asset-v1:'+path).hex
        d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;d.mode=0o755;tar.addfile(d)
        add(tar,g+'/pathname',path.encode());add(tar,g+'/asset.meta',f'fileFormatVersion: 2\nguid: {g}\n'.encode())
        add(tar,g+'/asset',data)
def members(pkg):
    with tarfile.open(pkg,mode='r:gz') as tar:
        return {tar.extractfile(m).read().decode():(tar.extractfile(m.name.split('/')[0]+'/asset').read(),tar.extractfile(m.name.split('/')[0]+'/asset.meta').read())
            for m in tar.getmembers() if m.name.endswith('/pathname')}
initial=members(prior/'ISKAZHENIE_Ready_Survivor_Asset.unitypackage')
final=members(dest)
assert len(final)==2 and final[modelPath]==initial[modelPath]
assert final['Assets/Iskazhenie/Editor/InstallReadySurvivorAsset.cs'][1]==initial['Assets/Iskazhenie/Editor/InstallReadySurvivorAsset.cs'][1]
assert hashlib.sha256(source).hexdigest() in v
assert 'BakeRightBoot' not in v
print(dest.name,dest.stat().st_size,'same FBX and asset GUIDs; script payload embedded')
