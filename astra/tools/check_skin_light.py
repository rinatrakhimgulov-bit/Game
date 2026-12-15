"""Same character, pose and lighting, A/B browser rendering with real WebGL."""
from visual import run
from PIL import Image,ImageChops
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m: errors.append(m.text) if m.type=="error" and "Shader Error" in m.text else None)
    page.goto(url+"/concept.html?who=male")
    page.wait_for_function("window.studio && !studio.busy && studio.engine.model")
    page.evaluate("studio.pause(); studio.cfg.focus='head'; studio.cfg.yaw=20; studio.render()")
    canvas=page.locator("canvas")
    before=out/"skin-standard.png";after=out/"skin-scatter.png";restored=out/"skin-restored.png"
    canvas.screenshot(path=str(before))
    page.evaluate("studio.cfg.materials.outlaw={...studio.cfg.materials.outlaw,skinScatter:1};studio.engine.paint(studio.cfg);studio.render()")
    canvas.screenshot(path=str(after))
    page.evaluate("studio.cfg.materials.outlaw.skinScatter=0;studio.engine.paint(studio.cfg);studio.render()")
    canvas.screenshot(path=str(restored))
    a,b,c=[Image.open(p).convert("RGB") for p in (before,after,restored)]
    changed=ImageChops.difference(a,b)
    assert changed.getbbox(),"Skin shading did not change actual pixels"
    assert not ImageChops.difference(a,c).getbbox(),"Zero strength did not restore original render"
    assert not errors,errors
    assert page.evaluate("studio.engine.renderer.getContext().getError()")==0
    (out/"skin-report.json").write_text(json.dumps({"changedBounds":changed.getbbox(),"zeroRestored":True,"sameModel":True,"method":"normalized diffuse wrap, not full SSS"}))
if __name__=="__main__":
    run(proof,"dist-concept")
