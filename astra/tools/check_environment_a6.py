"""Check automatic light adaptation using actual WebGL and two authored fixtures."""
from visual import run
import base64
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.lightProfile')
    page.evaluate("""() => {
      environmentLab.stop();
      for(const k of ['fog','rays','glow','reflection','rain','smoke','ash','embers'])document.getElementById(k).value=0;
      document.getElementById('light-mix').value=1;
      window.a6Frames={};
    }""")
    def capture(name,enabled,mix=1):
        row=page.evaluate("""([name,enabled,mix])=>{
          document.getElementById('auto-light').checked=enabled;
          document.getElementById('light-mix').value=mix;
          environmentLab.paintAt(9200);
          const canvas=environmentLab.stage.canvas,gl=canvas.getContext('webgl2');
          const a=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.a6Frames[name]=a;
          return {light:environmentLab.stage.lightStats(),profile:environmentLab.lightProfile};
        }""",[name,enabled,mix])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return row
    report={}
    report['clinic-off']=capture('clinic-off',False)
    report['clinic-auto']=capture('clinic-auto',True)
    report['clinic-reset']=capture('clinic-reset',False)
    assert report['clinic-auto']['light']['active']
    assert report['clinic-reset']['light']==report['clinic-off']['light']
    assert page.evaluate("a6Frames['clinic-off'].every((v,i)=>v===a6Frames['clinic-reset'][i])")
    assert page.evaluate("a6Frames['clinic-off'].some((v,i)=>v!==a6Frames['clinic-auto'][i])")
    for name,color,x in [('warm-left','#ff9438',8),('cold-right','#38c6ff',112)]:
        data=page.evaluate("""([color,x])=>{
          const c=document.createElement('canvas');c.width=192;c.height=108;
          const g=c.getContext('2d');g.fillStyle='#24282c';g.fillRect(0,0,192,108);
          g.fillStyle=color;g.fillRect(x,8,72,48);
          return c.toDataURL();
        }""",[color,x])
        fixture=out/(name+'-fixture.png')
        fixture.write_bytes(base64.b64decode(data.split(',')[1]))
        page.locator('#file').set_input_files(fixture)
        page.wait_for_function("environmentLab.lightProfile && document.querySelector('#stage').style.backgroundImage.includes('blob:') && document.querySelector('#status').textContent.includes("+json.dumps(fixture.name)+")")
        report[name]=capture(name,True)
    warm,cold=report['warm-left'],report['cold-right']
    assert warm['profile']['direction']<-.2 and cold['profile']['direction']>.2,report
    assert warm['light']['keyPosition'][0]<cold['light']['keyPosition'][0],report
    def rgb(h):return tuple(int(h[i:i+2],16) for i in [1,3,5])
    assert rgb(warm['light']['key'])[0]>rgb(warm['light']['key'])[2]
    assert rgb(cold['light']['key'])[2]>rgb(cold['light']['key'])[0]
    assert page.evaluate("a6Frames['warm-left'].some((v,i)=>v!==a6Frames['cold-right'][i])")
    report['zero-mix']=capture('zero-mix',True,0)
    assert not report['zero-mix']['light']['active']
    assert report['zero-mix']['light']==report['clinic-off']['light']
    page.select_option('#background','clinic')
    page.wait_for_function("environmentLab.ready && environmentLab.lightProfile && !document.querySelector('#stage').style.backgroundImage.includes('blob:')")
    capture('clinic-final',True,.75)
    with page.expect_download() as job:
        page.click('#save')
    job.value.save_as(out/'environment.json')
    saved=json.loads((out/'environment.json').read_text())
    assert saved['autoLight'] and saved['lightProfile']['version']==1
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
