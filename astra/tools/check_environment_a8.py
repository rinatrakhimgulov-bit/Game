"""Check composition against the actual A8 renderer, including exported frame."""
from visual import run
from PIL import Image,ImageChops
import io,json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    def snap(name):
        stats=page.evaluate("""() => {
          environmentLab.paintAt(9200);
          return {camera:environmentLab.stage.cameraStats(),render:environmentLab.stage.renderStats(),light:environmentLab.stage.lightStats(),
          floor:Number(document.getElementById('floor').value),span:Number(document.getElementById('frame-span').value)};
        }""")
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return stats
    report={'baseline':snap('baseline')}
    page.click('#clinic-look')
    page.wait_for_function('environmentLab.ready')
    report['clinic']=snap('clinic')
    base=report['baseline']['camera'];new=report['clinic']['camera']
    assert abs((new['top']-new['bottom'])/(base['top']-base['bottom'])-1.20)<.001,report
    assert new['top']>base['top'] and new['bottom']<base['bottom'],report
    assert report['clinic']['light']['active'],report
    with page.expect_download() as job:
        page.click('#capture')
    job.value.save_as(out/'arena-export.png')
    im=Image.open(out/'arena-export.png').convert('RGB')
    assert im.width>300 and im.height>150 and abs(im.width/im.height-16/9)<.02
    assert max(hi-lo for lo,hi in im.getextrema())>60
    # Export must not be just the backdrop: compare against a real composited
    # browser capture at the same clock, allowing browser borders.
    page.evaluate('environmentLab.paintAt(0)')
    page.locator('#stage').screenshot(path=str(out/'export-comparison.png'))
    ref=Image.open(out/'export-comparison.png').convert('RGB').crop((1,1,1+im.width,1+im.height))
    diff=ImageChops.difference(im,ref)
    # Both render paths should contain the same scene; allow small raster/color differences.
    assert sum(v[0] for v in diff.resize((1,1)).getdata())<35
    page.click('#reset')
    page.wait_for_function('environmentLab.ready')
    report['reset']=snap('reset')
    assert report['reset']['camera']==base and not report['reset']['light']['active'],report
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
