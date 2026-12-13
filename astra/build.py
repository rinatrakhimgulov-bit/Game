"""Generate a web build, or a single offline HTML, without editing R12."""
from pathlib import Path
import base64
import hashlib
import re
import subprocess
import sys

here = Path(__file__).resolve().parent
offline = '--offline' in sys.argv
dist = here / 'dist'
dist.mkdir(exist_ok=True)
original = (here.parent / 'r12/index.html').read_bytes()
if hashlib.sha256(original).hexdigest() != 'cbec8917ecbcbea03f5237958eafa17c6b35a2420cd30d78b5af39877140625f':
    raise SystemExit('Run python3 restore_r12.py first')
page = original.decode()


def asset(data, ext, mime):
    if offline:
        return 'data:' + mime + ';base64,' + base64.b64encode(data).decode()
    name = hashlib.sha256(data).hexdigest()[:20] + '.' + ext
    (dist / name).write_bytes(data)
    return name


def extract(match):
    return asset(base64.b64decode(match[2], validate=True), match[1], 'image/'+match[1])


if not offline:
    page = re.sub(r'data:image/(png|webp|jpeg);base64,([a-zA-Z0-9+/=]{600,})', extract, page)


def patch(before, after):
    global page
    assert page.count(before) == 1, before
    page = page.replace(before, after)


# These are the presentation hooks into R12. Keep modules, controller and saves intact.
patch("heroArt.update({...look,chapter:arenaChapter},screen==='profile'&&$('hero-screen').dataset.heroTab!=='bag');",
      """const fitting = screen==='profile' && $('hero-screen').dataset.heroTab!=='bag';
 const view = fitting ? 'profile' : screen==='profile' ? 'bag' : screen;
 const legacyPreview = visible => heroArt.update({...look,chapter:arenaChapter},visible);
 if(window.Astra) Astra.present(view,look,profile.activeEnemy,profile.activeLocation,legacyPreview);
 else legacyPreview(fitting);""")
patch("if(disposed)return;\n if(playing){\n const {event,start}=playing,m=decorateMotion",
      """if(disposed)return;
 if(!training && !screen.hidden) window.Astra?.battle(now,playing,outcome,motionTiming,modules.art.motionProgress);
 if(playing){
 const {event,start}=playing,m=decorateMotion""")

patch("function createVfx(scene){\n const group=svg('g',{'pointer-events':'none'},scene);",
      "function createVfx(scene){\n const group=svg('g',{'pointer-events':'none','data-contact-fx':''},scene);")
css = (here / 'astra.css').read_text()
js = subprocess.check_output([here / 'node_modules/.bin/esbuild', 'astra.js',
                              '--bundle', '--minify', '--target=es2020'], cwd=here).decode()
for file in (here / 'assets').iterdir():
    url = asset(file.read_bytes(), file.suffix[1:], 'image/webp' if file.suffix == '.webp' else 'model/gltf-binary')
    js = js.replace('assets/'+file.name, url)
    css = css.replace('assets/'+file.name, url)
license_text = (here / 'node_modules/three/LICENSE').read_text()
patch('</head>', f'<style>{css}</style><!--{license_text}--></head>')
script = '<script>'+js.replace('</script', '<\\/script')+'</script>'
if not offline:
    (dist/'astra.js').write_text(js)
    script = '<script src="astra.js"></script>'
patch('</script><script>\n', '</script>'+script+'<script>\n')
out = dist / ('ISKAZHENIE-R12-Astra.html' if offline else 'index.html')
out.write_text(page)
print(out, out.stat().st_size)
