"""Opt-in complete DEV build. Keep all authoring tools outside the R12 distribution."""
from pathlib import Path
import shutil
import subprocess
import sys

source = Path(__file__).resolve().parent
root = source.parent
dist = root / 'dist'
# Build the original in its own directory. Do not contaminate the mobile package.
subprocess.run([sys.executable, 'build.py'], cwd=root, check=True)
out = root / 'dist-concept'
shutil.copytree(dist, out, dirs_exist_ok=True)
for name in ['concept.html', 'concept.css', 'image-import.js']:
    shutil.copyfile(source / name, out / name)
shutil.copyfile(root/'assets/catalog.json',out/'wardrobe.json')
shutil.copyfile(root/'node_modules/three-mesh-bvh/LICENSE',out/'bvh-LICENSE.txt')
shutil.copytree(source/'pbr',out/'pbr',dirs_exist_ok=True)
shutil.copytree(source/'scavenger',out/'scavenger',dirs_exist_ok=True)
subprocess.run([root/'node_modules/.bin/esbuild','concept/studio.js','--bundle','--minify',
                '--format=esm','--target=es2020','--outfile=dist-concept/concept.js'],cwd=root,check=True)
