import functools
import http.server
import json
import pathlib
import shutil
import struct
import threading
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

dist = pathlib.Path('astra/dist-engine')
assert (dist/'studio/MESHOPTIMIZER-LICENSE.md').is_file()
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=dist))
threading.Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
                                    args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page = browser.new_page(viewport={'width': 1000, 'height': 850}, accept_downloads=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/engine.html')
        page.locator('a[href="studio/static-lod.html"]').click()
        page.locator('#lod-file').set_input_files('fixture.glb')
        page.locator('#lod-run').click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Готово')")
        assert '512 → ' in page.locator('#lod-stats').inner_text()
        assert page.locator('#lod-preview').get_attribute('aria-pressed') == 'true'
        page.locator('#view').screenshot(path='lod-review/lod.png')
        page.locator('#lod-original').click()
        assert page.locator('#lod-original').get_attribute('aria-pressed') == 'true'
        page.locator('#view').screenshot(path='lod-review/source.png')
        with page.expect_download() as downloaded:
            page.locator('#lod-save').click()
        output = pathlib.Path('lod-review/neo-static-lod.glb')
        downloaded.value.save_as(output)
        data = output.read_bytes()
        size, tag = struct.unpack_from('<II',data,12)
        assert data[:4] == b'glTF' and tag == 0x4e4f534a
        doc = json.loads(data[20:20+size])
        assert any(n.get('name') == 'NEO_ATTACH' for n in doc['nodes'])
        prim = doc['meshes'][0]['primitives'][0]
        assert {'NORMAL','TEXCOORD_0','TANGENT'} <= prim['attributes'].keys()
        triangles = doc['accessors'][prim['indices']]['count']//3
        assert 0 < triangles < 512 and '→ '+str(triangles)+' ' in page.locator('#lod-stats').inner_text()
        assert not errors, errors
        print('NEO_STATIC_LOD_BROWSER_PASS', triangles, flush=True)
finally:
    server.shutdown()
