"""Verify the common workshop research entry on the real installed dependencies."""
from pathlib import Path
import json,subprocess,sys,tempfile
ROOT=Path(__file__).resolve().parents[2]
def run(*args):
    return subprocess.check_output([sys.executable,'factory/workshop.py','research',*args],cwd=ROOT,text=True,timeout=180)
m=json.loads(run('list'))
assert len(m['tools'])==8 and len({t['id'] for t in m['tools']})==8
for t in m['tools']:
    assert (ROOT/t['source']).is_file()
    assert t['status']=='research' and t['runtime']=='native'
    assert 'usage:' in run(t['id'],'--help').lower()
assert 'all eight entrypoints reachable' in run('doctor')
with tempfile.TemporaryDirectory() as d:
    p=Path(d)/'recipe.json'
    result=json.loads(run('prepare-recipe','male','--out',str(p)))
    recipe=json.loads(p.read_text())
    assert result['status']=='staged_recipe' and Path(recipe['prop']).is_file()
    assert len(recipe['fingerChains'])==5 and recipe['hand']=='hand_r'
    assert all(len(v)==3 for v in recipe['fingerChains'].values())
print('NATIVE_RESEARCH_ENTRYPOINTS_PASS',len(m['tools']))
