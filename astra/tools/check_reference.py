"""End-to-end I1 test using a held reference frame of an actual Astra model."""
from visual import run
import base64
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    def idle():
        page.wait_for_function('window.studio && !studio.busy')
        err=page.locator('#message.error')
        assert not err.count(),err.text_content()
    page.goto(url+'/concept.html')
    idle()
    # Obtain actual female field-model reference; no generated picture or placeholder.
    encoded=page.evaluate("""async () => {
      const cfg=studio.preset('female');
      Object.assign(cfg,{yaw:0,zoom:1,focus:'all',quality:'mobile',shadow:0,ao:0,phase:.28});
      await studio.mount(cfg);
      return studio.engine.render(cfg,256,320,'clay',null,true).toDataURL();
    }""")
    ref=out/'reference.png'
    ref.write_bytes(base64.b64decode(encoded.split(',')[1]))
    page.select_option('#who','male')
    idle()
    page.locator('#tabs button').last.click()
    with page.expect_file_chooser() as picker:
        page.locator('.reference-upload').click()
    picker.value.set_files(ref)
    idle()
    assert page.locator('.reference-preview').count()==1
    page.locator('.reference-fit').click()
    idle()
    report=page.evaluate('({fit:studio.referenceFit,who:studio.cfg.who,equipment:studio.cfg.equipment,shape:studio.cfg.shape})')
    assert report['who']=='female',report
    assert report['fit']['score']>=.95,report
    assert report['fit']['score']>=report['fit']['baseline'],report
    assert report['fit']['attempts']>=7,report
    assert page.evaluate('studio.engine.renderer.getContext().getError()')==0
    with page.expect_download() as job:
        page.locator('.reference-save').click()
    job.value.save_as(out/'recipe.json')
    assert json.loads((out/'recipe.json').read_text())['who']=='female'
    page.screenshot(path=str(out/'workspace.png'))
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':
    run(proof,'dist-concept')
