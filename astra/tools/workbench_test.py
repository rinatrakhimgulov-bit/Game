"""Exercise lab tooling on the same renderer shipped to the GitHub release."""

import json
from pathlib import Path
import shutil
import threading
from functools import partial
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from measure import Files


def exercise(browser, url):
    page = browser.new_page(
        viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=1.5
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: errors.append(e.text[:400]) if e.type == "error" else None)
    page.goto(url + "character.html")
    page.wait_for_selector("canvas.astra-model")
    page.click("#clear")
    page.click("#workbench summary")
    page.wait_for_function("() => document.querySelector('#pattern').options.length===16")
    page.select_option("#region", "hands")
    page.wait_for_timeout(650)
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path="checks/hands.png", full_page=True)
    page.select_option("#pattern", "vest")
    reports = []
    for sex in ["male", "female"]:
        page.click(f"[data-sex={sex}]")
        page.wait_for_function(
            "s=>document.querySelector('.astra-model').dataset.loadout.startsWith(s)", arg=sex
        )
        with page.expect_download() as file:
            page.click("#export-pattern")
        data = json.loads(Path(file.value.path()).read_text())
        assert data["sex"] == sex and data["kind"] == "vest" and list(data["profiles"]) == [sex]
        reports.append(data["profiles"][sex]["bounds"])
        page.wait_for_timeout(600)
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=f"checks/guide-{sex}.png", full_page=True)
    assert reports[0] != reports[1]
    page.select_option("#pattern", "")
    page.click("[data-layer=pants]")
    page.select_option("#fitting", "before")
    page.wait_for_function(
        "() => document.querySelector('.astra-model').dataset.loadout.includes('OriginalPants')"
    )
    assert "Брюки 216" in page.inner_text("#fit-result")
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path="checks/old-pants.jpg", full_page=True, quality=94)
    page.select_option("#fitting", "after")
    page.wait_for_function(
        "() => !document.querySelector('.astra-model').dataset.loadout.includes('OriginalPants')"
    )
    assert "Брюки 0" in page.inner_text("#fit-result")
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path="checks/new-pants.jpg", full_page=True, quality=94)
    assert page.locator("#motion option").count() == 14
    page.select_option("#motion", "Low")
    page.wait_for_selector("#marked:enabled")
    page.check("#marked")
    page.select_option("#keyframe", "2")
    page.wait_for_timeout(500)
    assert "Красный" in page.inner_text("#motion-info")
    assert page.input_value("#timeline") == "460"
    print(page.inner_text("#motion-info"))
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path="checks/motion-low.jpg", full_page=True, quality=95)
    page.click("#reset")
    page.wait_for_function("() => document.querySelector('#motion').value==='LowBlade'")
    page.select_option("#motion", "WalkBlade")
    assert page.locator("#keyframe option").count() == 13
    page.select_option("#keyframe", "4")
    assert "оси хвата" in page.inner_text("#motion-info")
    page.wait_for_timeout(550)
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path="checks/motion-walk.jpg", full_page=True, quality=95)
    page.uncheck("#marked")
    page.locator("#timeline").fill("720")
    assert page.get_attribute("#pause", "aria-pressed") == "true"
    page.wait_for_timeout(500)
    assert page.input_value("#timeline") == "720"
    page.click("#workbench summary")
    assert not errors, errors
    print("PASS: 15 patterns, region view, 2 distinct profiles, exports.")
    page.close()


if __name__ == "__main__":
    Path("checks").mkdir(exist_ok=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory="dist")) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=shutil.which("chromium"),
                args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
            )
            exercise(browser, f"http://127.0.0.1:{server.server_port}/")
            browser.close()
        server.shutdown()
