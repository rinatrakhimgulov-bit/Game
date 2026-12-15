"""A1 real interactive browser and export proof. Does not claim rigged game assets."""
import json,struct,io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
import sys,shutil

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
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.wait_for_function('window.astraStudio && astraStudio.model.segments.length===15')
            page.screenshot(path=str(out/'neutral.png'))
            old=page.evaluate('astraStudio.model.segments[0].positions')
            page.click('#preset-slim')
            assert page.evaluate('astraStudio.recipe.anatomy.mass')==.7
            assert page.evaluate('astraStudio.model.segments[0].positions')!=old
            page.screenshot(path=str(out/'slim.png'))
            page.click('#preset-heavy')
            assert page.evaluate('astraStudio.recipe.anatomy.mass')==1.35
            page.screenshot(path=str(out/'heavy.png'))
            # Existing synthetic flat test raster, not generated character artwork.
            img=out/'reference-test.png';Image.new('RGB',(90,120),(100,120,140)).save(img)
            page.locator('#ref-file').set_input_files(str(img))
            page.wait_for_function("document.getElementById('ref-info').textContent.includes('90 × 120')")
            for button,name in [('save-recipe','recipe.json'),('save-obj','anatomy.obj'),('save-glb','anatomy.glb')]:
                with page.expect_download(timeout=60000) as dl:page.click('#'+button)
                dl.value.save_as(out/name)
            r=json.loads((out/'recipe.json').read_text())
            assert r['anatomy']['mass']==1.35
            data=(out/'anatomy.glb').read_bytes()
            magic,version,length=struct.unpack_from('<III',data)
            assert magic==0x46546c67 and version==2 and length==len(data)
            size,kind=struct.unpack_from('<II',data,12)
            assert kind==0x4e4f534a
            doc=json.loads(data[20:20+size])
            assert len(doc['meshes'])==15 and not doc.get('skins')
            assert all(m['primitives'][0]['attributes'].get('POSITION') is not None for m in doc['meshes'])
            assert (out/'anatomy.obj').read_text().count('\no ')==15
            page.click('#preset-neutral')
            page.locator('#load-recipe').set_input_files(str(out/'recipe.json'))
            page.wait_for_function('astraStudio.recipe.anatomy.mass===1.35')
            assert page.evaluate('astraStudio.recipe')==r
            page.set_viewport_size({'width':430,'height':850})
            page.screenshot(path=str(out/'mobile-layout.png'),full_page=True)
            page.set_viewport_size({'width':1200,'height':900})
            page.select_option('#surface-mode','fused')
            page.select_option('#surface-resolution','84')
            page.click('#surface-build')
            page.wait_for_function("astraStudio.model.topology==='implicit-fused-surface'",timeout=120000)
            a=page.evaluate('astraStudio.model.audit')
            print('STUDIO_A2_AUDIT',json.dumps(a),flush=True)
            assert a['components']==1 and a['boundary']==0 and a['nonManifold']==0 and a['orientationErrors']==0 and a['degenerate']==0
            page.screenshot(path=str(out/'fused-surface.png'),full_page=True)
            for button,name in [('save-recipe','fused-recipe.json'),('save-glb','fused.glb')]:
                with page.expect_download(timeout=120000) as dl:page.click('#'+button)
                dl.value.save_as(out/name)
            f=(out/'fused.glb').read_bytes()
            magic,version,length=struct.unpack_from('<III',f)
            assert magic==0x46546c67 and version==2 and length==len(f)
            size,kind=struct.unpack_from('<II',f,12)
            assert kind==0x4e4f534a
            fused=json.loads(f[20:20+size])
            assert len(fused['meshes'])==1 and not fused.get('skins')
            page.click('#preset-neutral')
            page.locator('#load-recipe').set_input_files(str(out/'fused-recipe.json'))
            page.wait_for_function("astraStudio.model.topology==='implicit-fused-surface'",timeout=120000)
            assert page.evaluate('astraStudio.model.audit')==a
            assert not errors,errors
            print('STUDIO_A1_BROWSER',json.dumps({'glbMeshes':len(doc['meshes']),'glbBytes':len(data),'recipeRoundTrip':True,'referenceImport':True,'mobileViewport':True,'rigged':False}),flush=True)
            browser.close()
    finally:server.shutdown()

if __name__=='__main__':main()
