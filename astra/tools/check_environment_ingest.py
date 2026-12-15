"""I1 real browser image upload, analysis, editable recipe and live renderer."""
from visual import run
from pathlib import Path
import json
from PIL import Image,ImageChops

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.set_viewport_size(dict(width=1004,height=564))
    page.goto(url+'/environment-ingest-i1.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.ingestRecipe && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    base=page.evaluate('environmentLab.ingestRecipe')
    # Upload a different real bundled arena image using the same UI as a generated reference.
    src=Path(__file__).resolve().parents[1]/'dist/assets/environment/street.webp'
    assert src.is_file(),src
    # Crop the existing bundled portrait asset to a landscape test input; no generated art.
    im=Image.open(src).convert('RGB');w,h=im.size;ch=round(w*9/16);y=(h-ch)//2
    upload=out/'landscape-input.webp';im.crop((0,y,w,y+ch)).save(upload,'WEBP',quality=90)
    page.locator('#ingest-file').set_input_files(str(upload))
    page.wait_for_function("environmentLab.ingestRecipe && environmentLab.ingestRecipe.source.sampleFingerprint!=="+json.dumps(base['source']['sampleFingerprint']))
    page.wait_for_function('environmentLab.backdrop.ready && environmentLab.lightProfile')
    initial=page.evaluate('environmentLab.ingestRecipe')
    page.evaluate("""()=>{
      const ground=document.getElementById('ingest-ground'),floor=document.getElementById('ingest-floor');
      ground.value='.60';floor.value='.82';
      ground.dispatchEvent(new Event('input'));floor.dispatchEvent(new Event('input'));
      document.getElementById('ingest-depth').value='.12';
      document.getElementById('crop').value='60';
    }""")
    applied=page.evaluate('environmentLab.applyIngest()')
    assert applied['confirmed'] and applied['groundStart']==.60 and applied['fighterFloor']==.82
    assert page.evaluate('environmentLab.backdrop.custom')
    assert not page.locator('#puddle-mask').is_checked()
    assert page.locator('#auto-light').is_checked()
    assert page.evaluate('environmentLab.stage.renderStats().triangles')>0
    page.locator('#ingest-preview').screenshot(path=str(out/'analysis.png'))
    page.locator('#stage').screenshot(path=str(out/'scene.png'))
    with page.expect_download() as dl:page.click('#ingest-save')
    dl.value.save_as(out/'environment_recipe.json')
    recipe=json.loads((out/'environment_recipe.json').read_text())
    assert recipe['confirmed'] and recipe['source']==initial['source']
    page.evaluate("document.getElementById('ingest-ground').value='.5'")
    page.locator('#ingest-recipe').set_input_files(str(out/'environment_recipe.json'))
    page.wait_for_function("document.getElementById('ingest-ground').value==='.6'||document.getElementById('ingest-ground').value==='0.6'")
    assert not page.evaluate('environmentLab.ingestRecipe.confirmed')
    restored=page.evaluate('environmentLab.applyIngest()')
    assert restored==recipe
    invalid={**recipe,'source':{**recipe['source'],'sampleFingerprint':'00000000'}}
    (out/'wrong-source.json').write_text(json.dumps(invalid))
    page.locator('#ingest-recipe').set_input_files(str(out/'wrong-source.json'))
    page.wait_for_function("document.getElementById('ingest-info').textContent.includes('другому изображению')")
    assert page.evaluate('environmentLab.ingestRecipe.source')==recipe['source']
    print('I1_BROWSER',json.dumps({'source':recipe['source'],'confirmed':True,'customDepth':True,'render':page.evaluate('environmentLab.stage.renderStats()'),'sourceMismatchRejected':True}),flush=True)

if __name__=='__main__':run(proof)
