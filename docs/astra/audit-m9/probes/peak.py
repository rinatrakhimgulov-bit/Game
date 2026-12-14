"""Capture the nearest milliphase to maximum cloth contact on the actual lab canvas."""
from functools import partial
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import shutil
import sys
import threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path.cwd() / 'astra/tools'))
from measure import Files

root = Path(sys.argv[1]).resolve() / 'M9'
samples = json.loads((root / 'dense.json').read_text())['clothContacts']['ScavengerLappets']
peak = round(1000 * max(samples, key=lambda a: a[1])[0])
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Files, directory=root / 'lab')) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium"),
                                         args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
            page = browser.new_page(viewport={"width": 1170, "height": 820}, locale="ru-RU")
            base = f'http://127.0.0.1:{server.server_port}/'
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            page.goto(base + 'scavenger-character.html')
            page.wait_for_function("() => document.querySelector('.astra-model')?.dataset.loadout.startsWith('scavenger ')")
            page.click('#workbench summary')
            page.select_option('#motion', 'Down')
            page.wait_for_function("()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('motion_report.json')&&r.responseEnd)")
            page.wait_for_timeout(600)
            for yaw in [28, 135]:
                for key, value in [('timeline', peak), ('yaw', yaw)]:
                    page.locator('#' + key).evaluate(
                        "(el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))}", value)
                page.wait_for_function("()=>document.querySelector('#pause').getAttribute('aria-pressed')==='true'")
                assert int(page.input_value('#timeline')) == peak
                page.wait_for_timeout(900)
                page.locator('canvas.astra-model').screenshot(type='jpeg', path=root / f'phase{peak}-{yaw}.jpg', quality=94)
            browser.close()
    finally:
        server.shutdown()
