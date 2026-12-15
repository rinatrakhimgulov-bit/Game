"""Verify the common authoring API on the actual unified engine distribution."""
from visual import run
import json

def proof(page,url,out):
    page.set_default_timeout(120000)
    page.goto(url+'/engine.html')
    page.wait_for_function('window.astraAuthoring && astraAuthoring.engineAuthoringVersion==="U1"')
    links=page.locator('a[href]').evaluate_all('(a)=>a.map(x=>x.href)')
    for u in links:
        assert page.request.get(u).ok,u
    result=page.evaluate("""()=>{
      const a=astraAuthoring,r=a.recipe.createRecipe(),m=a.anatomy.generateAnatomy(r),s=a.surface.generateSurface(r,{resolution:56});
      const hand=a.appendages.buildAppendageVolumes(a.appendages.createDigitRecipe());
      const head=a.head.buildHeadVolumes(a.head.createHeadRecipe());
      return {groups:Object.keys(a),segments:m.segments.length,surface:s.audit,handDigits:hand.digits.length,headEyes:head.eyes.length};
    }""")
    assert result['segments']==15 and result['surface']['components']==1
    assert result['surface']['boundary']==0 and result['handDigits']==5 and result['headEyes']==2
    page.screenshot(path=str(out/'engine-home.png'),full_page=True)
    page.goto(url+'/environment-ingest-i3.html')
    page.wait_for_function('window.environmentLab && environmentLab.ready && environmentLab.backdrop.ready && environmentLab.ingestRecipe')
    page.evaluate('environmentLab.stop()')
    a=page.evaluate("""async()=>{
      const api=await Astra.lab.loadAuthoring();
      return {version:api.engineAuthoringVersion,groups:Object.keys(api),triangles:environmentLab.stage.renderStats().triangles,
      layerAPI:typeof api.layers.rasterizeLayers==='function',recipeAPI:typeof api.recipe.createRecipe==='function'};
    }""")
    assert a['version']=='U1' and a['triangles']>0 and a['layerAPI'] and a['recipeAPI']
    assert a['groups']==result['groups']
    page.screenshot(path=str(out/'environment.png'),full_page=True)
    (out/'report.json').write_text(json.dumps({'entryLinks':len(links),'authoring':result,'runtime':a},indent=2))
    print('UNIFIED_ENGINE_BROWSER',json.dumps({'entryLinks':len(links),'apiGroups':len(result['groups'])-1,'runtimeTriangles':a['triangles']}),flush=True)

if __name__=='__main__':run(proof,package='dist-engine')
