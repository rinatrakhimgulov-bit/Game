"""Real browser A3 input, generated mesh, landmark and recipe export validation."""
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
            page.get_by_role('link',name='Кисти и стопы A3').click()
            page.wait_for_function('window.astraDigits && astraDigits.model.digits.length===5')
            page.screenshot(path=str(out/'hand.png'),full_page=True)
            page.select_option('#kind','foot')
            page.select_option('#side-select','L')
            page.select_option('#resolution','84')
            page.click('#build')
            page.wait_for_function("astraDigits.recipe.kind==='foot' && astraDigits.recipe.side==='L'")
            a=page.evaluate('astraDigits.model.audit')
            assert a['components']==1 and a['boundary']==0 and a['nonManifold']==0 and a['orientationErrors']==0 and a['degenerate']==0,a
            page.screenshot(path=str(out/'foot.png'),full_page=True)
            for button,name in [('save-recipe','recipe.json'),('save-anchors','landmarks.json'),('save-obj','foot.obj'),('save-glb','foot.glb')]:
                with page.expect_download(timeout=120000) as dl:page.click('#'+button)
                dl.value.save_as(out/name)
            r=json.loads((out/'recipe.json').read_text())
            marks=json.loads((out/'landmarks.json').read_text())
            assert marks['kind']=='foot' and marks['side']=='L' and len(marks['digits'])==5 and marks['units']=='metres'
            data=(out/'foot.glb').read_bytes()
            magic,version,length=struct.unpack_from('<III',data)
            assert magic==0x46546c67 and version==2 and length==len(data)
            size,kind=struct.unpack_from('<II',data,12)
            assert kind==0x4e4f534a
            doc=json.loads(data[20:20+size])
            assert len(doc['meshes'])==1 and not doc.get('skins')
            assert (out/'foot.obj').read_text().count('\no ')==1
            page.select_option('#kind','hand');page.click('#reset')
            page.locator('#load-recipe').set_input_files(str(out/'recipe.json'))
            page.wait_for_function("astraDigits.recipe.kind==='foot'")
            assert page.evaluate('astraDigits.recipe')==r and page.evaluate('astraDigits.model.audit')==a
            page.set_viewport_size({'width':430,'height':850})
            page.screenshot(path=str(out/'mobile-layout.png'),full_page=True)
            assert not errors,errors
            print('STUDIO_A3_BROWSER',json.dumps({'footAudit':a,'landmarks':len(marks['anchors']),'glbBytes':len(data),'recipeRoundTrip':True,'rigged':False}),flush=True)
            browser.close()
    finally:server.shutdown()

if __name__=='__main__':main()
