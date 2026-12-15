"""Capture the same fixed pose through Astra.lab.prepare. Serve built dist on loopback."""
import base64
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
import sys
import threading
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def compare(page, url, out):
    page.route('**/labs.js', lambda route: route.fulfill(body='',content_type='text/javascript'))
    page.goto(url + '/battle.html')
    report = page.evaluate("""async () => {
      const {prepare, catalog, opponent, wardrobe}=Astra.lab;
      const host=document.createElement('div');
      host.style.cssText='position:fixed;inset:0;width:768px;height:560px;background:#222 url(assets/environment/ward.webp) center 61%/cover;z-index:99';
      document.body.appendChild(host);
      const request={host,view:'battle',location:catalog.arenas.clinic,foe:opponent('sentinel'),
        set:wardrobe({sex:'male',equipment:{armor:'tacticalArmor',weapon:'arcBlade',legs:'survivor_legs',hands:'survivor_hands',feet:'survivor_feet'}})};
      const stage=await prepare(()=>request,(_,canvas)=>host.appendChild(canvas),()=>{throw Error('WebGL lost')});
      const gl=stage.canvas.getContext('webgl2');
      const frames={};
      const read=()=>{
        const a=new Uint8Array(768*560*4);
        gl.readPixels(0,0,768,560,gl.RGBA,gl.UNSIGNED_BYTE,a);
        if(gl.getError()!==0)throw Error('WebGL error');
        return a;
      };
      window.sample=async mode=>{
        history.replaceState(null,'','?'+(['off','reset'].includes(mode)?'':'atmosphere=clinic&quality='+mode));
        await stage.mount(request);
        stage.paint(920);
        frames[mode]=read();
        const t=performance.now();
        for(let i=0;i<8;i++){stage.paint(930+100*i);read()}
        const ms=(performance.now()-t)/8;
        stage.paint(920);
        const png=stage.canvas.toDataURL();
        return {ms,png, pixels:frames[mode].reduce((n,c,i)=>n+(c!==frames.off[i]),0),
          shadowDelta:mode==='high'?frames.high.reduce((n,c,i)=>n+(i%4===3&&c!==frames.mobile[i]),0):0};
      };
      return gl.getParameter(gl.RENDERER);
    }""")
    result={'renderer':report}
    for mode in ('off','mobile','high','reset'):
        row=page.evaluate("mode=>window.sample(mode)",mode)
        (out/(mode+'-rgba.png')).write_bytes(base64.b64decode(row.pop('png').split(',')[1]))
        page.screenshot(path=str(out/(mode+'.png')),clip=dict(x=0,y=0,width=768,height=560))
        result[mode]=row
    print(result,flush=True)
    (out/'a1.json').write_text(json.dumps(result,indent=2))
    assert result['mobile']['pixels'] and result['high']['shadowDelta'] and not result['reset']['pixels']


def run(test=compare,package='dist'):
    root=Path(__file__).resolve().parents[1]/package
    out=Path(sys.argv[1]).resolve()
    out.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root))) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
                args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=b.new_page(viewport={'width':1360,'height':860},device_scale_factor=1)
            errors=[]
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
            try:
                test(page,f'http://127.0.0.1:{server.server_port}',out)
            finally:
                b.close()
                server.shutdown()
                if errors: print(errors,flush=True)
            assert not errors,errors


if __name__=='__main__':
    run()
