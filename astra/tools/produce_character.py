"""One workshop job -> checked GLB, working project, inspection sheet, still."""
from pathlib import Path
import json
import sys
from visual import run


def produce(page,url,out):
    def idle():
        page.wait_for_function('window.studio && !studio.busy')
        errors=page.locator('#message.error')
        if errors.count():
            raise ValueError(errors.text_content())

    page.set_default_timeout(120000)
    recipe=Path(sys.argv[2]).resolve()
    page.goto(url+'/concept.html?who='+str(json.loads(recipe.read_text())['who']))
    idle()
    with page.expect_file_chooser() as picker:
        page.click('#open')
    picker.value.set_files(recipe)
    idle()
    for action,filename in [('save','recipe.json'),('export','model.glb'),('frame','portrait.png'),('sheet','sheet.png')]:
        with page.expect_download() as job:
            page.locator('#'+action).click()
        job.value.save_as(out/filename)
        idle()
    report=page.evaluate('studio.lastExport')
    assert report['bytes']==(out/'model.glb').stat().st_size
    (out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    print(report)


if __name__=='__main__':
    run(produce,'dist-concept')
