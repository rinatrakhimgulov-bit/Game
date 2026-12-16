"""Open the cumulative U1 menu and inspect a licensed textured/skinned sample."""
import json
import shutil
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

out, fixture = (Path(arg).resolve() for arg in sys.argv[1:3])
out.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[1] / 'dist-engine'
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root))
threading.Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
            args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        )
        page = browser.new_page(viewport={'width': 1050, 'height': 850}, accept_downloads=True)
        page.set_default_timeout(45000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/engine.html')
        page.locator('a[href="studio/asset-inspector.html"]').click()
        page.locator('#asset-file').set_input_files(fixture)
        page.wait_for_function("document.querySelector('#asset-status')?.textContent.startsWith('Готово:')")
        assert '19 костей' in page.locator('#asset-summary').inner_text()
        assert page.locator('#asset-bones').is_enabled() and page.locator('#asset-time').is_enabled()
        for mode in ('material', 'clay', 'wire'):
            page.locator('#asset-mode').select_option(mode)
            if mode == 'wire':
                page.locator('#asset-bones').check()
                page.locator('#asset-time').evaluate("(el)=>{el.value=0.73;el.dispatchEvent(new Event('input',{bubbles:true}));}")
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.locator('#asset-view').screenshot(path=out / (mode + '.png'))
        with Image.open(out/'material.png') as a, Image.open(out/'wire.png') as b:
            assert ImageChops.difference(a.convert('RGB'), b.convert('RGB')).getbbox()
        with page.expect_download() as downloaded:
            page.locator('#asset-save').click()
        target = out/'neo-asset-passport.json'
        downloaded.value.save_as(target)
        data = json.loads(target.read_text())
        assert data['totals']['triangles'] == 4672 and data['totals']['vertices'] == 3273
        assert data['totals']['jointNodes'] == 19 and data['skeletons'][0]['jointCount'] == 19
        assert sum(data['animations'][0]['channels'].values()) == 57
        assert [(m['slot'],m['image']) for m in data['materials'][0]['maps']] == [('baseColor',0)]
        assert not errors, errors
        browser.close()
    print('NEO_ASSET_INSPECTOR_BROWSER_PASS CesiumMan: 4672 triangles, 3273 vertices, 19 bones, 57 animation channels')
finally:
    server.shutdown()
    server.server_close()
