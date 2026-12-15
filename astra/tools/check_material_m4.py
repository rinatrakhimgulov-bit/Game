"""M4 fixed-pose wetting/drying and real weather coupling in the rendered lab."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/material-m4.html')
    page.wait_for_function('window.materialLab && materialLab.ready')
    page.evaluate('materialLab.stop()')
    report={}
    for name,rain,dt in [('dry',0,0),('rain',.85,10),('retained',0,0),('drying',0,10),('reset',0,0)]:
        row=page.evaluate("""([name,rain,dt])=>{
          const l=materialLab,s=l.stage,c=s.canvas,gl=c.getContext('webgl2');
          document.getElementById('rain').value=rain;
          if(name==='reset')document.getElementById('moisture-reset').click();
          l.advance(dt);l.paint(9200);
          const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('M4 WebGL error');
          window.m4Frames??={};m4Frames[name]=a;
          let delta=0;const b=m4Frames.dry;
          for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])delta++;
          return {delta,moisture:l.moisture(),film:s.waterFilmStats(),weather:s.weatherStats(),puddles:s.puddleStats(),geometry:s.geometryStats(),render:s.renderStats()};
        }""",[name,rain,dt])
        report[name]=row
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
    assert report['rain']['weather']['rain']>0 and report['rain']['puddles']['active']
    assert report['retained']['weather']['rain']==0 and report['retained']['film']['enabled']
    assert report['retained']['delta']>100
    assert report['retained']['moisture']==report['rain']['moisture']
    for k in ('absorbed','film'):
        assert 0<report['drying']['moisture'][k]<report['retained']['moisture'][k]
    assert report['reset']['delta']==0
    assert not report['reset']['film']['enabled']
    assert all(r['geometry']['objects']==0 for r in report.values())
    assert page.evaluate("m4Frames.drying.some((v,i)=>v!==m4Frames.retained[i])")
    page.evaluate("""() => {
      const l=materialLab;document.getElementById('weather-link').checked=false;
      l.preset(false,0,0);l.filmPreset(true,.8,.7);l.paint(9200);
    }""")
    assert page.evaluate("materialLab.stage.waterFilmStats().enabled")
    assert page.evaluate("materialLab.moisture().elapsed===0")
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
