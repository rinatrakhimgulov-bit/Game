"""Run the actual browser renderer and save an unretouched technical swatch."""
import functools,json,shutil,sys,threading,subprocess
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright

def main():
    out=Path(sys.argv[1]).resolve();root=Path(__file__).resolve().parents[2]/"astra"
    subprocess.run([str(root/"node_modules/.bin/esbuild"),"tools/material-preview.mjs","--bundle","--outfile="+str(out/"preview.js")],cwd=root,check=True)
    (out/"preview.html").write_text('<!doctype html><meta charset="utf-8"><title>Astra S5.1 actual PBR swatches</title><style>body{margin:0;background:#282b30;color:#eee;font:18px sans-serif}header{width:960px;display:grid;grid-template-columns:repeat(4,1fr);text-align:center;padding:12px 0}</style><header><span>Skin</span><span>Fabric</span><span>Steel / rust</span><span>Chitin</span></header><script type="module" src="preview.js"></script>')
    server=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(SimpleHTTPRequestHandler,directory=str(out)))
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as p:
            executable=shutil.which("chromium") or shutil.which("google-chrome") or shutil.which("chromium-browser")
            browser=p.chromium.launch(executable_path=executable,headless=True,args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
            page=browser.new_page(viewport={"width":960,"height":346},device_scale_factor=1)
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("console",lambda m:errors.append(m.text) if m.type=="error" and "favicon.ico" not in m.text and "404" not in m.text else None)
            page.goto(f"http://127.0.0.1:{server.server_port}/preview.html")
            page.wait_for_function("window.done===true",timeout=60000)
            result=page.evaluate("window.result");errors+=page.evaluate("window.errors")
            assert not errors,errors
            assert len(result["rows"])==4 and result["rendered"]>=4 and result["pixel"][3]==255,result
            page.screenshot(path=str(out/"actual_webgl_swatches.png"))
            (out/"runtime_report.json").write_text(json.dumps(result,indent=2))
            browser.close()
            print("S5_WEBGL_PASS",json.dumps(result),flush=True)
    finally:server.shutdown();server.server_close()
if __name__=="__main__":main()
