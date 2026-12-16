"""NEO Anatomy Core. Weld with A6, simplify within tolerance and bind a workshop GLB."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace

import numpy as np
from anatomy_solid import ROOT, fuse, solid, require
sys.path.insert(0, str(ROOT / 'astra/tools'))
from glb import File


def rig_from(bones):
    names = [b['name'] for b in bones]
    parents = [names.index(b['parent']) if b['parent'] else -1 for b in bones]
    heads = np.array([b['point'] for b in bones])
    require(len(names) == len(set(names)) < 256 and parents[0] == -1, 'Invalid joint names or root')
    for i, j in enumerate(parents[1:], 1):
        require(0 <= j < i and np.linalg.norm(heads[i]-heads[j]) > 1e-5, 'Invalid joint '+names[i])
    return SimpleNamespace(names=names, parents=parents, heads=heads)


def weights(p, t, rig, height):
    """Segment envelopes. Distances are measured in units of nominal height.
    Split palm and digital rays at the same A3 landmarks as the surface.
    """
    q, heads = p / height, rig.heads / height
    scores = np.full((len(q), len(heads)), np.inf)
    for i, j in enumerate(rig.parents):
        if j < 0:
            continue
        name = rig.names[i].split('_')[-1]
        a, b = heads[j], heads[i]
        # Clavicles branch at the base of the neck. Use the actual collar,
        # not the diagonal from the spine to the sternoclavicular joint.
        if name in ('clavicle', 'jaw'):
            continue
        if name == 'ball':
            b = a + 1.3*(b-a)
        if name == 'head':
            b = a + 0.6*(b-a)
        d = b-a
        u = np.clip((q-a)@d/(d@d), 0, 1)
        dist2 = ((q-a-u[:, None]*d)**2).sum(1)
        scores[:, j] = np.minimum(scores[:, j], dist2)
    head = rig.names.index('head')
    scores[:, head] = ((q-heads[head])**2).sum(1)
    # Restrict the blend width in very small structures. Smooth along the
    # connected surface, avoiding exchanges across empty spaces between digits.
    best = scores.argmin(1)
    radii = np.array([.0025 if n[-1].isdigit() else .006 if n.endswith(('palm','wrist','ankle')) else .016 for n in rig.names])
    w = np.exp(-(scores-scores.min(1,keepdims=True))/(2*radii[best,None]**2))
    w /= w.sum(1,keepdims=True)
    for _ in range(3):
        acc = np.zeros_like(w)
        for k in range(3):
            np.add.at(acc, t[:, k], w[t[:, (k+1)%3]])
        w = .52*w + .48*acc/acc.sum(1,keepdims=True)
    require(np.isfinite(w).all() and np.allclose(w.sum(1),1), 'Invalid binding')
    return w


def build(src, out, tolerance):
    src, out = src.resolve(), out.resolve()
    require(src.is_file() and src.stat().st_size <= 65536, 'Missing recipe or size over 64 KiB')
    require(not out.exists() and not any(out.is_relative_to(ROOT/k) for k in ('astra','factory','.git','game','r12')), 'Choose a new output directory outside source trees')
    require(.1 <= tolerance <= 1, 'Tolerance must be 0.1–1 mm')
    with tempfile.TemporaryDirectory() as temp:
        data = Path(temp)/'input.json'
        subprocess.run(['node',str(ROOT/'astra/tools/export-core.mjs'),str(src),str(data)],check=True)
        model = json.loads(data.read_text())
    rig = rig_from(model['bones'])
    merged = fuse(model)
    glb = File(rig)
    report = {key:model[key] for key in ('recipe','bones','guides','anchors','muscles','support','warnings','audits')}
    if 'sculptReport' in model: report['sculptReport'] = model['sculptReport']
    report.update(weld=merged['report'], toleranceMm=tolerance, parts=[], visualApproved=False,
                  status='manual-review', joints=len(rig.names))
    for segment in merged['segments']:
        name = segment['name']
        obj, _, _, before = solid(segment)
        reduced = obj.simplify(tolerance/1000 if name=='skin' else .00016).to_mesh()
        p = np.asarray(reduced.vert_properties[:,:3],dtype=float)
        t = np.asarray(reduced.tri_verts,dtype=np.int64)
        _, _, _, after = solid(dict(name=name,positions=p,indices=t))
        delta = abs(after/before-1)
        require(len(p)<65536 and delta < .05, 'Index or volume budget exceeded for '+name)
        if name == 'skin':
            w = weights(p,t,rig,model['recipe']['anatomy']['height'])
        else:
            w = np.zeros((len(p),len(rig.names)))
            w[:,rig.names.index('head')] = 1
        glb.mesh(name,'Clay',p,t,weights=w)
        report['parts'].append(dict(name=name,vertices=len(p),triangles=len(t),volumeDelta=delta))
    report['triangles'] = sum(m['triangles'] for m in report['parts'])
    out.mkdir(parents=True,exist_ok=False)
    target=out/'anatomy.glb'
    glb.save(target)
    report.update(bytes=target.stat().st_size,sha256=hashlib.sha256(target.read_bytes()).hexdigest())
    (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False,allow_nan=False))
    (out/'recipe.json').write_text(json.dumps(model['recipe'],indent=2))
    print(json.dumps({key:report[key] for key in ('triangles','joints','bytes','warnings','parts')}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('recipe', type=Path)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--tolerance-mm',type=float,default=.38)
    args = parser.parse_args()
    build(args.recipe,args.out,args.tolerance_mm)
