"""Drive actual editor controls and keep the exported files as review artifacts."""
from visual import run
import json


def proof(page,url,out):
    page.set_default_timeout(120000)
    def idle():
        page.wait_for_function('window.studio && !studio.busy')
        err=page.locator('#message.error')
        assert not err.count(),err.text_content()
    def click(selector):
        page.locator(selector).click()
        idle()
    def save(name,path):
        with page.expect_download() as job:
            page.locator('#'+name).click()
        job.value.save_as(out/path)
        idle()

    page.goto(url+'/concept.html')
    idle()
    result={}
    for who in ['male','scavenger','female']:
        page.select_option('#who',who)
        idle()
        click('#tabs button:nth-child(3)')
        click('#panel .switch button:first-child')
        click('#tabs button:first-child')
        page.screenshot(path=str(out/(who+'.jpg')),type='jpeg',quality=94)
        save('sheet',who+'-sheet.png')
        save('export',who+'.glb')
        check=page.evaluate('studio.lastExport')
        assert check['bytes']==(out/(who+'.glb')).stat().st_size
        assert check['bones']==(49 if who=='scavenger' else 55)
        assert page.evaluate('studio.engine.renderer.getContext().getError()')==0
        result[who]=check
        print(who,check,flush=True)
        if who=='scavenger':
            click('#tabs button:nth-child(2)')
            click('#panel .switch button:nth-child(2)')
            assert page.evaluate('studio.engine.meshes.length')==1
            click('#panel .switch button:first-child')
            assert page.evaluate('studio.engine.meshes.length')>=23
            click('#tabs button:first-child')
        if who=='male':
            click('#camera button:nth-child(2)')
            click('#panel input[type=checkbox]')
            box=page.locator('canvas').bounding_box()
            page.mouse.click(box['width']/2+box['x'],box['height']*.49+box['y'])
            idle()
            assert page.evaluate('studio.cfg.stamps.length')==1
            save('save','edit.json')
            before=page.evaluate('JSON.stringify(studio.cfg)')
            click('#reset')
            with page.expect_file_chooser() as picker:
                page.click('#open')
            picker.value.set_files(out/'edit.json')
            idle()
            assert page.evaluate('JSON.stringify(studio.cfg)')==before
            click('#tabs button:nth-child(3)')
            with page.expect_file_chooser() as picker:
                page.locator('#panel .row button').first.click()
            picker.value.set_files(out/'male.jpg')
            idle()
            assert page.evaluate('studio.engine.textures.size')==1
            click('#panel .row button:nth-of-type(2)')
            assert page.evaluate('studio.engine.textures.size')==0
    page.set_viewport_size(dict(width=390,height=844))
    click('#styles button:nth-child(4)')
    page.screenshot(path=str(out/'phone.png'))
    assert page.evaluate('document.documentElement.scrollWidth<=390')
    (out/'results.json').write_text(json.dumps(result,indent=2))


if __name__=='__main__':
    run(proof,'dist-concept')
