"""Paint a short buzz cut in the original UVs using 3D anatomy as the mask."""
import argparse,json,struct
import numpy as np
from PIL import Image,ImageFilter
p=argparse.ArgumentParser();p.add_argument('glb');p.add_argument('albedo');args=p.parse_args()
data=open(args.glb,'rb').read();length=struct.unpack_from('<I',data,12)[0]
d=json.loads(data[20:20+length]);binary=memoryview(data)[28+length:]
mesh=d['meshes'][next(n['mesh'] for n in d['nodes'] if n.get('name')=='Body')]
prim=mesh['primitives'][0]
def acc(i):
 a=d['accessors'][i];b=d['bufferViews'][a['bufferView']];dtype=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']])
 n={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
 return np.ndarray((a['count'],n),dtype,buffer=binary,offset=b.get('byteOffset',0)+a.get('byteOffset',0),strides=(b.get('byteStride',n*dtype.itemsize),dtype.itemsize))
pos,uv,idx=acc(prim['attributes']['POSITION']),acc(prim['attributes']['TEXCOORD_0']),acc(prim['indices']).ravel().reshape(-1,3)
im=Image.open(args.albedo).convert('RGB');w,h=im.size
mask=np.zeros((h,w),np.float32)
def s(x):v=np.clip(x,0,1);return v*v*(3-2*v)
for face in idx:
 points=pos[face]
 if points[:,1].max()<1.68:continue
 st=uv[face]*np.array([w,h])-.5
 lo=np.maximum([0,0],np.ceil(st.min(axis=0)).astype(int))
 hi=np.minimum([w,h],np.floor(st.max(axis=0)).astype(int)+1)
 if (lo>=hi).any():continue
 xx,yy=np.meshgrid(np.arange(lo[0],hi[0]),np.arange(lo[1],hi[1]))
 origin=st[0];A=np.stack([st[1]-origin,st[2]-origin],axis=1)
 if abs(np.linalg.det(A))<1e-8:continue
 v=np.linalg.inv(A)@np.stack([xx-origin[0],yy-origin[1]]).reshape(2,-1)
 f,g=v.reshape(2,*xx.shape)
 result=points[0]+f[...,None]*(points[1]-points[0])+g[...,None]*(points[2]-points[0])
 vx,vy,vz=np.moveaxis(result,-1,0)
 line=1.694+.102*s((vz+.042)/.174)+.007*s((abs(vx)-.042)/.04)*s((vz-.005)/.11)
 # Keep the ears outside the haircut mask.
 amount=s((vy-line)/.012)*(1-s((abs(vx)-.073)/.018))*(f>=-1e-5)*(g>=-1e-5)*(f+g<=1.00001)
 patch=mask[lo[1]:hi[1],lo[0]:hi[0]];np.maximum(patch,amount,out=patch)
# Small padding at UV boundaries keeps the hairline from getting a bright seam.
mask=np.asarray(Image.fromarray(np.uint8(mask*255)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.6)),np.float32)/255
base=np.asarray(im,np.float32)
rng=np.random.default_rng(1284);grain=np.clip(rng.normal(0,7,(h,w)),-14,14)
shade=np.array([70,59,53],np.float32)[None,None,:]+grain[...,None]
mix=mask[...,None]*.72
res=np.clip(base*(1-mix)+shade*mix,0,255).astype(np.uint8)
Image.fromarray(res).save(args.albedo)
print('NEO_SCALP_MASK_PASS',int((mask>.5).sum()))
