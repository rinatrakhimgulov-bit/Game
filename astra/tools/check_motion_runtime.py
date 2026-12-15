"""Motion runtime read-only measurements and contact timing through actual WebGL stage."""
from visual import run
import json,math

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/motion-runtime.html')
    page.wait_for_function('window.motionLab && motionLab.ready')
    page.evaluate('motionLab.stop()')
    rows=[]
    for sex in ('male','female'):
        page.select_option('#sex',sex)
        page.wait_for_function('motionLab.ready')
        for actor in ('hero','enemy'):
            for direction in ('up','mid','down'):
                vals=page.evaluate("""([actor,direction])=>{
                  const o={actor,direction,result:'hit',contact:.5};
                  const l=motionLab;return [0,.25,.5,.75,1].map(t=>({t,...l.sample(t,o)}));
                }""",[actor,direction])
                for v in vals:
                    for side in ('hero','enemy'):
                        assert len(v[side]['points'])==3
                        assert all(math.isfinite(x) for p in v[side]['points'].values() for x in p)
                    assert len(v['hero']['tip'])==3
                rows.append({'sex':sex,'actor':actor,'direction':direction,'samples':vals})
        page.click('#hit')
        page.locator('#stage').screenshot(path=str(out/(sex+'-contact.png')))
    page.select_option('#actor','hero')
    page.select_option('#direction','mid')
    page.click('#audit')
    with page.expect_download() as dl:page.click('#save')
    dl.value.save_as(out/'runtime-trace.json')
    r=json.loads((out/'runtime-trace.json').read_text())
    assert len(r['samples'])==121 and r['contact']['phase']==r['options']['contact']
    assert r['samples'][0]['hero']['modelPosition']==r['samples'][-1]['hero']['modelPosition']
    (out/'summary.json').write_text(json.dumps(rows,indent=2))
    print('Runtime samples:',len(rows)*5+121,'; cases:',len(rows),flush=True)

if __name__=='__main__':run(proof)
