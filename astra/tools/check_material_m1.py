"""Verify the M1 calibration on actual animated GLTF models and render pixels."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/material.html')
    page.wait_for_function('window.materialLab && materialLab.ready')
    page.evaluate('materialLab.stop()')
    report={}
    for mode in ('original','dry','wet','dirty','original'):
        name='reset' if mode=='original' and report else mode
        page.click('#'+mode)
        row=page.evaluate("""name=>{
          const l=materialLab,s=l.stage,c=s.canvas,gl=c.getContext('webgl2');
          l.paint(9200);const a=new Uint8Array(c.width*c.height*4);
          gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.m1Frames??={};m1Frames[name]=a;
          let delta=0,alphaDelta=0;
          for(let i=0;i<a.length;i+=4){
            const b=m1Frames.original;
            if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])delta++;
            if(a[i+3]!==b[i+3])alphaDelta++;
          }
          return {delta,alphaDelta,materials:s.materialStats(),render:s.renderStats()};
        }""",name)
        report[name]=row
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
    base=report['original']
    assert {'skin','cloth','leather','steel'}.issubset({m['group'] for m in base['materials']}),base['materials']
    for name in ('dry','wet','dirty'):
        row=report[name]
        assert row['delta']>100,name
        assert row['alphaDelta']==0,name
        assert row['render']['calls']==base['render']['calls']
        assert row['render']['triangles']==base['render']['triangles']
        assert row['render']['textures']==base['render']['textures']
        for before,after in zip(base['materials'],row['materials']):
            assert before['name']==after['name'] and before['maps']==after['maps']
            assert before['metalness']==after['metalness']
    assert report['reset']['delta']==0 and report['reset']['alphaDelta']==0
    assert report['reset']['materials']==base['materials']
    assert any(a['roughness']<b['roughness'] for a,b in zip(report['wet']['materials'],report['dry']['materials']))
    for mode in ('original','wet'):
        page.click('#'+mode)
        report[mode]['benchmark']=page.evaluate('materialLab.benchmark()')
    page.select_option('#light','studio')
    page.wait_for_function('materialLab.ready')
    page.click('#original')
    assert all(m['color']==m['original']['color'] for m in page.evaluate('materialLab.stage.materialStats()'))
    page.set_viewport_size(dict(width=390,height=844))
    page.evaluate('materialLab.paint(9200)')
    assert page.evaluate('document.documentElement.scrollWidth<=390')
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print({k:{'changed':v['delta'],'alphaDelta':v['alphaDelta'],'materials':len(v['materials']),'render':v['render'],'benchmark':v.get('benchmark')} for k,v in report.items()},flush=True)

if __name__=='__main__':
    run(proof)
