"""M5: full artistic environment, identical camera and frame; compare material stack only."""
from visual import run
from PIL import Image, ImageDraw
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/material-scene.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    fixture=out/'landscape-fixture.png'
    im=Image.new('RGB',(640,360),(32,47,54))
    d=ImageDraw.Draw(im);d.rectangle((20,40,120,240),fill=(45,140,165));d.rectangle((530,60,620,245),fill=(155,48,53));im.save(fixture)
    page.locator('#file').set_input_files(fixture)
    page.wait_for_function("document.getElementById('background-cache-info').textContent.includes('Сохранено в браузере') && environmentLab.backdrop.ready && environmentLab.lightProfile")
    report={}
    for name in ('original','enhanced','original'):
        key='reset' if name=='original' and report else name
        page.click('#m5-'+name)
        row=page.evaluate("""name=>{
          const l=environmentLab,s=l.stage,c=s.canvas,gl=c.getContext('webgl2');
          l.paintAt(9200);
          const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('M5 WebGL error');
          window.m5Frames??={};m5Frames[name]=a;
          let delta=0,alphaDelta=0;const b=m5Frames.original;
          for(let i=0;i<a.length;i+=4){
            if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])delta++;
            if(a[i+3]!==b[i+3])alphaDelta++;
          }
          return {delta,alphaDelta,materials:l.sceneMaterials.stats(),micro:s.microDetailStats(),film:s.waterFilmStats(),camera:s.cameraStats(),weather:s.weatherStats(),geometry:s.geometryStats(),puddles:s.puddleStats(),render:s.renderStats(),reflection:s.reflectionStats(),volume:s.volumeStats()};
        }""",key)
        report[key]=row
        page.locator('#stage').screenshot(path=str(out/(key+'.png')))
    a,b,c=report['original'],report['enhanced'],report['reset']
    assert b['delta']>100 and c['delta']==0
    assert b['micro']['enabled'] and b['film']['enabled']
    assert not a['micro']['enabled'] and not c['film']['enabled']
    assert b['materials']['moisture']==a['materials']['moisture']==c['materials']['moisture']
    for key in ('camera','weather','geometry','puddles','render','volume'):
        assert a[key]==b[key]==c[key],key
    assert b['geometry']['objects']==0 and b['weather']['rain']>0 and b['puddles']['active']
    assert a['reflection']['size']==b['reflection']['size'] and b['reflection']['passes']>a['reflection']['passes']
    # Reflected pixels can change alpha when the reflected color changes; fixed actor geometry is unchanged.
    page.click('#m5-compare')
    page.wait_for_function("!document.getElementById('m5-export').disabled")
    with page.expect_download() as dl:
        page.click('#m5-export')
    dl.value.save_as(out/'comparison.json')
    compare=json.loads((out/'comparison.json').read_text())
    assert compare['baseline']['samples']==compare['enhanced']['samples']==12
    assert compare['baseline']['renderer']==compare['enhanced']['renderer']
    assert not page.evaluate("document.getElementById('m5-enabled').checked")
    page.set_viewport_size(dict(width=844,height=390))
    page.evaluate('environmentLab.setReviewView(true);environmentLab.paintAt(9200)')
    assert page.evaluate('document.documentElement.scrollWidth<=844')
    page.locator('#stage').screenshot(path=str(out/'landscape.png'))
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print({k:{'delta':v['delta'],'geometry':v['geometry'],'render':v['render']} for k,v in report.items()},flush=True)
    print(compare,flush=True)

if __name__=='__main__':
    run(proof)
