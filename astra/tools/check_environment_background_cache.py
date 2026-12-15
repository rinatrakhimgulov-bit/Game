"""Verify persistence with a deterministic 16:9 fixture, never a fake production reference."""
from visual import run
from PIL import Image, ImageDraw
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    fixture=out/'landscape-fixture.png'
    image=Image.new('RGB',(640,360),(24,38,47))
    draw=ImageDraw.Draw(image)
    draw.rectangle((30,70,160,250),fill=(59,145,165))
    draw.rectangle((500,80,600,260),fill=(164,48,61))
    draw.rectangle((0,285,639,359),fill=(38,49,53))
    image.save(fixture)
    def ready():
        page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.goto(url+'/environment.html')
    ready()
    page.locator('#file').set_input_files(fixture)
    page.wait_for_function("document.getElementById('background-cache-info').textContent.includes('Сохранено в браузере')")
    page.wait_for_function("environmentLab.backdrop.ready && environmentLab.lightProfile && document.getElementById('stage').style.backgroundImage.includes('blob:')")
    page.goto(url+'/environment.html?review=art-mobile')
    page.wait_for_function("document.getElementById('background-cache-info').textContent.includes('Восстановлен из браузера')")
    ready()
    assert page.evaluate("environmentLab.reviewTier==='mobile' && environmentLab.performance().scale===.82")
    assert page.evaluate("Number(document.getElementById('depth-amount').value)===0")
    data=page.evaluate("""async()=>{
      const style=document.getElementById('stage').style.backgroundImage;
      const url=style.slice(5,-2);
      const img=new Image();img.src=url;await img.decode();
      return {width:img.naturalWidth,height:img.naturalHeight,geometry:environmentLab.stage.geometryStats(),puddles:environmentLab.stage.puddleStats(),source:style.includes('blob:')};
    }""")
    assert data['source'] and data['width']==640 and data['height']==360
    assert data['geometry']['objects']==0 and data['puddles']['active']
    page.locator('#stage').screenshot(path=str(out/'restored.png'))
    page.click('#background-clear')
    page.wait_for_function("!document.getElementById('stage').style.backgroundImage.includes('blob:')")
    # Ensure asynchronous deletion has committed before reload.
    page.wait_for_function("""async()=>!(await (await import('./background-cache.js')).readBackground())""")
    page.reload()
    ready()
    assert not page.evaluate("document.getElementById('stage').style.backgroundImage.includes('blob:')")
    page.add_init_script("Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Denied','SecurityError')}})")
    page.reload()
    ready()
    page.wait_for_function("document.getElementById('background-cache-info').textContent.includes('недоступно')")
    assert page.evaluate('environmentLab.stage.renderStats().triangles>0')
    page.locator('#stage').screenshot(path=str(out/'fallback.png'))
    (out/'report.json').write_text(json.dumps(data,indent=2))
    print(data,flush=True)

if __name__=='__main__':
    run(proof)
