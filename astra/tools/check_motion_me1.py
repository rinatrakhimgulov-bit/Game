"""ME1 live idle breathing: same clock, exact foot support and attack invariance."""
from visual import run
from PIL import Image,ImageChops,ImageStat
import math,json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/motion-me1.html')
    page.wait_for_function('window.motionLab && motionLab.ready')
    page.evaluate('motionLab.stop()')
    report=[]
    for sex in ('male','female'):
        page.select_option('#sex',sex)
        page.wait_for_function('motionLab.ready')
        def sample(enabled,standing,t=.5,clock=950):
            return page.evaluate("""([enabled,standing,t,clock])=>{
              document.getElementById('me1-enabled').checked=enabled;
              return motionLab.sample(t,{standing,actor:'hero',direction:'mid',result:'hit',contact:.5},clock);
            }""",[enabled,standing,t,clock])
        a=sample(False,True)
        page.locator('#stage').screenshot(path=str(out/(sex+'-base.png')))
        b=sample(True,True)
        page.locator('#stage').screenshot(path=str(out/(sex+'-breath.png')))
        c=sample(True,True)
        d=sample(False,True)
        assert b['hero']['breathing']['supported'] and b['hero']['breathing']['active'],b
        assert b['enemy']['breathing']['supported'] and b['enemy']['breathing']['active']
        for side in ('hero','enemy'):
            assert a[side]['points']['foot_r']==b[side]['points']['foot_r']
            assert a[side]['points']['foot_l']==b[side]['points']['foot_l']
            assert a[side]['points']['hand_r']!=b[side]['points']['hand_r']
            assert a[side]==d[side] and b[side]==c[side],side
        raw=Image.open(out/(sex+'-base.png')).convert('RGB')
        enhanced=Image.open(out/(sex+'-breath.png')).convert('RGB')
        assert ImageChops.difference(raw,enhanced).getbbox() is not None
        for t in (0,.25,.5,.75,1):
            x=sample(False,False,t,950)
            sample(True,True)
            y=sample(True,False,t,950)
            assert x==y,(sex,t)
        report.append({'sex':sex,'base':a,'breathing':b,'reset':d,'attackInvariant':True})
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report,flush=True)

if __name__=='__main__':run(proof)
