"""Mobile integration tests on the packaged labs, isolated from the real save."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import shutil
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
screens = root / "checks"
screens.mkdir(exist_ok=True)


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(browser, url):
    page = browser.new_page(
        viewport={"width": 390, "height": 844},
        device_scale_factor=1.75,
        has_touch=True,
        is_mobile=True,
        locale="ru-RU",
    )
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:400]) if m.type == "error" else None)
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)

    def click(selector):
        page.locator(selector).first.click()

    def capture(name):
        page.wait_for_timeout(300)
        page.screenshot(path=screens / ("lab-" + name + ".jpg"), quality=94, full_page=True)

    def expect(word):
        page.wait_for_function(
            "word=>document.querySelector('.astra-model')?.dataset.loadout?.split(' ').includes(word)",
            arg=word,
        )
        return page.locator(".astra-model").get_attribute("data-loadout")

    page.goto(url + "character.html")
    initial = expect("arcBlade")
    assert all(
        v in initial.split() for v in ["Hauberk", "Webbing", "Gloves", "Greaves", "Treads", "cape"]
    )
    capture("character")
    for view in ["face", "hand", "back"]:
        click(f"[data-view={view}]")
        capture(view)
    click("[data-view=face]")
    page.select_option("select[name=head]", "r10_headset")
    expect("Breather")
    capture("mask")
    click("[data-view=full]")
    click("[data-sex=female]")
    expect("female")
    capture("female")
    click("#clear")
    bare = expect("BaseShorts")
    assert "Body" in bare and "BaseTop" in bare
    assert not set(bare.split()).intersection({"Shirt", "Pants", "Boots", "Belt"})
    capture("female-base")
    assert all(
        k not in bare.split() for k in ["Gloves", "Greaves", "cape", "arcBlade", "Hauberk", "Breather"]
    )
    click("a.primary")
    assert expect("female") == bare
    click('nav a[href="character.html"]')
    expect("female")
    click("[data-sex=male]")
    click("#reset")
    assert expect("arcBlade") == initial
    click("a.primary")
    assert expect("arcBlade") == initial
    turn = page.locator("#turn")
    capture("battle")
    cdp = page.context.new_cdp_session(page)
    for i, point in enumerate([(180, 280), (180, 280), (180, 614), (310, 490)]):
        if "Победа" in page.locator("#state").inner_text():
            break
        page.wait_for_selector("#stage[data-ready=true]")
        for event, points in [
            ("touchStart", [dict(x=175, y=489)]),
            ("touchMove", [dict(x=point[0], y=point[1])]),
            ("touchEnd", []),
        ]:
            cdp.send("Input.dispatchTouchEvent", dict(type=event, touchPoints=points))
        if i == 0:
            page.wait_for_selector("#replay:enabled")
            prev = turn.inner_text(), page.locator(".health").inner_text()
            click("#replay")
            page.wait_for_function(
                "() => document.querySelector('#log').textContent.startsWith('Герой')"
            )
            page.wait_for_selector("#replay:enabled")
            assert prev == (turn.inner_text(), page.locator(".health").inner_text())
        page.wait_for_function(
            "()=>document.querySelector('#stage').dataset.ready==='true'||['Победа','Поражение'].includes(document.querySelector('#state').innerText)"
        )
    click("#new")
    assert turn.inner_text() == "Ход 1"
    page.select_option("#location", "street")
    page.wait_for_function(
        "()=>document.querySelector('#stage').style.getPropertyValue('--location').includes('street.webp')"
    )
    assert page.evaluate("localStorage.getItem('distortion.mvp.profile.v1.b11dev')") == None
    # A timeout before the first attack has no preceding hero clip to borrow.
    page.wait_for_selector("#stage[data-ready=true]")
    page.wait_for_function(
        """() => document.querySelector('#turn').textContent === 'Ход 3'
              && document.querySelector('#stage').dataset.ready === 'true'""",
        timeout=25000,
    )
    assert page.locator("#log").inner_text().startswith("Искажённый")
    assert not errors, errors
    print(
        "Labs PASS: shared dressed/stripped hero, 4 views, masks, swipes, replay, restart, arena, first turn timeout, isolated save.",
        flush=True,
    )


with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory=root / "dist")) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=shutil.which("chromium"),
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
        )
        exercise(browser, f"http://127.0.0.1:{server.server_port}/")
        browser.close()
    server.shutdown()
