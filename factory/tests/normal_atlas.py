"""Small deterministic R4/R5 production contracts on a planar fixture."""
from pathlib import Path
import sys
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from creatures.unique_atlas import position_map
from creatures.normal_atlas import source_normals,tangent_normal,bake_normal

p=np.array([[0.,0.,0.],[1.,0.,0.],[1.,1.,0.],[0.,1.,0.]])
faces=np.array([[0,1,2],[0,2,3]])
uv=p[:,:2]
size=64
_,valid,conflict=position_map(p,faces,uv,size)
assert valid.all() and not conflict.any()
_,_,overlap=position_map(np.vstack([p,p+[0,0,1]]),np.vstack([faces,faces+4]),np.vstack([uv,uv]),size)
assert overlap.all()
n=source_normals(p,np.arange(len(p)),faces)
np.testing.assert_allclose(n,np.tile([0,0,1.],(4,1)))
gradient=np.array([[.2,.3,0.]])
normal=np.array([[0.,0.,1.]])
du=np.array([[1.,0.,0.]])
dv=np.array([[0.,1.,0.]])
a=tangent_normal(gradient,normal,du,dv)
b=tangent_normal(gradient,normal,du,-dv)
np.testing.assert_allclose(a[0],np.array([-.2,-.3,1.])/np.linalg.norm([.2,.3,1.]))
np.testing.assert_allclose(a*np.array([1,-1,1]),b)
image,stats=bake_normal(p,faces,uv,n,size,valid,913)
second,again=bake_normal(p,faces,uv,n,size,valid,913)
np.testing.assert_array_equal(image,second)
assert stats==again and stats['normalCovered']==size*size and stats['normalDegenerateUV']==0
assert image.dtype==np.uint8 and image.shape==(size,size,3)
assert np.any(image!=[128,128,255])
print('R4/R5: deterministic raster, overlap rejection, mirrored tangent basis, exact normal coverage PASS')

# Noncoplanar asymmetric fixture: A6.1 angle weighting differs from area,
# and duplicate UV vertices preserve the source normal.
q=np.array([[0.,0.,0.],[2.,0.,0.],[0.,1.,0.],[0.,0.,.5]])
src=np.array([0,1,2,0,3,1])
ft=np.array([[0,1,2],[3,4,5]])
area=source_normals(q,src,ft)
weighted=source_normals(q,src,ft,'area_angle')
assert np.max(abs(area-weighted))>.01
np.testing.assert_allclose(weighted[0],weighted[3])
np.testing.assert_allclose(np.linalg.norm(weighted,axis=1),1)
print('A6.3 atlas normal weighting PASS')
