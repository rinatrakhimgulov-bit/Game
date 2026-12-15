"""C2 live compositor and PNG halo; test independently from C1 grade."""
from visual import run
from PIL import Image,ImageChops,ImageStat
import base64,json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/cinematic-c2.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    page.click('#c1-original')
    page.click('#c2-off')
    def snap(name):
        page.evaluate('environmentLab.paintAt(9200)')
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        result=page.evaluate("""async()=>{
          const l=environmentLab;const blob=await l.captureFrame();
          const bytes=new Uint8Array(await blob.arrayBuffer());let str='';
          for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
          return {png:btoa(str),bloom:l.bloom.stats(),render:l.stage.renderStats(),camera:l.stage.cameraStats(),weather:l.stage.weatherStats()};
        }""")
        (out/(name+'-export.png')).write_bytes(base64.b64decode(result.pop('png')))
        return result
    a=snap('original')
    page.click('#c2-clinic')
    b=snap('bloom')
    page.click('#c2-off')
    c=snap('reset')
    assert not a['bloom']['active'] and b['bloom']['active'] and not c['bloom']['active']
    for k in ('render','camera','weather'):assert a[k]==b[k]==c[k],k
    def rgb(name):return Image.open(out/name).convert('RGB')
    raw=rgb('original-export.png');grade=rgb('bloom-export.png');reset=rgb('reset-export.png')
    assert ImageChops.difference(raw,reset).getbbox() is None
    assert ImageChops.difference(raw,grade).getbbox() is not None
    assert ImageChops.subtract(raw,grade).getbbox() is None
    screen=rgb('original.png');effect=rgb('bloom.png')
    assert ImageChops.difference(screen,effect).getbbox() is not None
    assert max(ImageStat.Stat(ImageChops.difference(screen,rgb('reset.png'))).mean)<1
    # Controlled opaque red highlight on dark field validates the actual SVG compositor.
    page.evaluate("""()=>{
      const el=document.createElement('div');el.id='bloom-fixture';
      el.style='position:fixed;left:0;top:0;width:160px;height:160px;background:rgb(20,20,20);z-index:9999';
      const dot=document.createElement('div');dot.style='position:absolute;left:70px;top:70px;width:20px;height:20px;background:rgb(255,20,20)';
      el.appendChild(dot);document.body.appendChild(el);
      for(const id of ['r','g','b']){document.getElementById('c2-'+id).setAttribute('slope','2.6315789');document.getElementById('c2-'+id).setAttribute('intercept','-1.6315789');document.getElementById('c2-s'+id).setAttribute('slope','.55');}
      document.getElementById('c2-blur').setAttribute('stdDeviation','6');
      el.style.filter='url(#astra-c2-bloom)';
    }""")
    page.locator('#bloom-fixture').screenshot(path=str(out/'fixture.png'))
    f=rgb('fixture.png')
    near=f.getpixel((67,80));far=f.getpixel((10,10))
    assert near[0]>25 and abs(near[1]-20)<=2 and abs(near[2]-20)<=2,near
    assert max(abs(v-20) for v in far)<=2,far
    page.evaluate("document.getElementById('bloom-fixture').remove()")
    page.set_viewport_size(dict(width=844,height=390))
    page.evaluate('environmentLab.setReviewView(true);environmentLab.paintAt(9200)')
    assert page.evaluate('document.documentElement.scrollWidth<=844')
    report={'baseline':a,'bloom':b,'reset':c,'redHalo':near,'darkField':far}
    (out/'report.json').write_text(json.dumps(report,indent=2));print(report,flush=True)

if __name__=='__main__':run(proof)
