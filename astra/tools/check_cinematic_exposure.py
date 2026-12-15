"""C3 actual scene adaptation, explicit raw composite meter and reset."""
from visual import run
from PIL import Image,ImageChops,ImageStat
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/cinematic-c3.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    page.click('#c1-original')
    page.click('#c2-off')
    page.locator('#c3-enabled').uncheck()
    def snap(name):
        row=page.evaluate("""()=>{
          const l=environmentLab;l.paintAt(9200);
          return {exposure:l.exposure.stats(),grade:l.cinematic.stats(),camera:l.stage.cameraStats(),render:l.stage.renderStats(),weather:l.stage.weatherStats()};
        }""")
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return row
    a=snap('original')
    page.locator('#c3-enabled').check()
    page.click('#c3-background')
    page.click('#c3-settle')
    b=snap('background')
    assert b['exposure']['source']=='background'
    assert b['exposure']['enabled']
    page.click('#c3-meter')
    page.wait_for_function("environmentLab.exposure.stats().source==='frame' && !document.getElementById('c3-meter').disabled")
    page.click('#c3-settle')
    c=snap('measured')
    assert c['exposure']['meter'] is not None
    assert -.28<=c['exposure']['applied']<=.18
    assert abs(c['exposure']['current']-c['exposure']['target'])<1e-8
    # Explicit dark/bright fixtures exercise the actual grade on the same live scene.
    page.evaluate("environmentLab.exposure.meter({median:.008,highlight:.12},'test');environmentLab.exposure.settle()")
    d=snap('brightened')
    assert d['grade']['active'] and d['exposure']['applied']>0
    page.evaluate("environmentLab.exposure.meter({median:.5,highlight:.98},'test');environmentLab.exposure.settle()")
    e=snap('dimmed')
    assert e['grade']['active'] and e['exposure']['applied']<0
    page.locator('#c3-enabled').uncheck()
    f=snap('reset')
    assert not f['grade']['active'] and f['exposure']['applied']==0
    for row in (b,c,d,e,f):
        for k in ('camera','render','weather'):assert row[k]==a[k],k
    def rgb(name):return Image.open(out/(name+'.png')).convert('RGB')
    raw=rgb('original')
    assert ImageStat.Stat(rgb('brightened')).mean[0]>ImageStat.Stat(raw).mean[0]
    assert ImageStat.Stat(rgb('dimmed')).mean[0]<ImageStat.Stat(raw).mean[0]
    assert max(ImageStat.Stat(ImageChops.difference(raw,rgb('reset'))).mean)<1
    report={'base':a,'background':b,'frame':c,'brightened':d,'dimmed':e,'reset':f}
    (out/'report.json').write_text(json.dumps(report,indent=2));print(report,flush=True)

if __name__=='__main__':run(proof)
