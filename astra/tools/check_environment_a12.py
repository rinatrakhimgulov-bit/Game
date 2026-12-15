"""A12 combined render and review view. No claim of physical phone FPS."""
from visual import run
from PIL import Image
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    def snap(name,clock=9200):
        result=page.evaluate("""([name,t])=>{
          const l=environmentLab,s=l.stage;
          l.paintAt(t);
          const c=s.canvas,gl=c.getContext('webgl2'),a=new Uint8Array(c.width*c.height*4);
          gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.reviewFrames??={};window.reviewFrames[name]=a;
          let alpha=0;for(let i=3;i<a.length;i+=4)if(a[i]>100)alpha++;
          return {tier:l.reviewTier,settings:l.settings(),render:s.renderStats(),camera:s.cameraStats(),
          weather:s.weatherStats(),volume:s.volumeStats(),geometry:s.geometryStats(),
          interaction:s.interactionStats(),reflection:s.reflectionStats(),budget:l.performance(),alpha};
        }""",[name,clock])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    report={'baseline':snap('baseline')}
    for tier in ['high','mobile']:
        page.click('#review-'+tier)
        page.wait_for_function('environmentLab.ready')
        a=snap(tier)
        assert a['tier']==tier and a['geometry']['objects']==8 and a['interaction']['obstacles']==8
        assert a['volume']['active'] and a['volume']['steps']==(24 if tier=='high' else 12)
        assert a['weather']['rain']>0 and a['reflection']['size'] and a['interaction']['wetness']>0
        assert a['alpha']>1000 and a['render']['triangles']>0
        a['benchmark']=page.evaluate('environmentLab.benchmark()')
        assert a['benchmark']['samples']==12 and a['benchmark']['completionMedianMs']>0
        report[tier]=a
    assert report['mobile']['budget']['scale']==.82
    assert report['mobile']['render']['width']<report['high']['render']['width']
    snap('mobile-motion',10800)
    report['motionPixels']=page.evaluate("""() => {
      const a=reviewFrames.mobile,b=reviewFrames['mobile-motion'];let n=0;
      for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;
      return n;
    }""")
    assert report['motionPixels']>100,report
    if page.locator('#review-art').count():
        page.click('#review-art')
        page.wait_for_function('environmentLab.ready')
        report['art']=snap('art')
        assert report['art']['geometry']['objects']==0
        assert report['art']['volume']['active'] and report['art']['weather']['rain']>0
        assert report['art']['reflection']['size'] and report['art']['interaction']['local']>0
    page.click('#review-view')
    assert not page.locator('aside').is_visible()
    page.set_viewport_size({'width':844,'height':390})
    report['phoneViewport']=snap('phone-landscape')
    assert report['phoneViewport']['render']['width']>0
    bounds=page.locator('#stage').bounding_box()
    assert abs(bounds['width']/bounds['height']-16/9)<.02
    assert bounds['y']+bounds['height']<=390
    page.click('#review-view')
    assert page.locator('aside').is_visible()
    with page.expect_download() as job:
        page.click('#capture')
    job.value.save_as(out/'arena.png')
    im=Image.open(out/'arena.png')
    assert im.width>300 and abs(im.width/im.height-16/9)<.03
    page.set_viewport_size({'width':1360,'height':860})
    page.click('#reset')
    page.wait_for_function('environmentLab.ready')
    report['reset']=snap('reset')
    assert report['reset']['tier'] is None and not report['reset']['volume']['active']
    assert report['reset']['geometry']['objects']==0 and not report['reset']['interaction']['collisions']
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
