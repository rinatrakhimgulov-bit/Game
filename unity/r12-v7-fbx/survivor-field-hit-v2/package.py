from pathlib import Path
import gzip, io, tarfile
p=Path(__file__).resolve().parent
reference=p.parent/'field-hit'/'Iskazhenie_V4_Hit_FX_Compile_Fix.unitypackage'
dest=p/'Iskazhenie_Hit_FX_V2.unitypackage'
fixed=(p/'FieldHitDuel.cs').read_bytes()
with tarfile.open(reference) as source:
 members=source.getnames()
 assets=[n for n in members if n.endswith('/asset')]
 assert len(assets)==1
 asset=assets[0];guid=asset.split('/')[0]
 assert source.extractfile(guid+'/pathname').read()==b'Assets/IskazhenieFieldHit/Runtime/FieldHitDuel.cs'
 assert source.extractfile(asset).read()!=fixed
 payload={name:fixed if name==asset else source.extractfile(name).read() for name in members}
 with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as g,tarfile.open(fileobj=g,mode='w',format=tarfile.USTAR_FORMAT) as t:
  for name,data in sorted(payload.items()):
   e=tarfile.TarInfo(name);e.size=len(data);t.addfile(e,io.BytesIO(data))
with tarfile.open(dest) as t:
 assert {n:t.extractfile(n).read() for n in t.getnames()}==payload
print(dest, dest.stat().st_size, 'verified one existing Unity asset, same GUID',guid)
