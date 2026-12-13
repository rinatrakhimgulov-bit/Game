"""Repeatable local comparison. This is a browser probe, not a phone benchmark."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import argparse
import json
from pathlib import Path
import shutil
import threading
from playwright.sync_api import sync_playwright


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def measure(browser, url):
    page = browser.new_page(
        viewport={"width": 390, "height": 844},
        is_mobile=True,
        device_scale_factor=1.5,
        has_touch=True,
        locale="ru-RU",
    )
    page.set_default_timeout(45000)
    page.add_init_script("""{
      const draw = WebGL2RenderingContext.prototype.drawElements;
      const raf = window.requestAnimationFrame.bind(window);
      let stamp, marked;
      window.sample={frames:[], calls:0, tris:0};
      window.requestAnimationFrame = cb => raf(t => {stamp=t; cb(t)});
      WebGL2RenderingContext.prototype.drawElements=function(mode,n,...rest){
        if(this.canvas.classList.contains('astra-model') && this.canvas.isConnected
             && this.getParameter(this.FRAMEBUFFER_BINDING)===null){
          if(!sample.first) sample.first=performance.now();
          if(stamp && stamp!==marked){
            marked=stamp;
            sample.frames.push(performance.now());
            sample.calls=sample.tris=0;
          }
          sample.calls++;
          if(mode===this.TRIANGLES)sample.tris+=n/3;
        }
        return draw.call(this,mode,n,...rest);
      };
    }""")
    runs = []
    for kind in ("cold", "reload"):
        page.goto(url + "battle.html")
        page.wait_for_function("() => sample.frames.length>=3")
        page.wait_for_timeout(3500)
        data = page.evaluate("""() => {
          const list=performance.getEntriesByType('resource');
          const gl=document.querySelector('canvas.astra-model').getContext('webgl2');
          const f=sample.frames.slice(1);
          return {
            firstDrawMs:Math.round(sample.first),
            ready:document.querySelector('#stage').dataset.astra,
            width:gl.drawingBufferWidth, height:gl.drawingBufferHeight,
            fps:+(1000*(f.length-1)/(f.at(-1)-f[0])).toFixed(2), frames:f.length,
            triangles:Math.round(sample.tris), drawCalls:sample.calls,
            heapMiB:+(performance.memory.usedJSHeapSize/1048576).toFixed(1),
            resources:list.length, transferBytes:list.reduce((s,v)=>s+v.transferSize,0)
          }
        }""")
        assert data["ready"] == "battle" and data["triangles"] > 10000, data
        runs.append({"cache": kind, **data})
    page.close()
    return runs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dist", type=Path, nargs="?", default=Path("dist"))
    parser.add_argument("--trials", type=int, default=3)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory=args.dist)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=shutil.which("chromium"),
                args=[
                    "--enable-unsafe-swiftshader",
                    "--use-angle=swiftshader",
                    "--enable-precise-memory-info",
                ],
            )
            url = f"http://127.0.0.1:{server.server_port}/"
            print(
                json.dumps(
                    {
                        "chromium": browser.version,
                        "samples": [measure(browser, url) for _ in range(args.trials)],
                    },
                    indent=2,
                )
            )
            browser.close()
        server.shutdown()
