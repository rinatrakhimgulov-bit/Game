"""C4 real backdrop focus: synthetic authored depth, actor layer unchanged, exact off."""
from visual import run
from PIL import Image,ImageChops,ImageStat
import base64,json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/cinematic-c4.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    page.click('#c1-original')
    page.click('#c2-off')
    page.locator('#c3-enabled').uncheck()
    # Synthetic test target only, not game art. Two identical striped regions at different depths.
    w,h=640,360
    image=Image.new('RGB',(w,h))
    image.putdata([(230,230,230) if (x//2)%2 else (25,25,25) for y in range(h) for x in range(w)])
    image.save(out/'focus-fixture.png')
    depth=Image.new('RGB',(w,h))
    depth.putdata([(0,0,0) if y<h//2 else (199,199,199) for y in range(h) for x in range(w)])
    depth.save(out/'depth-fixture.png')
    page.locator('#file').set_input_files(out/'focus-fixture.png')
    page.wait_for_function("document.getElementById('background-cache-info').textContent.includes('Сохранено в браузере') && environmentLab.backdrop.ready && environmentLab.lightProfile")
    page.locator('#depth-file').set_input_files(out/'depth-fixture.png')
    page.wait_for_function('environmentLab.backdrop.custom')
    page.evaluate("document.getElementById('depth-amount').value=0")
    def snap(name):
        row=page.evaluate("""()=>{
          const l=environmentLab;l.paintAt(9200);
          const s=l.stage,c=s.canvas,gl=c.getContext('webgl2');
          const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          window.c4Frames??=[];let delta=0;
          if(c4Frames.length)for(let i=0;i<a.length;i++)if(a[i]!==c4Frames[0][i])delta++;
          c4Frames.push(a);
          return {png:l.backdrop.canvas.toDataURL(),focus:l.backdrop.focusStats(),actorDelta:delta,camera:s.cameraStats(),render:s.renderStats()};
        }""")
        (out/(name+'-backdrop.png')).write_bytes(base64.b64decode(row.pop('png').split(',')[1]))
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return row
    a=snap('original')
    page.click('#c4-soft')
    page.evaluate("document.getElementById('c4-radius').value=6")
    b=snap('focused')
    page.click('#c4-off')
    c=snap('reset')
    assert not a['focus']['active'] and b['focus']['active'] and b['focus']['custom'] and not c['focus']['active']
    assert a['actorDelta']==b['actorDelta']==c['actorDelta']==0
    assert a['camera']==b['camera']==c['camera'] and a['render']==b['render']==c['render']
    raw=Image.open(out/'original-backdrop.png').convert('RGB')
    focused=Image.open(out/'focused-backdrop.png').convert('RGB')
    reset=Image.open(out/'reset-backdrop.png').convert('RGB')
    assert ImageChops.difference(raw,reset).getbbox() is None
    diff=ImageChops.difference(raw,focused)
    w,h=raw.size
    far=ImageStat.Stat(diff.crop((w//8,h//8,7*w//8,3*h//8))).mean[0]
    near=ImageStat.Stat(diff.crop((w//8,5*h//8,7*w//8,7*h//8))).mean[0]
    assert far>5 and near<1,(far,near)
    page.click('#c4-soft')
    page.locator('#depth-debug').check()
    page.evaluate('environmentLab.paintAt(9200)')
    assert not page.evaluate('environmentLab.backdrop.focusStats().active')
    page.locator('#depth-debug').uncheck()
    page.locator('#depth-enabled').uncheck()
    page.evaluate('environmentLab.paintAt(9200)')
    assert not page.evaluate('environmentLab.backdrop.focusStats().active')
    report={'original':a,'focused':b,'reset':c,'farMeanDifference':far,'nearMeanDifference':near}
    (out/'report.json').write_text(json.dumps(report,indent=2));print(report,flush=True)

if __name__=='__main__':run(proof)
