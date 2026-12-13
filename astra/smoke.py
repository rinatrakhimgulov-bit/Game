"""Fresh mobile Chromium profile. Only interact through R12 controls."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
import threading

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
screens = root / "checks"
screens.mkdir(exist_ok=True)
page_name = "index.html"


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def test(browser, url, heavy):
    prefix = "survivor" if heavy else "field"
    w, h = (390, 844) if heavy else (360, 740)
    context = browser.new_context(
        viewport=dict(width=w, height=h),
        device_scale_factor=2,
        has_touch=True,
        is_mobile=True,
        locale="ru-RU",
    )
    page = context.new_page()
    page.set_default_timeout(12000)
    errors = []
    requests = []
    page.on("request", lambda r: requests.append(r.url))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(r.url[:100]) if r.status >= 400 else None)
    page.on(
        "console",
        lambda m: (
            errors.append(m.text[:300]) if "THREE.WebGLProgram" in m.text or "Astra:" in m.text else None
        ),
    )
    page.goto(url, timeout=60000)
    touch = context.new_cdp_session(page)

    def state():
        return json.loads(page.evaluate("localStorage['distortion.mvp.profile.v1.b11dev']"))

    def click(selector):
        page.locator(selector + ":visible").first.click()

    def capture(name, delay=300):
        page.wait_for_timeout(delay)
        page.screenshot(path=screens / f"{prefix}-{name}.jpg", quality=94)

    def loadout(host):
        canvas = page.locator(f'[data-astra="{host}"] canvas.astra-model')
        canvas.wait_for(state="visible")
        assert canvas.evaluate("e=>e.width>0 && e.height>0")
        return canvas.get_attribute("data-loadout")

    def dress(*ids):
        click("#hero2-bag-jump")
        for item in ids:
            click(f'[data-bag-item="{item}"]')
            click(f'[data-equip="{item}"]')
            assert item in state()["equipment"].values()
        click("#hero2-equip-jump")

    page.fill("#character-name", "Север")
    if not heavy:
        click("label:has(input[value=female])")
    click("#create-confirm")
    assert loadout("hub").startswith("male " if heavy else "female ")
    assert not any(
        "/enemies/" in path or "/equipment/" in path or "/weapons/" in path for path in requests
    )
    click("#hud-settings")
    click("#dev-gear")
    click("[data-nav=hub]")
    click("[data-nav=profile]")
    dress("lightArmor", "basicBlade")
    assert "basicBlade" in loadout("profile")
    capture("light")
    if heavy:
        dress("nailBat")
        assert page.locator("canvas.astra-model").count() == 0
        page.locator("#hero-preview canvas.front-fitting").wait_for(state="visible")
        dress(
            "pulseBlade",
            "aegisArmor",
            "survivor_head",
            "survivor_legs",
            "survivor_feet",
            "survivor_hands",
        )
    fitted = loadout("profile")
    assert ("pulseBlade" in fitted and "Gloves" in fitted) == heavy
    capture("profile")
    click("#portrait-view")
    click(".ge-motion")
    capture("portrait")
    click(".ge-motion")
    click("[data-nav=hub]")
    assert loadout("hub") == fitted
    capture("hub")
    click("[data-nav=chapters]")
    click("#campaign-enter-1")
    before = state()
    click("#start-battle")
    assert loadout("battle") == fitted
    assert state()["activeEnemy"] == "sentinel"
    unused = "/female.glb" if heavy else "/male.glb"
    assert not any(path.endswith(unused) for path in requests)
    assert sum(path.endswith("/enemies/sentinel.glb") for path in requests) == 1
    capture("arena", 550)
    click("#backpack-open")
    click("#backpack-close")
    click("[data-screen=battle] .b213-toggle")
    capture("compact")
    click("[data-screen=battle] .b213-toggle")
    assert state()["items"] == before["items"]
    for i in range(24):
        page.wait_for_function("""()=>document.body.dataset.view==='result' ||
                                   document.querySelector('#arena').dataset.ready==='true'""")
        if page.locator("body").get_attribute("data-view") == "result":
            break
        assert loadout("battle") == fitted
        # Three genuine touch directions. The heavy set attempts the first combo.
        dx, dy = [(0, -135), (0, -135) if heavy else (120, 0), (0, 130)][i % 3]
        x, y = round(0.4 * w), round(0.54 * h)
        for event, points in [
            ("touchStart", [dict(x=x, y=y)]),
            ("touchMove", [dict(x=x + dx, y=y + dy)]),
            ("touchEnd", []),
        ]:
            touch.send("Input.dispatchTouchEvent", dict(type=event, touchPoints=points))
        capture(f"hit-{i}", 320)
        if not state()["active"]:
            capture("finish", 530)
    after = state()
    assert page.locator("body").get_attribute("data-view") == "result"
    assert after["equipment"] == before["equipment"]
    assert after["wins"] == 1 and after["kills"]["sentinel"] == 1
    assert after["credits"] == before["credits"] + 20
    assert after["xp"] == before["xp"] + 25
    assert page.locator("#result-damage").inner_text() == "100"
    capture("result")
    print(prefix, fitted, page.locator("[data-screen=result]").inner_text(), flush=True)
    page.reload(timeout=60000)
    assert state()["equipment"] == before["equipment"] and state()["wins"] == 1
    assert not errors, errors
    context.close()


with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory=root / "dist")) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=shutil.which("chromium"),
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
        )
        for heavy in (True, False):
            test(browser, f"http://127.0.0.1:{server.server_port}/{page_name}", heavy)
        browser.close()
    server.shutdown()
