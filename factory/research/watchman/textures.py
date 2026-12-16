from pathlib import Path
import numpy as np
from PIL import Image,ImageFilter,ImageDraw
src=Image.open('assets/male.webp').convert('RGB')
w,h=src.size
yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
xx*=768/w;yy*=768/h
rgb=np.asarray(src,dtype=np.float32)/255
rng=np.random.default_rng(108)
def ell(x,y,rx,ry,p=2):
    return np.exp(-(((xx-x)/rx)**2+((yy-y)/ry)**2)**(p/2))
def smooth(x):
    s=np.clip(x,0,1)
    return s*s*(3-2*s)
face=ell(680,398,110,229)
beard=smooth((ell(728,399,27,64)+.25*ell(702,400,18,80)-.13)*1.25)
protect=ell(696,398,13,28)
beard*=1-.97*protect
# Low-contrast short stubble, limited to chin and lateral lower-face islands.
stipple=np.clip(rng.normal(.31,.18,(h,w)),0,.78)
warm=np.dstack([.69-.16*stipple,.73-.17*stipple,.74-.12*stipple])
skin=rgb*(1-beard[...,None]*(1-warm))
# One subtle healed mark; this is authored in the existing UVs, not an image pasted onto the screen.
def segment(x,y,x1,y1,x2,y2):
    k=np.clip(((x-x1)*(x2-x1)+(y-y1)*(y2-y1))/((x2-x1)**2+(y2-y1)**2),0,1)
    return np.hypot(x-(x1+k*(x2-x1)),y-(y1+k*(y2-y1)))
scar=segment(xx,yy,663,353,681,363)
shade=np.exp(-(scar/1.05)**2)*.11
hi=np.exp(-(segment(xx,yy,662,354.1,680.2,364.0)/.9)**2)*.07
skin=np.clip(skin*(1-shade[...,None])+hi[...,None]*np.array([.8,.45,.32]),0,1)
Path('made').mkdir(exist_ok=True)
Image.fromarray(np.uint8(skin*255)).save('made/hero-skin.png')
grain=rng.normal(0,.12,(h,w)).astype(np.float32)
soft=np.asarray(Image.fromarray(np.uint8(np.clip(grain+.5,0,1)*255)).filter(ImageFilter.GaussianBlur(.52)),dtype=float)/255-.5
height=.3*soft*face + .030*np.exp(-(scar/1.0)**2)
dy,dx=np.gradient(height)
vec=np.stack([-dx*2.7,dy*2.7,np.ones_like(dx)],axis=-1)
vec/=np.linalg.norm(vec,axis=-1)[...,None]
Image.fromarray(np.uint8(np.clip((vec*.5+.5)*255,0,255))).save('made/hero-normal.png')
zone=ell(674,401,42,70)
rough=np.clip(.54+.14*beard-.09*zone+soft*.25,.3,.85)
Image.fromarray(np.uint8(np.tile((rough*255)[...,None],(1,1,3)))).save('made/hero-roughness.png')

for filename in ('eyes','lashes'):
    Image.open('assets/'+filename+'.webp').save('made/'+filename+'.png')
