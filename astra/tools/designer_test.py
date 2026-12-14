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
    page = browser.new_page(viewport={"width": 1040, "height": 920}, device_scale_factor=1.15)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: errors.append(e.text[:900]) if e.type == "error" else None)
    page.set_default_timeout(14500)
    page.goto(url + "character.html")
    page.wait_for_selector("canvas.astra-model")

    def capture(name):
        page.wait_for_timeout(650)
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path="checks/design-" + name + ".jpg", quality=95)
        assert not errors, errors

    def select(k, val):
        page.select_option("#design-" + k, str(val))

    def expect(name):
        page.wait_for_function(
            "key=>document.querySelector('.astra-model')?.dataset.loadout.split(' ').includes(key)",
            arg=name,
        )

    page.click("#design summary")
    page.click("[data-view=face]")
    capture("native")
    for k, v in [
        ("jaw", 2),
        ("build", 2),
        ("age", 57),
        ("scar", "true"),
        ("complexion", "bronze"),
        ("hair", "short"),
    ]:
        select(k, v)
    capture("veteran")
    select("implant", "true")
    expect("Optic")
    capture("implant")
    page.click("[data-view=full]")
    page.click("#workbench summary")
    page.select_option("#motion", "LowBlade")
    assert page.is_disabled("#marked")
    page.click("#workbench summary")
    page.select_option("#subject", "foe")
    expect("Skull")
    capture("demon")
    select("form", "mutant")
    select("tendrils", "false")
    page.wait_for_function(
        "()=>!document.querySelector('.astra-model')?.dataset.loadout.includes('Filaments')"
    )
    capture("mutant")
    with page.expect_download() as download:
        page.click("#save-project")
    data = json.loads(Path(download.value.path()).read_text())
    assert data["design"]["form"] == "mutant" and data["design"]["age"] == 57
    page.click("#defaults")
    expect("Crop")

    def load(payload):
        page.set_input_files(
            "#project",
            {
                "name": "astra.json",
                "mimeType": "application/json",
                "buffer": json.dumps(payload).encode(),
            },
        )

    load({**data, "equipment": {"head": "bad.glb"}})
    page.wait_for_function("()=>document.querySelector('#design-info').textContent.includes('отклонён')")
    assert page.input_value("#design-age") == "30"
    load(data)
    expect("Optic")
    assert page.input_value("#design-age") == "57"
    page.click("a.primary")
    expect("Optic")
    page.wait_for_selector("#stage[data-ready=true]")
    assert "Skull" not in page.get_attribute(".astra-model", "data-rival")
    capture("battle")
    page.click("[data-hit=center]")
    page.wait_for_function("()=>document.querySelector('#turn').textContent!=='Ход 1'")
    assert page.evaluate("localStorage.getItem('distortion.mvp.profile.v1.b11dev')") == None
    page.goto(url + "character.html")
    expect("Optic")
    page.click("[data-sex=female]")
    expect("Pony")
    page.click("#design summary")
    page.click("[data-view=face]")
    capture("female")
    page.click("#clear")
    expect("BaseShorts")
    assert "Optic" not in page.get_attribute(".astra-model", "data-loadout")
    assert not errors, errors
    print("PASS: body and face, both enemy forms, round trip, rejection, battle, isolated save")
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
