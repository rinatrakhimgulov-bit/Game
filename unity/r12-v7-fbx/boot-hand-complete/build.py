from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
handoff=p.parent
prev=handoff/'unity-duel-boot-hand'
def normalize(data):
    return data.decode('utf-8-sig').replace('\r\n','\n').encode()
def digest(data):
    return hashlib.sha256(normalize(data)).hexdigest()
def members(package):
    with tarfile.open(package,mode='r:gz') as t:
        for i in t.getmembers():
            if not i.name.endswith('/pathname'):continue
            pathname=t.extractfile(i).read().decode().rstrip('\0').strip()
            if i.name.split('/')[0]+'/asset' not in t.getnames():continue
            asset=t.extractfile(i.name.split('/')[0]+'/asset').read()
            yield pathname,asset
sources={}
for package in sorted(handoff.glob('unity-duel*/*.unitypackage')):
    if package.name in ('ISKAZHENIE_Duel.unitypackage','ISKAZHENIE_Boot_And_Hand.unitypackage','ISKAZHENIE_Boot_And_Hand_Complete.unitypackage'):
        continue
    for name,data in members(package):
        if not (name.endswith('/DuelPreview.cs') or re.search(r'/DuelPreview(?:\.(?:Weighted|Ready))?\.txt$',name)):
            continue
        if b'public sealed class DuelPreview : MonoBehaviour' not in data:continue
        h=digest(data);sources.setdefault(h,[]).append(package.stem+' '+Path(name).name)
for f in [handoff/'unity-duel-stance/Assets/Iskazhenie/Runtime/DuelPreview.cs',
          handoff/'unity-duel-idle/DuelPreview.base.cs']:
    data=f.read_bytes();sources.setdefault(digest(data),[]).append('R2 serialized baseline')
payload=normalize((prev/'DuelPreview.cs').read_bytes())
expected=digest(payload)
assert expected=='b27ebcffc2661db2cc846609103fd01c71cf7bb5533598949a9298887d9e86c4'
assert any('ISKAZHENIE_Duel_R2' in v for vals in sources.values() for v in vals)
assert len(sources)>=16,(len(sources),sources)
old=(prev/'InstallBootAndHand.cs').read_text()
v=old.replace('InstallBootAndHand','InstallBootAndHandComplete').replace('Apply Boot and Hand','Apply Boot and Hand Complete')
v=v.replace('"Boot and Hand"','"Boot and Hand Complete"')
# Put separators before inline comments (not inside them).
array='        static readonly string[] Bases={\n'+'\n'.join('            "'+h+'", // '+', '.join(names) for h,names in sources.items())+'\n        };'
v=re.sub(r'        static readonly string\[\] Bases=.*?;\n',array+'\n',v,count=1)
a=v.index('                if(Array.IndexOf(Bases,before)<0)')
b=v.index('                string next=',a)
v=v[:a]+'''                if(Array.IndexOf(Bases,before)<0){
                    EditorGUIUtility.systemCopyBuffer=before;
                    EditorUtility.DisplayDialog("Boot and Hand Complete",
                        "This project has an unrecognized local DuelPreview.cs. No project files were changed.\n\n"
                        +"Its version code has been copied. Paste it into the chat to identify this copy.","OK");
                    return;
                }
'''.replace('changed.\n\n"',r'changed.\n\n"')+v[b:]
v=v.replace('"DuelPreview.before-boot-hand.cs.txt"','"DuelPreview.before-boot-hand-complete-"+before.Substring(0,12)+".cs.txt"').replace('"DuelPreview.boot-hand.staged"','"DuelPreview.boot-hand-complete.staged"')
v=v.replace('            } catch(Exception ex){Debug.LogError("Boot and Hand could not be applied: "+ex.Message);}', '''            } catch(Exception ex){
                Debug.LogError("Boot and Hand Complete could not be applied: "+ex.Message);
                EditorUtility.DisplayDialog("Boot and Hand Complete",ex.Message,"OK");
            }''')
(p/'InstallBootAndHandComplete.cs').write_text(v)
(p/'known-versions.txt').write_text('\n'.join(h+' '+', '.join(names) for h,names in sources.items())+'\n')
paths={'Assets/Iskazhenie/Editor/InstallBootAndHandComplete.cs':v.encode(),
       'Assets/Iskazhenie/Editor/BakeRightBoot.cs':(prev/'BakeRightBoot.cs').read_bytes(),
       'Assets/Iskazhenie/BootAndHandUpdate/DuelPreview.txt':payload}
dest=p/'ISKAZHENIE_Boot_And_Hand_Complete.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-boot-hand-v1:'+path).hex
        d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;d.mode=0o755;tar.addfile(d)
        add(tar,g+'/pathname',path.encode());add(tar,g+'/asset.meta',f'fileFormatVersion: 2\nguid: {g}\n'.encode())
        add(tar,g+'/asset',data)
assert dict(members(dest))==paths
orig_assets=dict(members(prev/'ISKAZHENIE_Boot_And_Hand.unitypackage'))
assert all(orig_assets[k]==b for k,b in paths.items() if not k.endswith('InstallBootAndHandComplete.cs'))
assert all(h in v for h in sources)
assert len(re.findall(r'^[ \t]+"[0-9a-f]{64}", //',v,re.M))==len(sources)
print(dest.name,dest.stat().st_size,len(sources),'verified released bases')
for h,names in sources.items():print(h[:12],', '.join(names))
