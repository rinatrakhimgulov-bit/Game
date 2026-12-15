"""Actual A5 render comparison, fixed actor pose, weather budgets and reset."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready')
    page.evaluate("""() => {
      environmentLab.stop();
      for(const k of ['fog','rays','glow','reflection','rain','smoke','ash','embers','wind'])document.getElementById(k).value=0;
      document.getElementById('floor').value=.65;
      document.getElementById('motion').checked=false;
      window.a5Frames={};
    }""")
    def sample(name,values,enabled=True):
        result=page.evaluate("""([name,values,enabled])=>{
          const $=id=>document.getElementById(id);
          for(const k of ['rain','smoke','ash','embers','wind','reflection'])$(k).value=values[k]||0;
          $('enabled').checked=enabled;
          environmentLab.paintAt(9200);
          const canvas=environmentLab.stage.canvas,gl=canvas.getContext('webgl2');
          const a=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.a5Frames[name]=a;
          const base=window.a5Frames.off;
          let changed=0,alpha=0;
          for(let i=0;i<a.length;i+=4){
            if(a[i]!==base[i]||a[i+1]!==base[i+1]||a[i+2]!==base[i+2]||a[i+3]!==base[i+3])changed++;
            if(a[i+3]!==base[i+3])alpha++;
          }
          return {changed,alpha,counts:environmentLab.stage.weatherStats()};
        }""",[name,values,enabled])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    report={}
    report['off']=sample('off',{})
    for k in ['rain','smoke','ash','embers']:
        report[k]=sample(k,{k:1})
        assert report[k]['changed']>25 and report[k]['counts'][k]>0,report
    assert report['rain']['counts']['ripples']>0
    report['wet']=sample('wet',{'reflection':.8})
    report['wet-rain']=sample('wet-rain',{'reflection':.8,'rain':1})
    assert page.evaluate("a5Frames.wet.some((v,i)=>v!==a5Frames['wet-rain'][i])")
    report['reset']=sample('reset',{})
    assert report['reset']['changed']==0 and not any(report['reset']['counts'].values()),report
    report['disabled']=sample('disabled',{'rain':1,'smoke':1,'ash':1,'embers':1},False)
    assert report['disabled']['changed']==0 and not any(report['disabled']['counts'].values()),report
    page.select_option('#quality','mobile')
    page.wait_for_function('environmentLab.ready')
    report['mobile']=sample('mobile',{'rain':1,'smoke':1,'ash':1,'embers':1,'wind':.6})
    for k in ['rain','smoke','ash','embers']:
        assert 0<report['mobile']['counts'][k]<report[k]['counts'][k],report
    page.select_option('#weather-preset','ruins')
    assert page.locator('#smoke').input_value()=='0.7'
    page.select_option('#quality','high')
    page.wait_for_function('environmentLab.ready')
    page.evaluate("""() => {
      for(const [k,v] of Object.entries({fog:.65,rays:.45,glow:.35,reflection:.6,roughness:.65,rain:.8,smoke:.25,ash:.2,embers:.15,wind:.4}))document.getElementById(k).value=v;
      environmentLab.paintAt(9200);
    }""")
    page.locator('#stage').screenshot(path=str(out/'combined.png'))
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
