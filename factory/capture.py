"""Drive the real built laboratory and battle on an isolated loopback origin."""

import shutil, os, threading
from functools import partial
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from PIL import Image, ImageStat
from measure import Files
from compile_asset import ensure


def capture(dist, job, out):
    shots = []
    errors = []
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory=dist)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    executable_path=os.getenv("FACTORY_CHROME")
                    or shutil.which("chromium")
                    or shutil.which("google-chrome"),
                    args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
                )
                page = browser.new_page(
                    viewport={"width": 1170, "height": 820}, device_scale_factor=1, locale="ru-RU"
                )
                page.set_default_timeout(45000)
                base = f"http://127.0.0.1:{server.server_port}/"
                page.route(
                    "**/*",
                    lambda route: (
                        route.continue_() if route.request.url.startswith(base) else route.abort()
                    ),
                )
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on(
                    "console",
                    lambda e: (
                        errors.append(e.text[:500])
                        if e.type == "error" or "THREE.WebGLProgram" in e.text
                        else None
                    ),
                )
                page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
                page.goto(base + "character.html")
                page.wait_for_selector("canvas.astra-model")
                page.click("#design summary")
                page.select_option("#subject", "foe")
                page.select_option("#design-enemy", job["id"])
                page.wait_for_function(
                    "id=>document.querySelector('.astra-model')?.dataset.loadout.startsWith(id+' ')",
                    arg=job["id"],
                )
                page.click("#workbench summary")
                creature = job["version"] == 2
                suffix = "Blade" if job["animation"] == "blade" else ""
                page.wait_for_function(
                    "clip=>Array.from(document.querySelector('#motion').options).some(o=>o.value===clip)",
                    arg="Mid" + suffix,
                )
                page.select_option("#motion", "Guard" + suffix)
                page.wait_for_function(
                    "()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('motion_report.json')&&r.responseEnd)"
                )
                page.wait_for_timeout(250)

                def shot(name, element):
                    page.wait_for_timeout(400)
                    file = name + ".jpg"
                    page.locator(element).screenshot(
                        type="jpeg", path=out / file, quality=94, timeout=45000
                    )
                    with Image.open(out / file) as im:
                        ensure(max(ImageStat.Stat(im).stddev) > 8, "Blank shot " + name)
                    shots.append(file)
                    ensure(not errors, str(errors[:3]))

                for name, clip, phase, yaw, view in [
                    ("front", "Stand", 250, 0, "full"),
                    ("back", "Stand", 250, 180 if creature else 175, "full"),
                    *(
                        [
                            ("side", "Stand", 250, 90, "full"),
                            ("face", "Guard", 160, 29, "face"),
                            ("high", "High", 460, 55, "full"),
                            ("stride", "Walk", 210, 75, "full"),
                        ]
                        if creature
                        else []
                    ),
                    ("guard", "Guard", 400, 35, "full"),
                    ("contact", "Mid", 460, 48 if creature else 28, "full"),
                    ("low", "Low", 460, 25, "full"),
                    ("down", "Down", 999, 28, "full"),
                    ("hand", "Guard", 400, -46, "hand"),
                ]:
                    page.click("[data-view=" + view + "]")
                    page.select_option("#motion", clip + suffix)
                    for key, v in [("timeline", phase), ("yaw", yaw)]:
                        page.locator("#" + key).evaluate(
                            "(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}", v
                        )
                    page.wait_for_function(
                        "()=>document.querySelector('#pause').getAttribute('aria-pressed')==='true'"
                    )
                    shot(name, "canvas.astra-model")
                ensure(
                    page.evaluate(
                        """()=>!!window.LabR12.combat.enemyById(document.querySelector('#design-enemy').value)"""
                    ),
                    "No matching R12 bestiary ID. Choose an existing target.",
                )
                page.set_viewport_size({"width": 390, "height": 844})
                page.goto(base + "battle.html")
                page.wait_for_selector("#stage[data-ready=true]")
                rival = page.get_attribute(".astra-model", "data-rival")
                ensure(rival.split()[0] == job["id"], "Battle loaded the wrong model")
                shot("battle", ".combat")
                page.click("[data-hit=center]")
                page.wait_for_function("()=>document.querySelector('#turn').textContent!=='Ход 1'")
                ensure(
                    not errors
                    and page.evaluate("localStorage.getItem('distortion.mvp.profile.v1.b11dev')") == None,
                    "Unexpected save or browser error " + str(errors[:3]),
                )
                browser.close()
        finally:
            server.shutdown()
    return shots
