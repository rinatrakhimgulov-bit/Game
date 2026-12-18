from pathlib import Path
import base64,gzip,hashlib,re,sys,tarfile
v=Path(sys.argv[1]).read_text()
assert 'const string Payload=' not in v and 'ReadySurvivorAssetUpdate' not in v,'Still relies on an extra installed text file'
assert 'MonoScript.FromMonoBehaviour(behaviour)' in v,'No resolution through active scene component'
assert 'AssetDatabase.FindAssets("DuelPreview t:MonoScript"' in v
assert 'AssetDatabase.ImportAsset(assetPath,ImportAssetOptions.ForceUpdate)' in v
assert 'recognized local DuelPreview' in v and 'File.Replace(staged,target,null)' in v
code=v.split('        const string EncodedUpdate =',1)[1].split(';',1)[0]
raw=gzip.decompress(base64.b64decode(''.join(re.findall(r'"([^"]+)"',code))))
assert raw==Path('../unity-duel-ready-asset/DuelPreview.cs').read_bytes()
expected=re.search(r'const string After="([0-9a-f]{64})";',v).group(1)
assert hashlib.sha256(raw).hexdigest()==expected
assert hashlib.sha256(raw+b'// user edit').hexdigest() not in v
print('PASS: embedded script matches prior ready asset byte-for-byte; unknown local files stay untouched')
