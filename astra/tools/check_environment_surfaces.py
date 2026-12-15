"""I2 real browser surface annotations, shared shader masks and pixel-level ripple proof."""
from visual import run
from pathlib import Path
from PIL import Image,ImageChops
import base64,io,json,math

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.set_viewport_size(dict(width=1004,height=564))
    page.goto(url+'/environment-ingest-i2.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.ingestRecipe && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    src=Path(__file__).resolve().parents[1]/'dist/assets/environment/street.webp'
    im=Image.open(src).convert('RGB');w,h=im.size;ch=round(w*9/16);y=(h-ch)//2
    upload=out/'landscape-input.webp';im.crop((0,y,w,y+ch)).save(upload,'WEBP',quality=90)
    prev=page.evaluate('environmentLab.ingestRecipe.source.sampleFingerprint')
    page.locator('#ingest-file').set_input_files(str(upload))
    page.wait_for_function("environmentLab.ingestRecipe && environmentLab.ingestRecipe.source.sampleFingerprint!=="+json.dumps(prev))
    page.wait_for_function('environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate("""()=>{
      document.getElementById('ingest-ground').value='.60';
      document.getElementById('ingest-floor').value='.82';
      document.getElementById('ingest-depth').value='.12';
      document.getElementById('crop').value='60';
    }""")
    canvas=page.locator('#ingest-preview')
    canvas.scroll_into_view_if_needed()
    box=canvas.bounding_box()
    page.mouse.move(box['x']+box['width']*.30,box['y']+box['height']*.82)
    page.mouse.down()
    page.mouse.move(box['x']+box['width']*.70,box['y']+box['height']*.94,steps=6)
    page.mouse.up()
    page.wait_for_function('environmentLab.wetRegions.length===1')
    assert page.evaluate('environmentLab.settings().customWetRegions.length')==0
    applied=page.evaluate('environmentLab.applyIngest()')
    assert applied['confirmed'] and len(applied['wetRegions'])==1
    page.evaluate("""()=>{
      document.getElementById('rain').value='1';
      document.getElementById('puddle-amount').value='1';
      document.getElementById('reflection').value='0';
      environmentLab.paintAt(1234);
    }""")
    def snap(active):
        q=page.evaluate("""active=>{
          document.getElementById('puddle-mask').checked=active;
          environmentLab.paintAt(1234);
          const l=environmentLab;
          return {png:l.stage.canvas.toDataURL('image/png').split(',')[1],regions:l.settings().customWetRegions,stats:l.stage.puddleStats(),render:l.stage.renderStats()};
        }""",active)
        im=Image.open(io.BytesIO(base64.b64decode(q.pop('png')))).convert('RGBA')
        return im,q
    a,qa=snap(True);b,qb=snap(False);c,qc=snap(True)
    assert qa['stats']['active'] and qa['stats']['regions']==1
    assert not qb['stats']['active'] and qb['regions']==[]
    assert qa['regions']==qc['regions']
    assert ImageChops.difference(a.convert('RGB'),c.convert('RGB')).getbbox() is None
    d=ImageChops.difference(a.convert('RGB'),b.convert('RGB'))
    cx,cy,rx,ry=qa['regions'][0];w,h=a.size
    changed=outside=0
    for i,pixel in enumerate(d.getdata()):
        if max(pixel)<=2:continue
        changed+=1;x=(i%w+.5)/w;y=(i//w+.5)/h
        if math.hypot((x-cx)/(rx+2/w),(y-cy)/(ry+2/h))>1:outside+=1
    assert changed>10,(changed,qa)
    assert outside==0,(outside,changed)
    a.save(out/'water-on.png');b.save(out/'water-off.png')
    canvas.screenshot(path=str(out/'surface-analysis.png'))
    # Reflection enabled, same shared mask reaches the actual renderer.
    page.evaluate("document.getElementById('reflection').value='.6';environmentLab.paintAt(1234)")
    assert page.evaluate('environmentLab.stage.puddleMaskAt(...environmentLab.settings().customWetRegions[0].slice(0,2))')==1
    assert page.evaluate('environmentLab.stage.puddleMaskAt(.02,.02)')==0
    page.locator('#stage').screenshot(path=str(out/'scene.png'))
    with page.expect_download() as dl:page.click('#ingest-save')
    dl.value.save_as(out/'environment_recipe.json')
    recipe=json.loads((out/'environment_recipe.json').read_text())
    assert recipe['wetRegions']==applied['wetRegions']
    page.click('#wet-clear')
    assert page.evaluate('environmentLab.wetRegions.length')==0
    page.locator('#ingest-recipe').set_input_files(str(out/'environment_recipe.json'))
    page.wait_for_function('environmentLab.wetRegions.length===1')
    assert page.evaluate('environmentLab.applyIngest()')==recipe
    page.click('#wet-clear')
    page.evaluate('environmentLab.applyIngest()')
    assert page.evaluate('environmentLab.settings().customWetRegions.length')==0
    assert not page.evaluate('environmentLab.stage.puddleStats().active')
    print('I2_BROWSER',json.dumps({'changedPixels':changed,'outsideMask':outside,'region':qa['regions'],'restored':True,'emptyMask':True}),flush=True)

if __name__=='__main__':run(proof)
