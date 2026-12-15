"""Check A7 deterministic budget, actual pixel sizes, benchmark and full reset."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/environment.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready')
    page.evaluate('environmentLab.stop()')
    control=page.evaluate("""async()=>{
      const {createFrameBudget}=await import('./frame-budget.js');
      const b=createFrameBudget();b.setMode('auto');
      const pacing=[0,10,20,34,40,68].map(t=>b.accept(t));
      for(let i=0;i<60;i++)b.observe(55);
      const reduced=b.stats().scale;
      for(let i=0;i<180;i++)b.observe(33.3);
      const recovered=b.stats().scale;
      b.setMode('full');
      return {pacing,reduced,recovered,reset:b.stats().scale};
    }""")
    assert control['pacing']==[True,False,False,True,False,True],control
    assert .55<=control['reduced']<control['recovered']<=1 and control['reset']==1,control
    report={'controller':control}
    def capture(name):
        row=page.evaluate("""() => {
          environmentLab.paintAt(9200);
          const canvas=environmentLab.stage.canvas,gl=canvas.getContext('webgl2');
          const a=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==0)throw Error('WebGL error');
          return {render:environmentLab.stage.renderStats(),budget:environmentLab.performance(),reflection:environmentLab.stage.reflectionStats(),png:canvas.toDataURL()};
        }""")
        page.locator('#stage').screenshot(path=str(out/(name+'.png')))
        return row
    hashes={}
    for mode in ['full','balanced','low','full']:
        page.select_option('#performance-mode',mode)
        row=capture(mode)
        if mode=='full' and mode in hashes:
            assert row['png']==hashes[mode],'Full frame reset changed'
        hashes[mode]=row.pop('png')
        report[mode]=row
    def pixels(k):
        r=report[k]['render'];return r['width']*r['height']
    assert pixels('low')<pixels('balanced')<pixels('full')
    assert .34<=pixels('low')/pixels('full')<=.38
    assert .64<=pixels('balanced')/pixels('full')<=.70
    for mode in ['full','low']:
        page.select_option('#performance-mode',mode)
        result=page.evaluate('environmentLab.benchmark()')
        assert result['samples']==12 and result['completionMedianMs']>=0
        assert result['completionP95Ms']>=result['completionMedianMs']
        report[mode]['benchmark']=result
    page.select_option('#performance-mode','full')
    page.evaluate('environmentLab.paintAt(9200)')
    with page.expect_download() as job:
        page.click('#save')
    job.value.save_as(out/'environment.json')
    assert json.loads((out/'environment.json').read_text())['performance']['scale']==1
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof)
