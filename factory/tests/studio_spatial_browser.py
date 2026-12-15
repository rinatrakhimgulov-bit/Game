"""S5.2 browser validation on the actual staged models, not spheres."""
import functools,json,shutil,sys,threading,subprocess
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright
def main():
    out=Path(sys.argv[1]).resolve();root=Path(__file__).resolve().parents[2]/"astra"
    rows=json.loads((out/"summary.json").read_text())
    subprocess.run([str(root/"node_modules/.bin/esbuild"),"tools/spatial-material-preview.mjs","--bundle","--outfile="+str(out/"preview.js")],cwd=root,check=True)
    (out/"preview.html").write_text('<!doctype html><meta charset="utf-8"><title>Astra S5.2 actual models</title><style>body{margin:0;background:#282b30;color:#eee;font:18px sans-serif}header{text-align:center;padding:12px 0;width:1200px}</style><header>ASTRA S5.2 / actual native models / technical material inspection</header><script type="module" src="preview.js"></script>')
    motion=len(sys.argv)>2
    if motion:
        for row in rows:
            name=row['id'].removeprefix('spatial_')
            source=Path(sys.argv[2]) if row['model']['part']!='Body' else root/'assets/animations'/f'{name}.glb'
            shutil.copyfile(source,out/row['id']/'motion.glb')
    server=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(SimpleHTTPRequestHandler,directory=str(out)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            executable=shutil.which("chromium") or shutil.which("google-chrome") or shutil.which("chromium-browser")
            browser=p.chromium.launch(executable_path=executable,headless=True,args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
            page=browser.new_page(viewport={"width":1200,"height":725},device_scale_factor=1)
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{server.server_port}/preview.html"+("?motion" if motion else ""))
            page.wait_for_function("window.done===true",timeout=60000)
            errors+=page.evaluate("window.errors");assert not errors,errors
            result=page.evaluate("window.result")
            assert len(result["rows"])==len(rows) and result["front"]["nonBackground"]>10000,result
            page.screenshot(path=str(out/"actual_webgl_front.png"))
            result["back"]=page.evaluate("window.draw(Math.PI)")
            assert result["back"]["nonBackground"]>10000,result
            page.screenshot(path=str(out/"actual_webgl_back.png"))
            if motion:
                result['mid']=[]
                for phase in [.18,.46,.8]:
                    probe=page.evaluate("phase=>window.probe(phase)",phase)
                    result['mid'].append(probe)
                    assert min(probe['changed'])>0,probe
                    assert all(pair['maxGap']<1e-5 for pair in probe['seams']),probe
                    page.screenshot(path=str(out/f'actual_webgl_mid_{phase}.png'))
            assert not errors, errors
            (out/"runtime_report.json").write_text(json.dumps(result,indent=2))
            browser.close();print("S5_2_WEBGL_PASS",json.dumps(result),flush=True)
    finally:server.shutdown();server.server_close()
if __name__=="__main__":main()
