"""Check actual shader microdetail, spatial grime and exact M1 restoration."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/material-m2.html')
    page.wait_for_function('window.materialLab && materialLab.ready')
    page.evaluate('materialLab.stop()')
    page.click('#wet')
    report={}
    for name in ('micro-off','micro-only','grime-only','micro-combined','micro-off'):
        mode='reset' if name=='micro-off' and report else name
        page.click('#'+name)
        row=page.evaluate("""name=>{
          const l=materialLab,s=l.stage,c=s.canvas,gl=c.getContext('webgl2');
          l.paint(9200);
          const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('M2 WebGL error');
          window.m2Frames??={};m2Frames[name]=a;
          let delta=0,alphaDelta=0;const b=m2Frames['micro-off'];
          for(let i=0;i<a.length;i+=4){
            if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])delta++;
            if(a[i+3]!==b[i+3])alphaDelta++;
          }
          return {delta,alphaDelta,micro:s.microDetailStats(),render:s.renderStats(),materials:s.materialStats()};
        }""",mode)
        report[mode]=row
        page.locator('#stage').screenshot(path=str(out/(mode+'.png')))
    base=report['micro-off']
    assert base['micro']['count']>=4 and not base['micro']['enabled']
    for name in ('micro-only','grime-only','micro-combined'):
        row=report[name]
        assert row['micro']['enabled'] and row['delta']>100,row
        assert row['alphaDelta']==0
        for key in ('calls','triangles','geometries','textures'):
            assert row['render'][key]==base['render'][key],(name,key)
        assert row['materials']==base['materials']
    assert report['reset']['delta']==0 and report['reset']['alphaDelta']==0
    assert report['reset']['materials']==base['materials']
    assert page.evaluate("m2Frames['micro-only'].some((v,i)=>v!==m2Frames['grime-only'][i])")
    for mode in ('micro-off','micro-combined'):
        page.click('#'+mode)
        report[mode]['benchmark']=page.evaluate('materialLab.benchmark()')
    page.set_viewport_size(dict(width=390,height=844))
    page.evaluate('materialLab.paint(9200)')
    assert page.evaluate('document.documentElement.scrollWidth<=390')
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print({k:{'delta':v['delta'],'alphaDelta':v['alphaDelta'],'micro':v['micro'],'render':v['render'],'benchmark':v.get('benchmark')} for k,v in report.items()},flush=True)

if __name__=='__main__':
    run(proof)
