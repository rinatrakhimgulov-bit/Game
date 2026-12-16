"""Exercise the actual bundled Head Studio, not a DOM stub."""
import json, struct, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread

out=Path(sys.argv[1]).resolve()
root=Path(__file__).resolve().parents[1]/'dist-engine'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  page=browser.new_page(viewport={'width':1360,'height':1000},accept_downloads=True)
  page.set_default_timeout(120000)
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/engine.html')
  page.locator('a[href="studio/head.html#character-assembly"]').click()
  page.wait_for_function('window.astraHead && astraHead.model.segments.length===3')
  # Validate the new entry points actually exist in the released distribution.
  assert (root/'studio/neo_blender_module_export.py').is_file()
  assert page.locator('#save-jaw-glb').count()==1
  if page.locator('details#character-assembly').count():page.locator('details#character-assembly').evaluate("e=>e.open=true")
  for kind in ['human','creature']:
   recipe={'schema':'neo.character-assembly/1','rig':'rig.glb','parts':[{'id':'face','socket':'socket_head','anchor':'NEO_ATTACH','file':kind+'-head.glb'},{'id':'pad','socket':'socket_armor','anchor':'NEO_ATTACH','file':'shoulder.glb'}]}
   r=out/(kind+'-recipe.json');r.write_text(json.dumps(recipe))
   page.locator('#neo-assembly-restore').set_input_files([str(r),str(out/'assembled/rig.glb'),str(out/'assembled/shoulder.glb'),str(out/'heads'/ (kind+'-head.glb'))])
   page.wait_for_function("document.getElementById('neo-assembly-status').textContent.includes('Рецепт загружен')")
   page.locator('#neo-assembly-build').click()
   page.wait_for_function("document.getElementById('neo-assembly-status').textContent.includes('Готово:')")
   page.locator('#neo-assembly-clips').select_option('face__jaw_open_close')
   page.locator('#neo-assembly-play').click()
   page.wait_for_timeout(500)
   page.locator('#viewport').screenshot(path=str(out/(kind+'-browser.png')))
   with page.expect_download() as dl:page.locator('#neo-assembly-save').click()
   file=out/(kind+'-browser.glb');dl.value.save_as(file)
   data=file.read_bytes()
   magic,version,length=struct.unpack_from('<III',data)
   assert magic==0x46546c67 and version==2 and length==len(data)
   n,tag=struct.unpack_from('<II',data,12);doc=json.loads(data[20:20+n])
   assert tag==0x4e4f534a and len(doc['skins'])==1
   assert {'body_sway','face__jaw_open_close'}<=set(x['name'] for x in doc['animations'])
   skin=next(n for n in doc['nodes'] if n.get('name')=='face__head_skin')
   assert doc['meshes'][skin['mesh']]['primitives'][0].get('targets')
   page.locator('#neo-assembly-back').click()
   print('NEO_CHARACTER_BROWSER_PASS',kind,len(data),flush=True)
  assert not errors,errors
  browser.close()
finally:server.shutdown()
