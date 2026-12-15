"""Independent UV pixel ownership gate, using fixed-point top-left rasterization.
Input UV triangles: shape (N,3,2), normalized to [0,1]. No geometry changes.
This tests texel centers, not continuous subpixel overlap or island padding.
"""
import argparse
import json
from pathlib import Path
import numpy as np

SUBPIXEL = 256

def cross(a, b, x, y):
    return (b[0]-a[0])*(y-a[1]) - (b[1]-a[1])*(x-a[0])

def inclusive(a,b):
    dy, dx = b[1]-a[1], b[0]-a[0]
    return dy > 0 or (dy == 0 and dx < 0)

def check(triangles, resolution=2048):
    t = np.asarray(triangles, dtype=np.float64)
    if t.ndim != 3 or t.shape[1:] != (3,2) or not len(t):
        raise ValueError('Expected nonempty UV triangles with shape (N,3,2)')
    if not isinstance(resolution,int) or not 1 <= resolution <= 4096:
        raise ValueError('resolution must be an integer in [1,4096]')
    owners = np.zeros((resolution,resolution), dtype=np.int32)
    conflict = np.zeros_like(owners, dtype=bool)
    invalid, degenerate, empty, colliding_faces = [], [], [], set()
    for i, uv in enumerate(t):
        if not np.isfinite(uv).all() or (uv < 0).any() or (uv > 1).any():
            invalid.append(i); continue
        p = np.rint(uv * resolution * SUBPIXEL).astype(np.int64)
        a,b,c = p
        area = cross(a,b,*c)
        if area == 0:
            degenerate.append(i); continue
        if area < 0:
            b,c = c,b
        lo = np.maximum(0, np.ceil((p.min(axis=0)-SUBPIXEL/2)/SUBPIXEL).astype(int))
        hi = np.minimum(resolution-1,np.floor((p.max(axis=0)-SUBPIXEL/2)/SUBPIXEL).astype(int))
        x0,y0 = lo; x1,y1 = hi
        if x1 < x0 or y1 < y0:
            empty.append(i); continue
        x = np.arange(x0,x1+1,dtype=np.int64)[None,:]*SUBPIXEL + SUBPIXEL//2
        covered = False
        for ystart in range(y0,y1+1,64):
            yend = min(ystart+64,y1+1)
            y = np.arange(ystart,yend,dtype=np.int64)[:,None]*SUBPIXEL + SUBPIXEL//2
            mask = np.ones((len(y),x.size),dtype=bool)
            for v,w in ((a,b),(b,c),(c,a)):
                e = cross(v,w,x,y)
                mask &= (e >= 0) if inclusive(v,w) else (e > 0)
            if not mask.any(): continue
            covered = True
            dest = owners[ystart:yend,x0:x1+1]
            overlap = mask & (dest != 0)
            if overlap.any():
                conflict[ystart:yend,x0:x1+1] |= overlap
                colliding_faces.add(i)
                colliding_faces.update(int(v)-1 for v in np.unique(dest[overlap]))
            dest[mask & (dest == 0)] = i+1
        if not covered: empty.append(i)
    report = dict(resolution=resolution, triangles=len(t), covered_pixels=int(np.count_nonzero(owners)), conflict_pixels=int(conflict.sum()), colliding_faces=sorted(colliding_faces), invalid_faces=invalid, degenerate_faces=degenerate, uncovered_faces=empty)
    report['passed'] = not (report['conflict_pixels'] or invalid or degenerate or empty)
    return report, conflict

def select(candidates, resolution=2048):
    """Select most covered passing candidate, ties preserve supplied order; fail closed."""
    reports = []
    for name, triangles in candidates:
        report, _ = check(triangles, resolution)
        reports.append(dict(name=name, **report))
    valid = [r for r in reports if r['passed']]
    return {'selected': max(valid,key=lambda r:r['covered_pixels'])['name'] if valid else None,'candidates':reports}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('input',type=Path,help='NPY (N,3,2) array of UV triangles')
    p.add_argument('--resolution',type=int,default=2048)
    p.add_argument('--report',type=Path)
    p.add_argument('--mask',type=Path,help='Optional conflict mask PNG (requires Pillow)')
    args=p.parse_args()
    report,mask=check(np.load(args.input,allow_pickle=False),args.resolution)
    result=json.dumps(report,indent=2)
    print(result)
    if args.report: args.report.write_text(result+'\n',encoding='utf8')
    if args.mask:
        from PIL import Image
        Image.fromarray((mask[::-1]*255).astype(np.uint8)).save(args.mask)
    return 0 if report['passed'] else 2
if __name__=='__main__':
    raise SystemExit(main())
