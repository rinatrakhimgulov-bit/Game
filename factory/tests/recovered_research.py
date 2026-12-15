"""Verify the frozen archive sources, including original line endings and syntax.

This is a preservation gate, not evidence that historical solvers fit the current
runtime or that any grasp/body correction is approved.
"""
import ast
import hashlib
import json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
manifest=json.loads((root/'docs/ASTRA_RECOVERED_RESEARCH.json').read_text())
for item in manifest['files']:
    file=root/item['path']
    data=file.read_bytes()
    assert hashlib.sha256(data).hexdigest()==item['sha256'],str(file)
    blob=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
    assert blob==item['git_sha'],str(file)
    ast.parse(data.decode('utf-8'), filename=str(file))
print('ASTRA_RECOVERED_RESEARCH',len(manifest['files']),'source hashes and Python syntax verified')
