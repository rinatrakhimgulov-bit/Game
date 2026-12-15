"""Real browser A/B cadence. Software renderer is not a target phone."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.set_viewport_size(dict(width=844,height=390))
    page.goto(url+'/material-scene.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.setReviewView(true)')
    page.click('#m5-device-pair')
    page.wait_for_function("environmentLab.devicePair.active")
    before=page.evaluate('environmentLab.sceneMaterials.stats().moisture')
    page.click('#m5-device-pair')
    assert page.evaluate("environmentLab.devicePair.result.status==='cancelled'")
    assert page.evaluate("document.getElementById('m5-enabled').checked")
    page.click('#m5-device-pair')
    page.wait_for_function("environmentLab.devicePair.active")
    frozen=page.evaluate('environmentLab.sceneMaterials.stats().moisture')
    page.wait_for_function("environmentLab.devicePair.phase==='enhanced'")
    assert page.evaluate('environmentLab.sceneMaterials.stats().moisture')==frozen
    page.wait_for_function("environmentLab.devicePair.result?.status==='complete'",timeout=120000)
    with page.expect_download() as dl:
        page.click('#m5-device-save')
    dl.value.save_as(out/'device-ab.json')
    r=json.loads((out/'device-ab.json').read_text())
    for k in ('baseline','enhanced'):
        assert r[k]['elapsedMs']>=20000
        assert r[k]['submittedFramesPerSecond']>0
        assert r[k]['meta']['materials']['moisture']==frozen
        assert 'signature' not in r[k]['meta']
    for k in ('width','height','scale','settings','materials','fpsCap'):
        assert r['baseline']['meta'][k]==r['enhanced']['meta'][k]
    assert page.evaluate("document.getElementById('m5-enabled').checked")
    page.locator('#stage').screenshot(path=str(out/'device-ab.png'))
    print(r,flush=True)

if __name__=='__main__':
    run(proof)
