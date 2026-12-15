from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready')
    page.evaluate("""() => {
      environmentLab.stop();
      for(const key of ['fog','rays','glow','reflection'])document.getElementById(key).value=0;
      document.getElementById('floor').value=.65;
      document.getElementById('motion').checked=false;
      environmentLab.paintAt(9200);
      window.a3Frames={};
    }""")
    def sample(name,strength,roughness):
        result=page.evaluate("""([name,strength,roughness])=>{
          document.getElementById('reflection').value=strength;
          document.getElementById('roughness').value=roughness;
          const before=environmentLab.stage.reflectionStats().passes;
          environmentLab.paintAt(9200);
          const canvas=environmentLab.stage.canvas,gl=canvas.getContext('webgl2');
          const a=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          window.a3Frames[name]=a;
          const base=window.a3Frames.off;
          let changed=0,alpha=0;
          for(let i=0;i<a.length;i+=4){
            if(a[i]!==base[i]||a[i+1]!==base[i+1]||a[i+2]!==base[i+2]||a[i+3]!==base[i+3])changed++;
            if(a[i+3]!==base[i+3])alpha++;
          }
          const stats=environmentLab.stage.reflectionStats();
          return {changed,alpha,passes:stats.passes-before,size:stats.size};
        }""",[name,strength,roughness])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    report={}
    for name,p,r in [('off',0,.65),('wet',.8,.65),('smooth',.8,0),('reset',0,.65)]:
        report[name]=sample(name,p,r)
    assert report['wet']['changed']>100 and report['wet']['alpha']>50,report
    assert report['wet']['passes']==1 and report['off']['passes']==0,report
    assert report['reset']['changed']==0 and report['reset']['passes']==0,report
    assert page.evaluate("a3Frames.wet.some((v,i)=>v!==a3Frames.smooth[i])")
    page.select_option('#quality','mobile')
    page.wait_for_function('environmentLab.ready')
    report['mobile']=sample('mobile',.8,.65)
    assert report['mobile']['passes']==1 and max(report['mobile']['size'])<=384,report
    # Return to high, show complete A2+A3 environment.
    page.select_option('#quality','high')
    page.wait_for_function('environmentLab.ready')
    page.evaluate("""() => {for(const [k,v] of Object.entries({fog:.65,rays:.45,glow:.35,reflection:.6,roughness:.65}))document.getElementById(k).value=v;environmentLab.paintAt(9200)}""")
    page.locator('#stage').screenshot(path=str(out/'combined.png'))
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
