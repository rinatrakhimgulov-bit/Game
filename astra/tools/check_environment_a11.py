"""Check A11 weather response, geometry wetness, fixture illumination and exact reset."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready')
    page.evaluate('environmentLab.stop()')
    page.select_option('#quality','mobile')
    page.wait_for_function('environmentLab.ready')
    page.evaluate("""() => {
      for(const k of ['fog','rays','glow','reflection','rain','smoke','ash','embers','wind','volume-smoke','volume-beam'])document.getElementById(k).value=0;
      document.getElementById('motion').checked=false;
      window.a11Frames={};
    }""")
    def capture(name,active,rain=0,wet=0,light=0):
        result=page.evaluate("""([name,active,rain,wet,light])=>{
          const $=id=>document.getElementById(id);
          $('geometry-mode').value='probe';$('prop-x').value=-.91;$('prop-z').value=.8;
          $('weather-interaction').checked=active;$('rain').value=rain;$('surface-wetness').value=wet;$('fixture-light').value=light;
          environmentLab.paintAt(9200);
          const s=environmentLab.stage,c=s.canvas,gl=c.getContext('webgl2');
          const a=new Uint8Array(c.width*c.height*4);
          gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.a11Frames[name]=a;
          return {interaction:s.interactionStats(),geometry:s.geometryStats(),roof:s.surfaceHeight(-.91,.8),outside:s.surfaceHeight(4,4)};
        }""",[name,active,rain,wet,light])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    def changed(a,b):
        return page.evaluate("""([a,b])=>{
          const x=a11Frames[a],y=a11Frames[b];let n=0;
          for(let i=0;i<x.length;i+=4)if(x[i]!==y[i]||x[i+1]!==y[i+1]||x[i+2]!==y[i+2]||x[i+3]!==y[i+3])n++;
          return n;
        }""",[a,b])
    report={}
    report['dry']=capture('dry',False)
    report['rain-base']=capture('rain-base',False,1)
    report['rain-contact']=capture('rain-contact',True,1)
    assert report['rain-base']['roof']==0
    assert abs(report['rain-contact']['roof']-1.15)<.00001
    assert report['rain-contact']['outside']==0 and report['rain-contact']['interaction']['obstacles']==1
    report['contactPixelDelta']=changed('rain-base','rain-contact')
    assert report['contactPixelDelta']>20,report
    report['wet']=capture('wet',True,0,1)
    assert report['wet']['geometry']['roughness']<report['dry']['geometry']['roughness']
    assert changed('dry','wet')>50
    report['lights']=capture('lights',True,0,0,1)
    assert min(report['lights']['interaction']['lights'])>0
    assert changed('dry','lights')>100
    report['reset']=capture('reset',False)
    assert changed('dry','reset')==0,report
    # Rotated, authored top surfaces including a cylinder. Highest overlap wins.
    fixture=[
      {'id':'slab','type':'box','surface':'concrete','position':[0,.3,0],'size':[2,.6,1],'yaw':.785398},
      {'id':'column','type':'cylinder','surface':'steel','position':[0,.8,0],'size':[.5,1.6,.5],'yaw':0}
    ]
    page.evaluate("""items=>{
      environmentLab.stage.setGeometryLayout(items);
      document.getElementById('geometry-mode').value='custom';
      document.getElementById('weather-interaction').checked=true;
      environmentLab.paintAt(9200);
    }""",fixture)
    report['custom']=page.evaluate("""()=>({center:environmentLab.stage.surfaceHeight(0,0),outside:environmentLab.stage.surfaceHeight(3,3),obstacles:environmentLab.stage.interactionStats().obstacles})""")
    assert abs(report['custom']['center']-1.6)<.00001 and report['custom']['outside']==0 and report['custom']['obstacles']==2
    page.evaluate("""() => {
      const $=id=>document.getElementById(id);
      $('geometry-mode').value='clinic';$('rain').value=.8;$('surface-wetness').value=.85;$('fixture-light').value=.5;
      $('reflection').value=.6;$('volume-smoke').value=.45;$('volume-beam').value=.35;
      environmentLab.paintAt(9200);
    }""")
    page.locator('#stage').screenshot(path=str(out/'combined.png'))
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
