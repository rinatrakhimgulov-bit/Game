from pathlib import Path, PurePosixPath
import re,tarfile,gzip,uuid,io,hashlib
import numpy as np
from PIL import Image
p=Path(__file__).resolve().parent
new='Assets/IskazhenieFieldMain/'
paths=['Editor/IntegrateFieldV4.cs','Runtime/FieldLook.cs']+[f'Maps/{n}_Micro.bytes' for n in ('Hide','Iron','Twill')]
data={new+k:(p/Path(k).name).read_bytes() for k in paths}
readme='''ДОПОЛНЕНИЕ К УЖЕ УСТАНОВЛЕННЫМ ASTRA SURVIVOR И IMPACT V4
1. Выйдите из Play Mode и импортируйте все файлы.
2. Выберите Iskazhenie → Survivor → Apply V4 to Play Duel. Оно сохранит копию прежней сцены,
   подключит проверенный компонент V4 в обычной сцене Field Duel, сохранит её и запустит бой.
3. В дальнейшем используйте обычный Iskazhenie → Survivor → Play Duel.
4. F7 переключает исходный и детализированный вид в Play Mode. Управление боем не меняется.
5. Вернуть прежний бой: Iskazhenie → Survivor → Restore original Play Duel.
Не удаляйте Impact V4 и основной пакет Astra: интеграция использует их скрипты и данные.
Для оценки чёткости выставьте Game → Scale 1× или Fit, а не увеличенное превью.
'''
data[new+'START-RU.txt']=readme.encode()
folders={str(x) for path in data for x in PurePosixPath(path).parents if str(x).startswith(new.rstrip('/'))}
files={**data,**{f:None for f in folders}}
orig=next(p.parent.parent.glob('library-read-*/Iskazhenie_Survivor.unitypackage'))
v4=p.parent/'field-impact-v4'/'Iskazhenie_Survivor_Impact_V4_Pivot.unitypackage'
def table(file):
 with tarfile.open(file) as t:return {n.name.split('/')[0]:t.extractfile(n).read().decode().strip() for n in t.getmembers() if n.name.endswith('/pathname')}
old={**table(orig),**table(v4)}
def member(t,n,b):
 x=tarfile.TarInfo(n);x.size=len(b);t.addfile(x,io.BytesIO(b))
out=p/'Iskazhenie_V4_Main_Duel_Detail.unitypackage'
with out.open('wb') as file,gzip.GzipFile(filename='',fileobj=file,mode='wb',mtime=0,compresslevel=5) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
 for n,b in sorted(files.items()):
  g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-main-duel-detail:'+n).hex
  assert g not in old and n not in old.values()
  d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;tar.addfile(d)
  meta=f'fileFormatVersion: 2\nguid: {g}\n'
  if b is None:meta+='folderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n  userData: \n  assetBundleName: \n  assetBundleVariant: \n'
  member(tar,g+'/asset.meta',meta.encode());member(tar,g+'/pathname',n.encode())
  if b is not None:member(tar,g+'/asset',b)
with tarfile.open(out) as t:
 names=set(t.getnames())
 actual={}
 for n in names:
  if n.endswith('/pathname'):
   key=n.split('/')[0]+'/asset';actual[t.extractfile(n).read().decode()]=t.extractfile(key).read() if key in names else None
 assert actual==files
 from collections import Counter
 assert len(set(table(out)))==len(files)
 for name,b in actual.items():
  if name.endswith('.bytes'):
   im=np.asarray(Image.open(io.BytesIO(b)),dtype=float)
   assert im.shape==(1024,1024,3) and np.mean(im[...,2])>250 and im[:,:,:2].std()>2
   n=im*2/255-1
   assert np.max(abs(np.linalg.norm(n,axis=-1)-1))<.007
editor=(p/'IntegrateFieldV4.cs').read_text();look=(p/'FieldLook.cs').read_text()
assert 'using Approved=IskazhenieFieldImpactV4.FieldImpactDuel;' in editor
assert 'const string Main="Assets/IskazhenieSurvivor/Field_Duel.unity";' in editor
assert editor.index('AssetDatabase.CopyAsset(Main,Backup)')<editor.index('Undo.AddComponent<Approved>')
assert 'EditorSceneManager.SaveScene(scene,Main)' in editor and 'original.enabled=false;approved.enabled=true' in editor
assert 'original.enabled=true;' in editor and 'look.enabled=false' in editor
assert 'SharedMaterials' not in look and 'sharedMaterials=on?tuned[i]:original[i]' in look
assert 'QualitySettings' not in look and '_BumpMap' in look and 'Keyboard.current.f7Key' in look
assert not any('DuelPreview.cs' in path or 'FieldImpactDuel.cs' in path for path in actual)
print('PASS: existing V4 controller reused, regular scene backed up, original sources untouched; 3 normal maps validated; package verified',out.stat().st_size)
