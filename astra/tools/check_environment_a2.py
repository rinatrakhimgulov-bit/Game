"""Verify the actual A2 environment renderer and compare the same frozen pose."""
from visual import run
from pathlib import Path
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready')
    page.evaluate('environmentLab.stop(); document.getElementById("reflection").value=0')
    def sample(name,enabled,fog,rays,glow,motion=True):
        result=page.evaluate("""([enabled,fog,rays,glow,motion])=>{
          const $=id=>document.getElementById(id);
          $('enabled').checked=enabled;$('fog').value=fog;$('rays').value=rays;
          $('glow').value=glow;$('motion').checked=motion;
          environmentLab.paintAt(9200);
          const canvas=environmentLab.stage.canvas,gl=canvas.getContext('webgl2');
          const a=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.a2Frames??={};
          const key=String(Object.keys(window.a2Frames).length);
          window.a2Frames[key]=a;
          const base=window.a2Frames['0'];
          let changed=0,alpha=0;
          for(let i=0;i<a.length;i+=4){
            if(a[i]!==base[i]||a[i+1]!==base[i+1]||a[i+2]!==base[i+2]||a[i+3]!==base[i+3])changed++;
            if(a[i+3]!==base[i+3])alpha++;
          }
          return {changed,alpha,width:canvas.width,height:canvas.height};
        }""",[enabled,fog,rays,glow,motion])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    report={}
    for name,args in [
      ('off',(False,0,0,0)),('fog',(True,.85,0,0)),('rays',(True,0,.8,0)),
      ('glow',(True,0,0,.8)),('full',(True,.65,.45,.35)),
      ('frozen',(True,.65,.45,.35,False)),('zero',(True,0,0,0)),('reset',(False,0,0,0))]:
        report[name]=sample(name,*args)
    for name in ['fog','rays','glow','full']:
        assert report[name]['changed']>100,name
    assert report['reset']['changed']==0,report
    assert report['zero']['changed']==0,report
    assert report['frozen']['changed']!=0
    assert page.evaluate("a2Frames['4'].some((v,i)=>v!==a2Frames['5'][i])"),'Motion flag had no effect'
    # Actual upload control; existing game image is the reproducible test fixture.
    file=Path(__file__).resolve().parents[1]/'assets/environment/street.webp'
    page.locator('#file').set_input_files(file)
    page.wait_for_function("document.querySelector('#stage').style.backgroundImage.includes('blob:')")
    assert 'Локальный фон' in page.locator('#status').text_content()
    page.select_option('#aspect','portrait')
    page.evaluate('environmentLab.paintAt(9200)')
    page.locator('#stage').screenshot(path=str(out/'portrait-upload.png'))
    page.set_viewport_size(dict(width=390,height=844))
    page.evaluate('environmentLab.paintAt(9200)')
    assert page.evaluate('document.documentElement.scrollWidth<=390')
    page.screenshot(path=str(out/'phone.png'),full_page=True)
    with page.expect_download() as job:
        page.click('#save')
    job.value.save_as(out/'environment.json')
    saved=json.loads((out/'environment.json').read_text())
    assert saved['localBackground'] and saved['aspect']=='portrait'
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
