"""C5 master bypass and live cinematic-only A/B; no changes to scene or material configuration."""
from visual import run
from PIL import Image,ImageChops,ImageStat
import base64,json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.set_viewport_size(dict(width=1004,height=564))
    page.goto(url+'/cinematic-c5.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate("document.getElementById('pause').click()")
    page.click('#c3-settle')
    page.click('#c4-soft')
    def snap(name):
        row=page.evaluate("""async()=>{
          const l=environmentLab;
          const png=await l.captureFrame(),bytes=new Uint8Array(await png.arrayBuffer());let str='';
          for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
          return {png:btoa(str),enabled:l.masterEnabled(),grade:l.cinematic.stats(),bloom:l.bloom.stats(),focus:l.backdrop.focusStats(),adaptation:l.exposure.stats(),focusOptions:l.focusOptions(),gradeOptions:l.gradeOptions(),bloomOptions:l.bloomOptions(),camera:l.stage.cameraStats(),render:l.stage.renderStats(),weather:l.stage.weatherStats(),materials:l.sceneMaterials.stats()};
        }""")
        (out/(name+'.png')).write_bytes(base64.b64decode(row.pop('png')))
        return row
    a=snap('enhanced')
    page.click('#c5-original')
    b=snap('original')
    page.locator('#c5-enabled').check()
    c=snap('restored')
    assert a['enabled'] and not b['enabled'] and c['enabled']
    for k in ('grade','bloom','focus'):assert a[k]['active'] and not b[k]['active'] and c[k]['active'],k
    for k in ('adaptation','focusOptions','gradeOptions','bloomOptions','camera','render','weather','materials'):
        assert a[k]==b[k]==c[k],k
    def rgb(name):return Image.open(out/(name+'.png')).convert('RGB')
    assert ImageChops.difference(rgb('enhanced'),rgb('original')).getbbox() is not None
    assert ImageChops.difference(rgb('enhanced'),rgb('restored')).getbbox() is None
    page.click('#c5-clinic')
    assert not page.evaluate('environmentLab.focusOptions().enabled')
    page.click('#pause')
    page.evaluate('environmentLab.setReviewView(true)')
    page.select_option('#c5-pair-target','cinematic')
    page.click('#m5-device-pair')
    page.wait_for_function("environmentLab.devicePair.active")
    assert not page.evaluate('environmentLab.masterEnabled()')
    frozen=page.evaluate('environmentLab.sceneMaterials.stats()')
    page.wait_for_function("environmentLab.devicePair.phase==='enhanced'",timeout=90000)
    assert page.evaluate('environmentLab.masterEnabled()')
    assert page.evaluate('environmentLab.sceneMaterials.stats()')==frozen
    page.wait_for_function("environmentLab.devicePair.result?.status==='complete'",timeout=120000)
    with page.expect_download() as dl:page.click('#m5-device-save')
    dl.value.save_as(out/'cinematic-ab.json')
    report=json.loads((out/'cinematic-ab.json').read_text())
    for k in ('baseline','enhanced'):
        assert report[k]['elapsedMs']>=20000
        assert report[k]['meta']['comparison']=='cinematic'
        assert report[k]['meta']['materials']==frozen
    assert page.evaluate('environmentLab.masterEnabled()')
    assert report['baseline']['meta']['adaptation']==report['enhanced']['meta']['adaptation']
    (out/'report.json').write_text(json.dumps({'enhanced':a,'original':b,'restored':c,'device':report},indent=2))
    print({'comparison':report,'masterRestore':'exact'},flush=True)

if __name__=='__main__':run(proof)
