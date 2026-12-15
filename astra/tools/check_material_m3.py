"""Verify M3 independently and combined with M2, on real rendered actors."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/material-m3.html')
    page.wait_for_function('window.materialLab && materialLab.ready')
    page.evaluate('materialLab.stop()')
    page.click('#wet')
    report={}
    for name,micro,film,tm in [('base',False,False,9.2),('film',False,True,9.2),('flow',False,True,11.8),('reset',False,False,9.2),('micro',True,False,9.2),('combined',True,True,9.2),('micro-reset',True,False,9.2)]:
        row=page.evaluate("""([name,micro,film,tm])=>{
          const l=materialLab,s=l.stage,c=s.canvas,gl=c.getContext('webgl2');
          l.microPreset(micro,.8,.6);l.filmPreset(film,.8,.7);
          l.paint(9200);s.setWaterFilm({enabled:film,amount:.8,runoff:.7,time:tm});s.paint(9200);
          const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('M3 WebGL error');
          window.m3Frames??={};m3Frames[name]=a;
          let delta=0,alphaDelta=0;const b=m3Frames[name==='combined'||name==='micro-reset'?'micro':name==='flow'?'film':'base'];
          for(let i=0;i<a.length;i+=4){
            if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])delta++;
            if(a[i+3]!==b[i+3])alphaDelta++;
          }
          return {delta,alphaDelta,film:s.waterFilmStats(),micro:s.microDetailStats(),render:s.renderStats(),materials:s.materialStats()};
        }""",[name,micro,film,tm])
        report[name]=row
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
    base=report['base']
    for name in ('film','flow','combined'):
        row=report[name]
        assert row['film']['enabled'] and row['delta']>100,(name,row)
    for name in ('reset','micro-reset'):
        assert report[name]['delta']==0,name
    for name,row in report.items():
        assert row['alphaDelta']==0,name
        for key in ('calls','triangles','geometries','textures'):
            assert row['render'][key]==base['render'][key],(name,key)
        assert row['materials']==base['materials'],name
    for mode in ('film-off','film-on'):
        page.click('#'+mode)
        report[mode]={'benchmark':page.evaluate('materialLab.benchmark()')}
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print({k:{'delta':v.get('delta'),'film':v.get('film'),'benchmark':v.get('benchmark')} for k,v in report.items()},flush=True)

if __name__=='__main__':
    run(proof)
