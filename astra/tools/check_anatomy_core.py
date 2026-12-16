"""Exercise the actual bundled worker, camera, authoring controls and exports."""
import json
from visual import run

def check(page, url, out):
    page.set_default_timeout(90000)
    page.goto(url+'/studio/anatomy-core.html')
    report={}
    for step in ['skeleton','volume','anatomy','mutant']:
        if step!='skeleton':
            page.click('#'+step)
        page.wait_for_selector('body[data-ready="'+step+'"]')
        if step=='volume':
            page.select_option('#grid','156')
            page.click('#apply')
            page.wait_for_selector('body[data-ready="volume"]')
        assert not page.inner_text('#warning'),page.inner_text('#warning')
        report[step]=page.inner_text('#info')
        print(step,report[step],flush=True)
        for angle in ('front','side','back'):
            page.click('#'+angle)
            page.screenshot(path=str(out/(step+'-'+angle+'.png')))
        page.click('#front')
        if step=='anatomy':
            page.check('#isolate')
            page.screenshot(path=str(out/'layers.png'))
            page.select_option('#focus','pectoral')
            page.screenshot(path=str(out/'pectoral.png'))
            page.uncheck('#isolate')
            page.check('#bones')
            page.check('#balance')
            page.select_option('#focus','quadriceps')
            page.screenshot(path=str(out/'guide.png'))
            page.uncheck('#bones')
            page.uncheck('#balance')
            page.select_option('#focus','')
    page.locator('#settings details').filter(has_text='Художественная форма NEO').locator('summary').click()
    page.locator('#style-faceStyle').evaluate("el=>{el.value=.6;el.dispatchEvent(new Event('input',{bubbles:true}))}")
    page.click('#apply')
    page.wait_for_selector('body[data-ready="mutant"]')
    assert not page.inner_text('#warning')
    page.screenshot(path=str(out/'stylized-mutant.png'))
    for button in ['export','save']:
        with page.expect_download() as dl:
            page.click('#'+button)
        path=out/dl.value.suggested_filename
        dl.value.save_as(path)
        if button=='export':
            assert path.read_bytes()[:4]==b'glTF'
        else:
            saved=json.loads(path.read_text())
            assert saved['stage']=='mutant' and saved['style']['faceStyle']==.6
            page.click('#skeleton')
            page.wait_for_selector('body[data-ready="skeleton"]')
            page.set_input_files('#load',path)
            page.wait_for_selector('body[data-ready="mutant"]')
    page.set_viewport_size(dict(width=390,height=844))
    page.screenshot(path=str(out/'mobile.png'))
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    (out/'measurements.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':
    run(check,package='dist-engine')
