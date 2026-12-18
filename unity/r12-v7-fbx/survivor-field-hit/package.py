from pathlib import Path,PurePosixPath
import gzip,io,tarfile,uuid
p=Path(__file__).resolve().parent
root='Assets/IskazhenieFieldHit/'
data={root+'Editor/InstallFieldHit.cs':(p/'InstallFieldHit.cs').read_bytes(),
      root+'Runtime/FieldHitDuel.cs':(p/'FieldHitDuel.cs').read_bytes(),
      root+'START-RU.txt':('Пакет для уже установленных Survivor Astra и Impact V4.\n'
      'Выйдите из Play. Импортируйте весь пакет, затем Iskazhenie → Survivor → Apply Hit FX to Play Duel.\n'
      'Дальше запускайте обычный Play Duel. Резкость из Field Main сохраняется, если уже установлена.\n'
      'Стойка, атака Выжившего и правила боя сохраняются, новая отдача только при реальном попадании.\n'
      'Откат без удаления: Iskazhenie → Survivor → Restore V4 without Hit FX.\n').encode()}
folders={str(x) for path in data for x in PurePosixPath(path).parents if str(x).startswith(root.rstrip('/'))}
files={**data,**{f:None for f in folders}}
def table(file):
 with tarfile.open(file) as t:return {n.name.split('/')[0]:t.extractfile(n).read().decode().strip() for n in t.getmembers() if n.name.endswith('/pathname')}
old={}
for f in [next(p.parent.parent.glob('library-read-*/Iskazhenie_Survivor.unitypackage')),
 p.parent/'field-impact-v4'/'Iskazhenie_Survivor_Impact_V4_Pivot.unitypackage',
 p.parent/'field-main'/'Iskazhenie_V4_Main_Duel_Detail.unitypackage']:old.update(table(f))
dest=p/'Iskazhenie_V4_Hit_FX.unitypackage'
def member(t,n,b):
 e=tarfile.TarInfo(n);e.size=len(b);t.addfile(e,io.BytesIO(b))
with dest.open('wb') as file,gzip.GzipFile(filename='',fileobj=file,mode='wb',mtime=0,compresslevel=5) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
 for n,b in sorted(files.items()):
  g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-survivor-hit-fx:'+n).hex
  assert g not in old and n not in old.values()
  d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;tar.addfile(d)
  meta=f'fileFormatVersion: 2\nguid: {g}\n'
  if b is None:meta+='folderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n  userData: \n  assetBundleName: \n  assetBundleVariant: \n'
  member(tar,g+'/asset.meta',meta.encode());member(tar,g+'/pathname',n.encode())
  if b is not None:member(tar,g+'/asset',b)
with tarfile.open(dest) as t:
 names=set(t.getnames())
 actual={}
 for n in names:
  if n.endswith('/pathname'):
   key=n.split('/')[0]+'/asset';actual[t.extractfile(n).read().decode()]=t.extractfile(key).read() if key in names else None
 assert actual==files
print(dest,dest.stat().st_size,'no source asset overwritten')
