"""Install the optional real-time duel in the exact R12 V7 desktop/offline distributions."""
from pathlib import Path
import argparse, base64, hashlib, json, zipfile, re
here=Path(__file__).resolve().parent
P='ISKAZHENIE_R12_V7_Герой_и_Падальщик'
DUEL_SHA='14db3c40404a0d140f32c50559d4af946f0b169fe056fae52baf87bb86015eb1'
known={
 'HTML':'d2c2a5b4b6ff920949cd6e9d4d54488b190af3baf4f8551316de27521eca81d3',
 'ПК':'4bfdd7a1383698b1981074059109dd8fd75495f393e70938ff609bb1a51aa96b',
}
def digest(path,method='sha256'):
 with path.open('rb') as f:return hashlib.file_digest(f,method).hexdigest()
def patch(raw,duel,inline):
 s=raw.decode()
 assert 'r12-counter-dialog' not in s
 for anchor in ('id="start-battle"','id="v7-scavenger-arena"'):
  pattern=r'<button\b[^>]*'+anchor+r'[^>]*>[^<]*</button>'
  s,n=re.subn(pattern,lambda m:m.group()+'<button type="button" class="r12-counter-entry" data-r12-counter>Новый бой: Контрудар</button>',s,count=1)
  assert n==1,anchor
 p=s.lower().rindex('</body>')
 markup=(here/'portal.html').read_text()
 if inline:
  markup+='\n<script type="application/octet-stream" id="r12-counter-inline">'+base64.b64encode(duel).decode()+'</script>\n'
  markup+='\n<script>\n'+(here/'portal.js').read_text()+'\n</script>\n'
 else: markup+='\n<script src="counterstrike-portal.js"></script>\n'
 return (s[:p]+markup+s[p:]).encode()
def verify(before,after,duel,inline):
 assert after.count(b'data-r12-counter')==(3 if inline else 2) # 2 buttons plus inline listener when present
 p=re.compile(rb'<script type="application/octet-stream" id="asset-([^"]+)"[^>]*>([^<]+)</script>')
 if inline:
  assets=lambda b:{m[1]:hashlib.sha256(m[2]).digest() for m in p.finditer(b)}
  assert len(assets(after))==928 and assets(before)==assets(after)
  assert base64.b64decode(re.search(rb'id="r12-counter-inline">([^<]+)</script>',after)[1])==duel
  scripts=lambda b:re.findall(rb'<script>\s*([\s\S]*?)</script>',b)
  assert scripts(before)==scripts(after)[:-1]
 assert b'id="v7-scavenger-arena"' in after and b'id="start-battle"' in after
def main():
 ap=argparse.ArgumentParser()
 ap.add_argument('source',type=Path);ap.add_argument('duel',type=Path);ap.add_argument('output',type=Path)
 opts=ap.parse_args();opts.output.mkdir(exist_ok=True,parents=True)
 duel=opts.duel.read_bytes()
 assert hashlib.sha256(duel).hexdigest()==DUEL_SHA,'unexpected duel or wrong stance'
 manifest=[]
 for suffix,value in known.items():
  name=P+'_'+suffix+'.zip'
  old=opts.source/name;new=opts.output/name
  assert digest(old)==value,(old,'not the expected base archive')
  with zipfile.ZipFile(old) as z,zipfile.ZipFile(new,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=5) as w:
   titles=z.namelist()
   index=(P+'.html' if suffix=='HTML' else next(s for s in titles if s.count('/')==min(t.count('/') for t in titles if t.endswith('/index.html') or t=='index.html') and Path(s).name=='index.html'))
   o=z.read(index);n=patch(o,duel,suffix=='HTML')
   verify(o,n,duel,suffix=='HTML')
   for zi in z.infolist():
    w.writestr(zi,n if zi.filename==index else z.read(zi),compresslevel=5)
   extra={}
   if suffix=='ПК':
    parent=Path(index).parent
    extra={str(parent/'counterstrike.html'):duel,str(parent/'counterstrike-portal.js'):(here/'portal.js').read_bytes()}
    for k,v in extra.items():w.writestr(k,v)
  with zipfile.ZipFile(old) as z,zipfile.ZipFile(new) as w:
   assert w.testzip() is None
   assert set(w.namelist())==set(z.namelist())|set(extra)
   assert [k for k in z.namelist() if z.getinfo(k).CRC!=w.getinfo(k).CRC]==[index]
   assert w.read(index)==n
   assert all(w.read(k)==v for k,v in extra.items())
  if suffix=='HTML':(opts.output/(P+'.html')).write_bytes(n)
  else:(opts.output/'index.html').write_bytes(n)
  manifest.append(dict(name=name,file=str(new.resolve()),bytes=new.stat().st_size,md5=digest(new,'md5'),sha256=digest(new)))
 (opts.output/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
 print(json.dumps(manifest,ensure_ascii=False))
if __name__=='__main__':main()
