"""Capture S5.3 vs S6.1 from identical views and actual loaded models."""
from visual import run
import json
import hashlib

def proof(page,url,out):
    page.set_default_timeout(120000)
    def idle():
        page.wait_for_function('window.studio && !studio.busy')
        err=page.locator('#message.error')
        assert not err.count(),err.text_content()
    def click(selector):
        page.locator(selector).click()
        idle()
    page.goto(url+'/concept.html')
    idle()
    report={}
    for who in ['male','female','scavenger']:
        page.select_option('#who',who)
        idle()
        click('#tabs button:first-child')
        click('#panel .switch button:nth-child(2)')
        canvas=page.locator('canvas')
        def capture(tag):
            result={}
            for focus,idx in [('body',1),('head',2)]:
                click(f'#camera button:nth-child({idx})')
                file=out/f'{who}-{tag}-{focus}.png'
                canvas.screenshot(path=str(file))
                result[focus]=hashlib.sha256(file.read_bytes()).hexdigest()
            return result
        before=capture('s53')
        click('#panel .switch button:nth-child(3)')
        after=capture('s61')
        assert before['body']!=after['body'],who+' body unchanged'
        assert before['head']!=after['head'],who+' face unchanged'
        assert page.evaluate('studio.engine.renderer.getContext().getError()')==0
        with page.expect_download() as job:
            page.locator('#export').click()
        job.value.save_as(out/f'{who}-s61.glb')
        idle()
        report[who]={'before':before,'after':after,'shape':page.evaluate('studio.cfg.shape'),
                     'export':page.evaluate('studio.lastExport')}
    # Advanced reference tool is part of the same workshop; lazy dialog avoids duplicate canvas selectors.
    page.locator('#from-image').click()
    assert page.locator('#ref-dialog').is_visible()
    assert page.locator('#ref-go').is_disabled()
    page.locator('#ref-close').click()
    assert not page.locator('#ref-dialog').is_visible()
    (out/'s61-review.json').write_text(json.dumps(report,indent=2))

if __name__=='__main__':
    run(proof,'dist-concept')
