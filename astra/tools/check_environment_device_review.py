"""End-to-end browser audit; software browser measurements are not iPhone results."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.click('#review-mobile')
    page.wait_for_function('environmentLab.ready')
    page.click('#review-view')
    page.set_viewport_size({'width':844,'height':390})
    page.click('#device-start')
    page.wait_for_function("document.getElementById('device-start').textContent==='Отменить замер'")
    page.click('#device-start')
    page.wait_for_function("document.getElementById('device-info').textContent.includes('отменён')")
    assert page.locator('#device-save').is_disabled()
    page.click('#device-start')
    page.wait_for_function("!document.getElementById('device-save').disabled",timeout=120000)
    with page.expect_download() as job:
        page.click('#device-save')
    job.value.save_as(out/'device-review.json')
    report=json.loads((out/'device-review.json').read_text())
    assert report['status']=='complete' and report['elapsedMs']>=20000
    assert report['meta']['tier']=='mobile' and report['meta']['fpsCap']==30
    assert report['frames']>1 and report['intervalCount']==report['frames']-1
    assert report['p95IntervalMs']>=report['medianIntervalMs']>0
    assert 'signature' not in report['meta']
    page.locator('#stage').screenshot(path=str(out/'device-arena.png'))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
