"""Verify actual world-space occlusion and independent layout import in Astra."""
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
      window.a10Frames={};
    }""")
    def capture(name,mode='off',z=.8,enabled=True,reflection=0):
        result=page.evaluate("""([name,mode,z,enabled,reflection])=>{
          const $=id=>document.getElementById(id);
          $('geometry-mode').value=mode;$('prop-z').value=z;$('enabled').checked=enabled;$('reflection').value=reflection;
          environmentLab.paintAt(9200);
          const s=environmentLab.stage,canvas=s.canvas,gl=canvas.getContext('webgl2');
          const a=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.a10Frames[name]=a;
          const base=window.a10Frames.off;
          let changed=0;
          for(let i=0;i<a.length;i+=4)if(a[i]!==base[i]||a[i+1]!==base[i+1]||a[i+2]!==base[i+2]||a[i+3]!==base[i+3])changed++;
          return {changed,geometry:s.geometryStats(),render:s.renderStats(),reflection:s.reflectionStats()};
        }""",[name,mode,z,enabled,reflection])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    report={}
    for name,args in [('off',()),('rear',('probe',-1.2)),('front',('probe',1.2)),('clinic',('clinic',)),('reset',()),('disabled',('clinic',.8,False))]:
        report[name]=capture(name,*args)
    assert report['clinic']['geometry']['objects']==8,report
    assert report['front']['geometry']['objects']==1 and report['rear']['geometry']['objects']==1
    assert report['reset']['changed']==0 and report['disabled']['changed']==0,report
    report['occlusionPixels']=page.evaluate("""() => {
      const {off,rear,front}=a10Frames;let count=0;
      for(let i=0;i<off.length;i+=4){
        if(off[i+3]<250)continue;
        if(off[i]===rear[i]&&off[i+1]===rear[i+1]&&off[i+2]===rear[i+2]&&
        (Math.abs(off[i]-front[i])+Math.abs(off[i+1]-front[i+1])+Math.abs(off[i+2]-front[i+2])>30))count++;
      }return count;
    }""")
    assert report['occlusionPixels']>100,report
    fixture=out/'layout.json'
    item={'id':'test-barrier','type':'box','surface':'concrete','position':[1.8,.2,.4],'size':[.7,.4,.4],'yaw':.1}
    fixture.write_text(json.dumps({'objects':[item]}))
    page.locator('#layout-file').set_input_files(fixture)
    page.wait_for_function("document.getElementById('geometry-mode').value==='custom'")
    report['custom']=capture('custom','custom')
    assert report['custom']['geometry']['objects']==1
    assert capture('clinic-restored','clinic')['geometry']['objects']==8
    assert page.evaluate("""() => {try{environmentLab.stage.setGeometryLayout([{id:'invalid',type:'box',surface:'concrete',position:[0,0,0],size:[1,1,1],yaw:0}]);return false;}catch{return true;}}""")
    assert page.evaluate('environmentLab.stage.getGeometryLayout().length')==1
    report['wet-props']=capture('wet-props','clinic',.8,True,.6)
    assert report['wet-props']['reflection']['size']
    with page.expect_download() as job:
        page.click('#save')
    job.value.save_as(out/'environment.json')
    assert json.loads((out/'environment.json').read_text())['objects']==[item]
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
