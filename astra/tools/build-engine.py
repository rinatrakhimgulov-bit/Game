"""Build the cumulative DEV engine, without changing R12 or installing game content."""
from pathlib import Path
import shutil
import subprocess
import sys
import json

root=Path(__file__).resolve().parents[1]
def run(*cmd):
    subprocess.run(list(map(str,cmd)),cwd=root,check=True)
out=root/'dist-engine'
for folder in ('dist-engine','dist-studio','dist-concept','dist'):
    p=root/folder
    if p.is_dir():shutil.rmtree(p)
run('node','tools/check-detail-projection.mjs')
run(sys.executable,'concept/build.py')
studio=root/'dist-studio';studio.mkdir()
for name in ('index.html','digits.html','head.html','anatomy-core.html','detail-bake.html','animation-notifies.html','static-lod.html','asset-inspector.html','locomotion-lab.html','image-to-3d.html','image-to-3d.js'):
    shutil.copyfile(root/'studio'/name,studio/name)
esbuild=root/'node_modules/.bin/esbuild'
run(esbuild,'studio/studio.js','studio/core-ui.js','studio/core-worker.js','studio/digits-studio.js','studio/head-studio.js','studio/detail-bake-ui.js','studio/animation-notifies-ui.js','studio/static-lod-ui.js','studio/asset-inspector-ui.js','studio/locomotion-lab.js','--bundle','--format=esm','--outdir=dist-studio')
run(esbuild,'studio/engine-api.js','--bundle','--format=esm','--outfile=dist/authoring.js')
shutil.copyfile(root/'dist/authoring.js',root/'dist-concept/authoring.js')
shutil.copytree(root/'dist-concept',out)
shutil.copyfile(root/'tools/neo_blender_module_export.py',studio/'neo_blender_module_export.py')
shutil.copyfile(root.parent/'docs/NEO_CHARACTER_ASSEMBLY.md',studio/'NEO_CHARACTER_ASSEMBLY.md')
shutil.copyfile(root/'studio/vendor/meshoptimizer-v1.0/LICENSE.md',studio/'MESHOPTIMIZER-LICENSE.md')
shutil.copytree(studio,out/'studio')
shutil.copyfile(root/'studio/engine.html',out/'engine.html')
shutil.copyfile(root/'studio/native-tools.html',out/'native-tools.html')
shutil.copyfile(root.parent/'factory/native_tools.json',out/'native-tools.json')
required=['studio/image-to-3d.html','studio/image-to-3d.js','studio/anatomy-core.html','studio/core-ui.js','studio/core-worker.js','native-tools.html','native-tools.json','engine.html','authoring.js','astra.js','concept.html','concept.js','studio/index.html','studio/digits.html','studio/head.html','studio/detail-bake.html','studio/detail-bake-ui.js','studio/animation-notifies.html','studio/animation-notifies-ui.js','studio/static-lod.html','studio/static-lod-ui.js','studio/asset-inspector.html','studio/asset-inspector-ui.js','studio/locomotion-lab.html','studio/locomotion-lab.js','studio/MESHOPTIMIZER-LICENSE.md','environment-ingest-i3.html','cinematic-c5.html','material-scene.html','motion-me2.html','render-core-r1.html']
assert all((out/p).is_file() for p in required),'Incomplete unified distribution'
print(json.dumps({'engine':'U1','distribution':str(out),'required':required,'bytes':sum(p.stat().st_size for p in out.rglob('*') if p.is_file())}))
