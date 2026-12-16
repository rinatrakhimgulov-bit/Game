"""Real browser A4 head generation and export proof."""
import json,struct,sys,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
def main():
    root=Path(__file__).resolve().parents[1]/'dist-studio'
    out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            executable=shutil.which('chromium') or shutil.which('google-chrome')
            browser=p.chromium.launch(executable_path=executable,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page(viewport={'width':1200,'height':900},accept_downloads=True)
            page.set_default_timeout(120000)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.get_by_role('link',name='Голова и лицо A4').click()
            page.wait_for_function('window.astraHead && astraHead.model.segments.length===3')
            page.screenshot(path=str(out/'default-head.png'),full_page=True)
            page.evaluate("()=>{const el=document.getElementById('p-jawWidth');el.value='1.25';el.dispatchEvent(new Event('input'))}")
            page.click('#build')
            page.wait_for_function('astraHead.recipe.parameters.jawWidth===1.25')
            audits=page.evaluate('astraHead.model.audits')
            assert all(a['components']==1 and a['boundary']==0 and a['nonManifold']==0 and a['orientationErrors']==0 and a['degenerate']==0 for a in audits),audits
            page.screenshot(path=str(out/'changed-head.png'),full_page=True)
            for button,name in [('save-recipe','recipe.json'),('save-anchors','landmarks.json'),('save-glb','head.glb')]:
                with page.expect_download(timeout=120000) as dl:page.click('#'+button)
                dl.value.save_as(out/name)
            r=json.loads((out/'recipe.json').read_text())
            marks=json.loads((out/'landmarks.json').read_text())
            assert marks['units']=='metres' and 'L_eye_center' in marks['anchors']
            data=(out/'head.glb').read_bytes()
            magic,version,length=struct.unpack_from('<III',data)
            assert magic==0x46546c67 and version==2 and length==len(data)
            size,kind=struct.unpack_from('<II',data,12)
            doc=json.loads(data[20:20+size])
            assert kind==0x4e4f534a and len(doc['meshes'])==3 and not doc.get('skins')
            page.click('#reset')
            page.locator('#load-recipe').set_input_files(str(out/'recipe.json'))
            page.wait_for_function('astraHead.recipe.parameters.jawWidth===1.25')
            assert page.evaluate('astraHead.recipe')==r and page.evaluate('astraHead.model.audits')==audits
            assert not errors,errors
            print('STUDIO_A4_BROWSER',json.dumps({'audits':audits,'glbMeshes':len(doc['meshes']),'recipeRoundTrip':True,'rigged':False}),flush=True)
            page.locator('#f-enabled').evaluate("el=>{el.value=1;el.dispatchEvent(new Event('input'))}")
            page.click('#build')
            page.wait_for_function('astraHead.recipe.face.enabled===1')
            assert all(a['components']==1 and not a['boundary'] and not a['nonManifold'] and not a['degenerate'] and not a['orientationErrors'] for a in page.evaluate('astraHead.model.audits'))
            page.screenshot(path=str(out/'H1-face.png'))
            page.select_option('#layer-view','bones')
            page.screenshot(path=str(out/'H1-skull.png'))
            assert not errors,errors
            page.locator('#fit-enabled').evaluate("el=>{el.value=1;el.dispatchEvent(new Event('input'))}")
            page.click('#build')
            page.wait_for_function('astraHead.recipe.fit.enabled===1 && astraHead.model.fitReport.adjusted>0')
            page.screenshot(path=str(out/'H4-face.png'))
            with page.expect_download(timeout=120000) as dl:page.click('#save-morphs')
            dl.value.save_as(out/'H4-morphs.glb')
            data=(out/'H4-morphs.glb').read_bytes()
            size,kind=struct.unpack_from('<II',data,12)
            doc=json.loads(data[20:20+size])
            assert kind==0x4e4f534a and len(doc['meshes'][0]['primitives'][0]['targets'])==8
            assert not errors,errors
            browser.close()
    finally:server.shutdown()
if __name__=='__main__':main()
