"""Exercise the actual NEO menu and technical biped in Chromium."""
import shutil
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
root=Path(__file__).resolve().parents[1]/'dist-engine'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root))
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1050,'height':920},accept_downloads=True)
    page.set_default_timeout(60000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/engine.html')
    page.locator('a[href="studio/locomotion-lab.html"]').click()
    page.wait_for_function("document.querySelector('#loc-stats')?.dataset.state === 'idle'")
    page.locator('#loc-demo').click()
    page.wait_for_function("document.querySelector('#loc-stats')?.dataset.state === 'moving'")
    page.locator('#loc-view').screenshot(path=out/'walking.png')
    page.wait_for_function("document.querySelector('#loc-status')?.textContent.includes('Прогон завершён')")
    metrics=page.locator('#loc-stats').evaluate("el=>({...el.dataset})")
    assert float(metrics['miss'])<.002 and float(metrics['slide'])<.002, metrics
    assert float(metrics['distance'])>1 and int(metrics['steps'])>=10 and metrics['state']=='idle', metrics
    page.screenshot(path=out/'complete.png',full_page=True)
    page.locator('#loc-reset').click()
    page.wait_for_function("Number(document.querySelector('#loc-stats')?.dataset.distance) === 0")
    assert not errors,errors
    print('NEO_LOCOMOTION_BROWSER_PASS',metrics,flush=True)
    browser.close()
finally:
 server.shutdown()
 server.server_close()
