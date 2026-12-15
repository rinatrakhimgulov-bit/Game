"""Regression for a blocked backdrop texture upload (not an actual iPhone)."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.add_init_script("""(() => {
      const original=CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData=function(...args){
        // Block full-resolution backdrop pixel access, not low-res light analysis.
        if(args[2]>192||args[3]>192)throw new DOMException('The operation is insecure.','SecurityError');
        return original.apply(this,args);
      };
      window.depthFaultInjectionInstalled=true;
    })()""")
    page.goto(url+'/environment.html')
    assert page.evaluate("window.depthFaultInjectionInstalled === true")
    page.wait_for_function("window.environmentLab && environmentLab.ready && environmentLab.depthError")
    page.evaluate('environmentLab.stop()')
    report=page.evaluate("""() => {
      environmentLab.paintAt(9200);
      const s=environmentLab.stage, c=s.canvas,gl=c.getContext('webgl2');
      const bytes=new Uint8Array(c.width*c.height*4);
      gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      let nonzero=0;for(let i=3;i<bytes.length;i+=4)if(bytes[i]>100)nonzero++;
      return {actorPixels:nonzero,depthError:environmentLab.depthError,
      backdropHidden:environmentLab.backdrop.canvas.hidden,
      status:document.getElementById('status').textContent,
      depthStatus:document.getElementById('depth-status').textContent,
      render:s.renderStats(),error:gl.getError()};
    }""")
    assert report['actorPixels']>1000 and report['render']['triangles']>0,report
    assert report['error']==0 and report['backdropHidden'],report
    assert '3D-сцена готова' in report['status'] and 'обычный фон' in report['depthStatus'],report
    page.locator('#stage').screenshot(path=str(out/'fallback.png'))
    (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
