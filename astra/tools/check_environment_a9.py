"""Actual A9 volume render checks. Software browser; not device FPS."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready')
    page.evaluate("""() => {
      environmentLab.stop();
      for(const k of ['fog','rays','glow','reflection','rain','smoke','ash','embers','wind','volume-smoke','volume-beam'])document.getElementById(k).value=0;
      document.getElementById('motion').checked=false;
      window.a9Frames={};
    }""")
    def capture(name,density,beam,enabled=True,t=9200):
        result=page.evaluate("""([name,density,beam,enabled,t])=>{
          const $=id=>document.getElementById(id);
          $('volume-smoke').value=density;$('volume-beam').value=beam;$('enabled').checked=enabled;
          environmentLab.paintAt(t);
          const canvas=environmentLab.stage.canvas,gl=canvas.getContext('webgl2');
          const a=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.a9Frames[name]=a;
          const base=window.a9Frames.off;
          let changed=0,alpha=0;
          for(let i=0;i<a.length;i+=4){
            if(a[i]!==base[i]||a[i+1]!==base[i+1]||a[i+2]!==base[i+2]||a[i+3]!==base[i+3])changed++;
            if(a[i+3]!==base[i+3])alpha++;
          }
          return {changed,alpha,volume:environmentLab.stage.volumeStats()};
        }""",[name,density,beam,enabled,t])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    report={}
    for name,args in [('off',(0,0)),('smoke',(1,0)),('beam',(0,1)),('combined',(.8,.8)),('reset',(0,0)),('disabled',(1,1,False))]:
        report[name]=capture(name,*args)
    assert report['smoke']['changed']>100 and report['smoke']['alpha']>100,report
    assert report['beam']['changed']>25,report
    assert report['smoke']['volume']['steps']==24
    assert report['reset']['changed']==0 and report['disabled']['changed']==0,report
    assert report['reset']['volume']['steps']==0
    page.select_option('#quality','mobile')
    page.wait_for_function('environmentLab.ready')
    report['mobile']=capture('mobile',.8,.8)
    assert report['mobile']['volume']['steps']==12
    page.select_option('#quality','high')
    page.wait_for_function('environmentLab.ready')
    page.evaluate("""() => {
      for(const [k,v] of Object.entries({fog:.18,rays:.15,glow:.12,reflection:.50,roughness:.80,rain:.70,wind:.25,'volume-smoke':.7,'volume-beam':.6}))document.getElementById(k).value=v;
      environmentLab.paintAt(9200);
    }""")
    page.locator('#stage').screenshot(path=str(out/'clinic-combined.png'))
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
