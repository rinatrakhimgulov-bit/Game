"""Verify the frozen branch inventory, not merely files with similar names."""
import json,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2]
m=json.loads((root/'docs/ASTRA_ENGINE_BRANCHES.json').read_text())
missing=[]
for b in m['branches']:
    if subprocess.run(['git','merge-base','--is-ancestor',b['sha'],'HEAD'],cwd=root).returncode:
        missing.append(b)
assert not missing, 'Unintegrated branch ancestry: '+json.dumps(missing)
# Guard production game content and all original assets against integration edits.
subprocess.run(['git','diff','--exit-code',m['base'],'HEAD','--','game','index.html','astra/r12','astra/assets','astra/packs','R12.html.gz.part01','R12.html.gz.part02','R12.html.gz.part03'],cwd=root,check=True)
print('ENGINE_INVENTORY',json.dumps({'branches':len(m['branches']),'missing':missing,'gameContentUnchanged':True}))
