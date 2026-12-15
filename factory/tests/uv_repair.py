"""R4.3 sparse UV repair regression, using the current production rasterizer.
Synthetic fixture only; not a model-quality or xatlas test.
"""
import json
from pathlib import Path
import sys
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from creatures.unique_atlas import position_map, repair_sparse_conflicts

def main():
    uv=np.array([[[(x+.06)/20,(y+.06)/20],[(x+.94)/20,(y+.06)/20],[(x+.06)/20,(y+.94)/20]] for y in range(20) for x in range(20)]).reshape(-1,2)
    p=np.column_stack([uv,np.repeat(np.arange(400)*.01,3)])
    faces=np.arange(len(p)).reshape(-1,3)
    src=np.arange(len(p))
    bad=uv.copy();bad[-3:]=bad[:3]
    found=set()
    _,_,before=position_map(p,faces,bad,512,found)
    assert before.any() and found=={0,399}
    result=repair_sparse_conflicts(p,src,faces,bad,512)
    assert result is not None
    rs,rf,ru,_,valid,after,ids=result
    np.testing.assert_array_equal(rs[rf],faces)
    assert not after.any() and valid.mean()>.2 and ids==[0,399] and ((ru>=0)&(ru<=1)).all()
    crowded=bad.copy(); crowded[-15:]=np.tile(bad[:3],(5,1))
    assert repair_sparse_conflicts(p,src,faces,crowded,512) is None
    print(json.dumps({'scope':'synthetic 400-face fixture','conflicting_pixels_before':int(before.sum()),'conflicting_pixels_after':int(after.sum()),'repaired_face_ids':ids,'source_triangle_indices_unchanged':True,'coverage_after':float(valid.mean()),'over_budget_rejected':True,'test':'PASS'}))
if __name__=='__main__':main()
