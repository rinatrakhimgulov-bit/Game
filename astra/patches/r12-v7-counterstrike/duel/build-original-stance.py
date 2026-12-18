from pathlib import Path
import re, subprocess, tempfile
p=Path(__file__).parent
html=(p.parent/'center-clip/ISKAZHENIE_R12_V7_Center_Clip_Test.html').read_text()
js=re.findall(r'<script>\s*([\s\S]*?)</script>',html)[0]
# Reuse renderer, models, and clips. Drop the entire previous combat/UI code.
engine=js[js.index('const E='):js.index('const modules=Object.create(null);')]
engine=engine.replace('loadActor:r8Load,strikeLine};','loadActor:r8Load,strikeLine};')
# Expose the paths already used by the actor renderer to the new timeline.
engine=engine.replace('loadActor:r8Load,strikeLine};','loadActor:r8Load,strikeLine,step:v7DuelStep,approach:g71Approach};')
engine=engine.replace('anchor:()=>model.position.clone()','anchor:()=>model.position.clone().add(root.position)')
engine=engine.replace('q=project(new L(bv.x,height,0))','q=project(new L(bv.x,height,bv.z||0))')
engine=engine.replace('plantedStrike:!enemy,pose,animations,','''plantedStrike:!enemy,pose,cover(k){
  if(enemy||k<=0)return;
  for(const [name,dir] of Object.entries({upperarm_l:[.43,-.14,.91],lowerarm_l:[-.68,.71,.18],hand_l:[-.83,.48,.22],upperarm_r:[-.39,-.61,.62],lowerarm_r:[.20,.85,.58]})){
   const b=bones[name],from=b.quaternion.clone();
   aim(name,...dir);b.quaternion.copy(from.slerp(b.quaternion,Math.min(1,k)));
  }
 },animations,''')
assert 'step:v7DuelStep' in engine and 'cover(k)' in engine
engine='const Stage=(()=>{\n'+engine+'\nreturn {E,step:E.step,approach:E.approach};})();'
assets='\n'.join(re.findall(r'<script type="application/octet-stream"[^>]+>[^<]+</script>',html))
view=(p/'view.js').read_text();rules=(p/'rules.js').read_text()
s=(p/'shell.html').read_text()+'\n<script>\n'+engine+'\n</script>\n'+assets+'\n<script>\n'+rules+'\n'+view+'\n</script></html>'
with tempfile.TemporaryDirectory() as tmp:
 for i,j in enumerate(re.findall(r'<script>\s*([\s\S]*?)</script>',s)):
  f=Path(tmp)/f'{i}.js';f.write_text(j);subprocess.run(['node','--check',f],check=True)
out=p/'ISKAZHENIE_Дуэль_Контрудар_Исходная_стойка.html';out.write_text(s);print(out.name,out.stat().st_size)
