"""C1 actual composited arena, unchanged actor renderer and PNG grade export."""
from visual import run
from PIL import Image, ImageChops, ImageStat
from io import BytesIO
import base64,json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/cinematic.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    page.click('#c1-original')
    def snap(name):
        page.evaluate('environmentLab.paintAt(9200)')
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        result=page.evaluate("""async()=>{
          const l=environmentLab;
          const blob=await l.captureFrame();
          const bytes=new Uint8Array(await blob.arrayBuffer());
          let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
          return {png:btoa(str),grade:l.cinematic.stats(),camera:l.stage.cameraStats(),render:l.stage.renderStats(),weather:l.stage.weatherStats(),materials:l.sceneMaterials.stats()};
        }""")
        (out/(name+'-export.png')).write_bytes(base64.b64decode(result.pop('png')))
        return result
    a=snap('original')
    page.click('#c1-clinic')
    b=snap('graded')
    page.click('#c1-original')
    c=snap('reset')
    assert not a['grade']['active'] and b['grade']['active'] and not c['grade']['active']
    for k in ('camera','render','weather','materials'):
        assert a[k]==b[k]==c[k],k
    raw=Image.open(out/'original-export.png').convert('RGB')
    graded=Image.open(out/'graded-export.png').convert('RGB')
    reset=Image.open(out/'reset-export.png').convert('RGB')
    assert ImageChops.difference(raw,reset).getbbox() is None
    assert ImageChops.difference(raw,graded).getbbox() is not None
    matrix=b['grade']['matrix']
    def apply(px):
        rgb=[x/255 for x in px]
        return tuple(round(255*max(0,min(1,sum(matrix[i*5+j]*rgb[j] for j in range(3))+matrix[i*5+4]))) for i in range(3))
    expected=Image.new('RGB',raw.size);expected.putdata([apply(p) for p in raw.getdata()])
    err=ImageStat.Stat(ImageChops.difference(expected,graded)).mean
    assert max(err)<1,err
    screenA=Image.open(out/'original.png').convert('RGB')
    screenB=Image.open(out/'graded.png').convert('RGB')
    screenC=Image.open(out/'reset.png').convert('RGB')
    assert ImageChops.difference(screenA,screenB).getbbox() is not None
    assert ImageStat.Stat(ImageChops.difference(screenA,screenC)).mean[0]<1
    expectedScreen=Image.new('RGB',screenA.size);expectedScreen.putdata([apply(p) for p in screenA.getdata()])
    screenErr=ImageStat.Stat(ImageChops.difference(expectedScreen,screenB)).mean
    assert max(screenErr)<4,screenErr
    page.set_viewport_size(dict(width=844,height=390))
    page.evaluate('environmentLab.setReviewView(true);environmentLab.paintAt(9200)')
    assert page.evaluate('document.documentElement.scrollWidth<=844')
    report={'baseline':a,'grade':b,'reset':c,'exportMatrixMeanError':err,'displayMatrixMeanError':screenErr}
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
