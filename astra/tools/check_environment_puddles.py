"""Check masked rain on actual WebGL pixels, independent of reflection pass."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    page.click('#review-art')
    page.wait_for_function('environmentLab.ready')
    page.evaluate("""() => {
      const $=id=>document.getElementById(id);
      for(const k of ['fog','rays','glow','reflection','rain','smoke','ash','embers','wind','volume-smoke','volume-beam'])$(k).value=0;
      $('geometry-mode').value='off';$('weather-interaction').checked=false;
      $('puddle-mask').checked=true;$('motion').checked=false;
      window.puddleFrames={};
    }""")
    def capture(name,rain,amount,reflection=0,motion=False,t=9200):
        result=page.evaluate("""([name,rain,amount,reflection,motion,t])=>{
          const $=id=>document.getElementById(id),l=environmentLab;
          $('rain').value=rain;$('puddle-amount').value=amount;$('reflection').value=reflection;$('motion').checked=motion;
          l.paintAt(t);
          const s=l.stage,c=s.canvas,gl=c.getContext('webgl2'),a=new Uint8Array(c.width*c.height*4);
          gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          puddleFrames[name]=a;
          return {width:c.width,height:c.height,puddles:s.puddleStats(),weather:s.weatherStats(),reflection:s.reflectionStats(),geometry:s.geometryStats()};
        }""",[name,rain,amount,reflection,motion,t])
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return result
    report={}
    report['dry']=capture('dry',0,1)
    report['rain-only']=capture('rain-only',1,0)
    report['wet']=capture('wet',1,1)
    assert report['wet']['puddles']['active'] and report['wet']['puddles']['regions']==7
    assert report['wet']['weather']['ripples']==0 and report['wet']['weather']['rain']>0
    assert report['wet']['geometry']['objects']==0
    report['maskDelta']=page.evaluate("""() => {
      const s=environmentLab.stage,c=s.canvas,a=puddleFrames['rain-only'],b=puddleFrames.wet;
      let inside=0,outside=0;
      for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
        const i=(y*c.width+x)*4;
        if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]&&a[i+3]===b[i+3])continue;
        if(s.puddleMaskAt((x+.5)/c.width,1-(y+.5)/c.height)>0)inside++;else outside++;
      }
      return {inside,outside};
    }""")
    assert report['maskDelta']['inside']>100 and report['maskDelta']['outside']==0,report
    report['reset']=capture('reset',1,0)
    assert page.evaluate("puddleFrames.reset.every((v,i)=>v===puddleFrames['rain-only'][i])")
    report['reflection']=capture('reflection',0,0,.7)
    assert report['reflection']['reflection']['size']
    report['combined']=capture('combined',.72,.7,.53,True)
    capture('later',.72,.7,.53,True,10600)
    assert page.evaluate("puddleFrames.later.some((v,i)=>v!==puddleFrames.combined[i])")
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
