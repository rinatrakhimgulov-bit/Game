from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
prior=p.parent/'unity-duel-reference-grounded'
source=(prior/'DuelPreview.cs').read_text()
s=source
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('var spread=forward*.161f+outwardFoot*.025f;', 'var spread=forward*.061f+outwardFoot*.025f;')
rep('-.47f*heroSupportOpenYaw*neutral','-.19f*heroSupportOpenYaw*neutral')
rep('33f+12f*openAtRest','33f+24f*openAtRest')
(p/'DuelPreview.cs').write_text(s)
def sha(v):return hashlib.sha256(v.encode()).hexdigest()
v=(prior/'InstallReferenceGrounded.cs').read_text().replace('InstallReferenceGrounded','InstallCompactStance').replace('ReferenceGroundedUpdate','CompactStanceUpdate').replace('Reference Grounded','Compact Stance').replace('reference-grounded','compact-stance')
v=re.sub(r'const string After="[^"]+";',f'const string After="{sha(s)}";',v)
alt=(p.parent/'unity-duel-screen-stance/DuelPreview.cs').read_text()
v=re.sub(r'static readonly string\[\] Bases=.*;', 'static readonly string[] Bases={"'+sha(source)+'","'+sha(alt)+'"};',v)
v=v.replace('not a verified Screen Stance or Direct Strike version','not a verified Reference Grounded or Screen Stance version')
(p/'InstallCompactStance.cs').write_text(v)
paths={'Assets/Iskazhenie/Editor/InstallCompactStance.cs':v.encode(),
       'Assets/Iskazhenie/CompactStanceUpdate/DuelPreview.txt':s.encode()}
dest=p/'ISKAZHENIE_Compact_Stance.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-compact-stance-v1:'+path).hex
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
print(dest.name,dest.stat().st_size,sha(source)[:12],sha(s)[:12])
