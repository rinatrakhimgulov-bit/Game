"""Verify the A4 backdrop using real WebGL, controlled depth and existing arena."""
from visual import run
import json
import base64

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready')
    page.evaluate('environmentLab.stop()')
    def sample(name,x,y,enabled=True,debug=False):
        result=page.evaluate("""([x,y,enabled,debug])=>{
          const $=id=>document.getElementById(id);
          $('camera-x').value=x;$('camera-y').value=y;$('depth-enabled').checked=enabled;
          $('depth-debug').checked=debug;
          environmentLab.paintAt(9200);
          const canvas=environmentLab.backdrop.canvas;
          return {hidden:canvas.hidden,png:canvas.hidden?null:canvas.toDataURL(),custom:environmentLab.backdrop.custom};
        }""",[x,y,enabled,debug])
        if result['png']:
            (out/(name+'-backdrop.png')).write_bytes(base64.b64decode(result.pop('png').split(',')[1]))
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    report={}
    for name,args in [('neutral',(0,0)),('left',(-1,0)),('right',(1,0)),('reset',(0,0)),('depth',(0,0,True,True)),('off',(0,0,False))]:
        report[name]=sample(name,*args)
    assert (out/'left-backdrop.png').read_bytes()!=(out/'right-backdrop.png').read_bytes()
    assert (out/'neutral-backdrop.png').read_bytes()==(out/'reset-backdrop.png').read_bytes()
    assert report['off']['hidden']
    # Construct a controlled split depth map with the actual background aspect.
    data=page.evaluate("""async()=>{
      const img=new Image();img.src=Astra.lab.catalog.arenas.clinic.map;await img.decode();
      const c=document.createElement('canvas');c.width=128;c.height=Math.round(128*img.naturalHeight/img.naturalWidth);
      const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,c.width,c.height/2);
      g.fillStyle='#fff';g.fillRect(0,c.height/2,c.width,c.height);
      return c.toDataURL();
    }""")
    fixture=out/'depth-fixture.png'
    fixture.write_bytes(base64.b64decode(data.split(',')[1]))
    page.locator('#depth-file').set_input_files(fixture)
    page.wait_for_function('environmentLab.backdrop.custom')
    report['custom']=sample('custom',1,0)
    report['custom-depth']=sample('custom-depth',0,0,True,True)
    assert report['custom']['custom']
    assert (out/'custom-backdrop.png').read_bytes()!=(out/'right-backdrop.png').read_bytes()
    page.click('#depth-clear')
    assert not page.evaluate('environmentLab.backdrop.custom')
    report['cleared']=sample('cleared',1,0)
    assert (out/'cleared-backdrop.png').read_bytes()==(out/'right-backdrop.png').read_bytes()
    page.select_option('#quality','mobile')
    page.wait_for_function('environmentLab.ready')
    sample('mobile',.5,0)
    assert page.evaluate('environmentLab.backdrop.canvas.width*environmentLab.backdrop.canvas.height<=301000')
    page.set_viewport_size(dict(width=390,height=844))
    sample('phone',.5,0)
    assert page.evaluate('document.documentElement.scrollWidth<=390')
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
