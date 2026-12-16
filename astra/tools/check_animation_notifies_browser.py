"""Prove the menu entry, rendered playhead, cue playback and JSON restore."""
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
    with sync_playwright() as playwright:
        chrome = playwright.chromium.launch(
            executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
            args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        )
        page = chrome.new_page(viewport={'width': 1000, 'height': 850}, accept_downloads=True)
        page.set_default_timeout(30000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/engine.html')
        page.locator('a[href="studio/animation-notifies.html"]').click()
        page.locator('#notify-file').set_input_files(fixture)
        page.wait_for_function("document.querySelector('#notify-clip option')?.textContent === 'Calibration'")

        def move(second):
            page.locator('#notify-seek').evaluate("(el,t)=>{el.value=t;el.dispatchEvent(new Event('input',{bubbles:true}));}", second)
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")

        move(0)
        page.locator('#notify-view').screenshot(path=out / 'pose-zero.png')
        move(.625)
        page.locator('#notify-view').screenshot(path=out / 'pose-moved.png')
        with Image.open(out / 'pose-zero.png') as a, Image.open(out / 'pose-moved.png') as b:
            assert ImageChops.difference(a.convert('RGB'), b.convert('RGB')).getbbox(), 'Animation pose did not change'

        def mark(second, kind, name):
            move(second)
            page.locator('#notify-kind').select_option(kind)
            page.locator('#notify-label').fill(name)
            page.locator('#notify-add').click()

        mark(0, 'sound', 'Начало')
        mark(.25, 'footstep', 'Левая стопа')
        mark(.625, 'vfx', 'Вспышка')
        move(.8)
        assert page.locator('#notify-log li').count() == 0, 'Seeking fired a runtime event'
        page.locator('#notify-start').click()
        page.locator('#notify-play').click()
        page.wait_for_function("document.querySelector('#notify-play')?.textContent === 'Воспроизвести'")
        assert page.locator('#notify-log li').evaluate_all("items=>items.map(x=>x.dataset.eventId)") == ['e1','e2','e3']
        page.locator('#notify-loop').check()
        page.locator('#notify-start').click()
        page.locator('#notify-play').click()
        page.wait_for_function("document.querySelectorAll('#notify-log li').length >= 5")
        page.locator('#notify-play').click()
        assert page.locator('#notify-log li').evaluate_all("items=>items.slice(0,5).map(x=>x.dataset.eventId)") == ['e1','e2','e3','e1','e2']
        with page.expect_download() as downloaded:
            page.locator('#notify-save').click()
        saved = out / 'neo-animation-notifies.json'
        downloaded.value.save_as(saved)
        doc = json.loads(saved.read_text())
        assert [x['time'] for x in doc['clips'][0]['events']] == [0,.25,.625]
        assert len(doc['assetHash']) == 64
        page.reload()
        page.locator('#notify-file').set_input_files(fixture)
        page.wait_for_function("document.querySelector('#notify-clip option')?.textContent === 'Calibration'")
        page.locator('#notify-json').set_input_files(saved)
        page.wait_for_function("document.querySelectorAll('#notify-list li').length === 3")
        assert 'Левая стопа' in page.locator('#notify-list').inner_text()
        stale = out / 'wrong-glb.json'
        stale.write_text(json.dumps({**doc, 'assetHash': '0'*64}))
        page.locator('#notify-json').set_input_files(stale)
        page.wait_for_function("document.querySelector('#notify-status')?.textContent.includes('другому GLB')")
        assert page.locator('#notify-list li').count() == 3, 'Invalid import destroyed current marks'
        assert not errors, errors
        page.screenshot(path=out / 'editor.png', full_page=True)
        chrome.close()
    print('NEO_NOTIFY_BROWSER_PASS rendered motion, exact cue order and loops, reload, mismatch protection')
finally:
    server.shutdown()
    server.server_close()
