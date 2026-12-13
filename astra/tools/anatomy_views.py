"""Inspect both authored bodies and independent clothes in the actual packaged lab."""

from pathlib import Path
import shutil
import threading
from functools import partial
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from measure import Files

out = Path("checks/anatomy")
out.mkdir(parents=True, exist_ok=True)
with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory="dist")) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=shutil.which("chromium"),
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
        )
        page = browser.new_page(viewport={"width": 1060, "height": 920}, device_scale_factor=1.1)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda e: errors.append(e.text[:400]) if e.type == "error" else None)
        page.goto(f"http://127.0.0.1:{server.server_port}/character.html")
        page.wait_for_selector("canvas.astra-model")
        page.click("#pause")

        def snap(key, yaw=0):
            page.locator("#yaw").evaluate(
                "(el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))}", yaw
            )
            page.wait_for_timeout(380)
            page.locator(".viewport").screenshot(path=out / (sex + "-" + key + ".jpg"), quality=94)

        def expect(part):
            page.wait_for_function(
                "key=>document.querySelector('.astra-model').dataset.loadout.split(' ').includes(key)",
                arg=part,
            )

        for sex in ["female", "male"]:
            page.click(f"[data-sex={sex}]")
            expect(sex)
            page.click("#clear")
            expect("BaseShorts")
            snap("front")
            snap("side", 90)
            snap("back", 179)
            page.click("[data-layer=pants]")
            expect("Pants")
            snap("pants", 25)
            page.click("[data-layer=shirt]")
            expect("Shirt")
            snap("clothes", -20)
            page.click("#reset")
            expect("arcBlade")
            snap("kit", 20)
            print(sex, "OK", flush=True)
        assert not errors, errors
        browser.close()
    server.shutdown()
