"""I3 universal contour tool with real browser upload, editable layers and depth-map export."""
from visual import run
from pathlib import Path
from PIL import Image
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.set_viewport_size(dict(width=1004,height=564))
    page.goto(url+'/environment-ingest-i3.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.ingestRecipe && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    source=Path(__file__).resolve().parents[1]/'dist/assets/environment/street.webp'
    im=Image.open(source).convert('RGB');w,h=im.size;ch=round(w*9/16);y=(h-ch)//2
    upload=out/'landscape-input.webp';im.crop((0,y,w,y+ch)).save(upload,'WEBP',quality=90)
    prev=page.evaluate('environmentLab.ingestRecipe.source.sampleFingerprint')
    page.locator('#ingest-file').set_input_files(str(upload))
    page.wait_for_function("environmentLab.ingestRecipe && environmentLab.ingestRecipe.source.sampleFingerprint!=="+json.dumps(prev))
    page.wait_for_function('environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate("""()=>{
      document.getElementById('ingest-ground').value='.60';
      document.getElementById('ingest-floor').value='.82';
    }""")
    canvas=page.locator('#ingest-preview')
    def polygon(kind,depth,points):
        page.select_option('#layer-kind',kind)
        page.evaluate("(v)=>document.getElementById('layer-depth').value=v",str(depth))
        canvas.scroll_into_view_if_needed()
        box=canvas.bounding_box()
        for x,y in points:page.mouse.click(box['x']+box['width']*x,box['y']+box['height']*y)
        page.click('#layer-add')
    polygon('middle',.3,[(.1,.1),(.7,.1),(.7,.7),(.1,.7)])
    polygon('foreground',.9,[(.4,.4),(.9,.4),(.9,.9),(.4,.9)])
    def map_at(x,y):
        return page.evaluate("""([x,y])=>{const c=document.getElementById('layer-map-preview');return c.getContext('2d').getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data[0]}""",[x,y])
    assert map_at(.2,.2)==77
    assert map_at(.5,.5)==230
    page.click('#layer-down')
    assert map_at(.5,.5)==77
    page.click('#layer-up')
    assert map_at(.5,.5)==230
    recipe=page.evaluate('environmentLab.applyIngest()')
    assert recipe['confirmed'] and len(recipe['layers'])==2
    assert page.evaluate('environmentLab.backdrop.custom')
    with page.expect_download() as dl:page.click('#layer-map')
    dl.value.save_as(out/'environment_depth.png')
    depth=Image.open(out/'environment_depth.png')
    assert depth.getpixel((int(depth.width*.5),int(depth.height*.5)))[0]==230
    with page.expect_download() as dl:page.click('#ingest-save')
    dl.value.save_as(out/'environment_recipe.json')
    saved=json.loads((out/'environment_recipe.json').read_text())
    assert saved==recipe
    page.click('#layer-remove')
    assert map_at(.5,.5)==77
    page.locator('#ingest-recipe').set_input_files(str(out/'environment_recipe.json'))
    page.wait_for_function("document.getElementById('layer-list').options.length===3")
    assert page.evaluate('environmentLab.applyIngest()')==recipe
    assert map_at(.5,.5)==230
    canvas.screenshot(path=str(out/'layer-editor.png'))
    # A different image invalidates the previous scene's authored layers.
    page.locator('#ingest-file').set_input_files(str(source))
    page.wait_for_function("environmentLab.ingestRecipe && environmentLab.ingestRecipe.source.sampleFingerprint!=="+json.dumps(recipe['source']['sampleFingerprint']))
    assert page.locator('#layer-list').locator('option').count()==1
    assert page.evaluate('environmentLab.ingestRecipe.layers.length')==0
    print('I3_BROWSER',json.dumps({'layers':len(saved['layers']),'depthExport':True,'orderedOverlap':True,'recipeRoundTrip':True,'sourceReset':True}),flush=True)

if __name__=='__main__':run(proof)
