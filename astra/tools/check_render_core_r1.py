"""RC1 actual integrated WebGL environment/material/cinematic/motion compatibility."""
from visual import run
from PIL import Image,ImageChops
import math,json,base64

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.set_viewport_size(dict(width=1004,height=564))
    page.goto(url+'/render-core-r1.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.lightProfile')
    page.evaluate('environmentLab.stop()')
    page.click('#c3-settle')
    page.click('#c4-soft')
    def snap(t,mode='idle',breath=True,support=True):
        return page.evaluate("""([t,mode,breath,support])=>{
          const l=environmentLab;
          document.getElementById('rc-mode').value=mode;
          document.getElementById('rc-breath').checked=breath;
          document.getElementById('rc-support').checked=support;
          l.paintAt(t);
          return {motion:l.stage.motionStats(),render:l.stage.renderStats(),weather:l.stage.weatherStats(),materials:l.sceneMaterials.stats(),camera:l.stage.cameraStats(),grade:l.cinematic.stats(),bloom:l.bloom.stats(),focus:l.backdrop.focusStats(),options:l.rcMotion()};
        }""",[t,mode,breath,support])
    off=snap(950,breath=False)
    on=snap(950)
    assert on['grade']['active'] and on['bloom']['active'] and on['focus']['active']
    assert on['materials']['enabled']
    for side in ('hero','enemy'):
        a,b=off['motion'][side],on['motion'][side]
        assert b['breathing']['active'] and not a['breathing']['active'],side
        for foot in ('foot_r','foot_l'):assert a['points'][foot]==b['points'][foot],side
        assert a['points']['hand_r']!=b['points']['hand_r'],side
    for k in ('render','weather','materials','camera','grade','bloom','focus'):assert off[k]==on[k],k
    page.locator('#stage').screenshot(path=str(out/'idle.png'))
    tested=[]
    for mode in ('hero','enemy'):
        active=0
        for i in range(1,10):
            t=1000+i*120
            a=snap(t,mode,support=False);b=snap(t,mode,support=True)
            side=mode
            assert not b['motion'][side]['breathing']['active']
            for k in ('render','weather','materials','camera','grade','bloom','focus'):assert a[k]==b[k],(mode,t,k)
            x,y=a['motion'][side],b['motion'][side]
            assert x['modelPosition']==y['modelPosition'] and x['points']['hand_r']==y['points']['hand_r'] and x['tip']==y['tip']
            if t==1600:assert x==y,(mode,'impact')
            if y['support']['active']:
                active+=1
                for foot in ('foot_r','foot_l'):
                    p,q=x['points'][foot],y['points'][foot]
                    assert math.hypot(p[0]-q[0],p[2]-q[2])<.0002
                    assert q[1]>=p[1]-.0002
            tested.append({'actor':mode,'clockMs':t,'original':x,'corrected':y})
        assert active>0,mode
        snap(1600,mode)
        page.locator('#stage').screenshot(path=str(out/(mode+'-attack.png')))
    snap(950)
    # Full-scene export with C5 bypass and exact restoration, including stable motion.
    page.evaluate("document.getElementById('rc-mode').value='idle'")
    async_capture="""async()=>{const p=await environmentLab.captureFrame(),b=new Uint8Array(await p.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}"""
    for name in ('enhanced','bypass','restored'):
        if name=='bypass':page.click('#c5-original')
        if name=='restored':page.locator('#c5-enabled').check()
        (out/(name+'.png')).write_bytes(base64.b64decode(page.evaluate(async_capture)))
    def img(n):return Image.open(out/(n+'.png')).convert('RGB')
    assert ImageChops.difference(img('enhanced'),img('bypass')).getbbox() is not None
    assert ImageChops.difference(img('enhanced'),img('restored')).getbbox() is None
    p=page.evaluate('environmentLab.rcProfile.stats()')
    assert p['samples']>0 and all(k in p['parts'] for k in ('depth','setup','scene','grade','total'))
    assert all(v['medianMs']>=0 and v['p95Ms']>=0 for v in p['parts'].values())
    with page.expect_download() as dl:page.click('#rc-profile-save')
    dl.value.save_as(out/'cpu-profile.json')
    report=json.loads((out/'cpu-profile.json').read_text())
    assert report['version']=='RC1' and report['motion']['mode']=='idle' and report['profile']==p
    (out/'report.json').write_text(json.dumps({'off':off,'on':on,'attacks':tested,'profile':p},indent=2))
    print('RC1_INTEGRATION',json.dumps({'attacks':len(tested),'cinematicRestore':'exact','motion':'passed','profile':p}),flush=True)

if __name__=='__main__':run(proof)
