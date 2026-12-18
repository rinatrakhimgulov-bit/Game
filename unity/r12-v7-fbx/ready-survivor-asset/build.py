from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
handoff=p.parent
prev=handoff/'unity-duel-boot-hand'
complete=handoff/'unity-duel-boot-hand-complete'
source=(prev/'DuelPreview.cs').read_text()
s=source
a=s.index('        void ApplyRightBootVariant()')
b=s.index('        void ResetFight()',a)
s=s[:a]+'''        void ApplyRightBootVariant(){
            if(!hero)return;
            var model=Resources.Load<GameObject>("IskazhenieBootHandModel/Survivor_RightBoot");
            if(!model){Debug.LogError("The pre-authored Survivor_RightBoot asset is missing.");return;}
            var variants=model.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            foreach(var renderer in hero.GetComponentsInChildren<SkinnedMeshRenderer>(true)){
                var original=renderer.sharedMesh;
                if(!original)continue;
                Mesh exact=null,fallback=null;
                int layoutMatches=0;
                foreach(var candidate in variants){
                    var mesh=candidate.sharedMesh;
                    if(!mesh||mesh.vertexCount!=original.vertexCount||mesh.subMeshCount!=original.subMeshCount)continue;
                    layoutMatches++;
                    fallback=mesh;
                    if(mesh.name==original.name)exact=mesh;
                }
                if(exact)renderer.sharedMesh=exact;
                else if(layoutMatches==1)renderer.sharedMesh=fallback;
            }
        }
'''+s[b:]
assert source.split('        void ResetFight()',1)[1]==s.split('        void ResetFight()',1)[1]
p.joinpath('DuelPreview.cs').write_text(s)
def sha(v):return hashlib.sha256(v.encode()).hexdigest()
modelPath='Assets/Iskazhenie/Models/Resources/IskazhenieBootHandModel/Survivor_RightBoot.fbx'
v=(complete/'InstallBootAndHandComplete.cs').read_text()
v=v.replace('InstallBootAndHandComplete','InstallReadySurvivorAsset').replace('Boot and Hand Complete','Ready Survivor Asset')
v=v.replace('BootAndHandUpdate/DuelPreview.txt','ReadySurvivorAssetUpdate/DuelPreview.txt')
v=re.sub(r'const string After="[^"]+";',f'const string After="{sha(s)}";',v)
v=v.replace('        static readonly string[] Bases={','        const string ModelPath="'+modelPath+'";\n        static readonly string[] Bases={\n            "'+sha(source)+'", // Boot and Hand')
v=v.replace('before-boot-hand-complete-', 'before-ready-survivor-asset-').replace('boot-hand-complete.staged','ready-survivor-asset.staged')
v=v.replace('                BakeRightBoot.Build();','                ValidatePreparedModel();')
v=v.replace('Boot and Hand is already installed.','Ready Survivor Asset is already installed.').replace('Boot and Hand installed.','Ready Survivor Asset installed.')
a=v.index('        static string Hash')
v=v[:a]+'''        static bool SameMeshLayout(Mesh a,Mesh b){
            return a&&b&&a.vertexCount==b.vertexCount&&a.subMeshCount==b.subMeshCount;
        }
        static void ValidatePreparedModel(){
            var original=AssetDatabase.LoadAssetAtPath<GameObject>("Assets/Iskazhenie/Models/Survivor.fbx");
            var authored=AssetDatabase.LoadAssetAtPath<GameObject>(ModelPath);
            if(!original||!authored)throw new InvalidOperationException("Import the complete package: a Survivor FBX asset is missing. No script was replaced.");
            var from=original.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            var to=authored.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            if(from.Length==0||to.Length==0)throw new InvalidOperationException("Unity did not import the authored skin. No script was replaced.");
            foreach(var a in from){
                if(!a.sharedMesh)continue;
                bool exact=false;
                int layouts=0;
                foreach(var b in to){
                    if(!SameMeshLayout(a.sharedMesh,b.sharedMesh))continue;
                    layouts++;
                    if(a.sharedMesh.name==b.sharedMesh.name)exact=true;
                }
                if(!exact&&layouts!=1)throw new InvalidOperationException("Prepared boot model has a different skin layout: "+a.sharedMesh.name+". No script was replaced.");
            }
        }
'''+v[a:]
(p/'InstallReadySurvivorAsset.cs').write_text(v)
paths={'Assets/Iskazhenie/Editor/InstallReadySurvivorAsset.cs':v.encode(),
       'Assets/Iskazhenie/ReadySurvivorAssetUpdate/DuelPreview.txt':s.encode(),
       modelPath:(p/'Survivor_RightBoot.fbx').read_bytes()}
dest=p/'ISKAZHENIE_Ready_Survivor_Asset.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-ready-survivor-asset-v1:'+path).hex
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
assert 'BakeRightBoot' not in v and 'CreateAsset' not in v and 'ValidatePreparedModel();' in v
assert 'Resources.Load<GameObject>("IskazhenieBootHandModel/Survivor_RightBoot")' in s
assert len(re.findall(r'^[ \t]+"[0-9a-f]{64}", //',v,re.M))==19
assert hashlib.sha256(paths[modelPath]).hexdigest()=='470fb77c8b4e81368c3bf2bc78cb998a9ce14104b96f6608fa172d7a2df1976c'
print(dest.name,dest.stat().st_size,'with authored FBX, 19 verified source signatures, no editor-side geometry edits',sha(s)[:12])
