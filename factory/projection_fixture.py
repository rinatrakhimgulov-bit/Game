"""A8.2 original synthetic pigment fixture, not an AI artist or anatomy tool.
Generate aligned views from real surface intersections for numerical transfer tests.
"""
import numpy as np
from PIL import Image
from creatures.surface_paint import noise3
from projection import part,frame,project,raster_depth,DIRECTIONS

def color(q):
    x,y,z=q.T;seed=155
    b=noise3(q,8,seed);f=noise3(q,47,seed+21);grain=noise3(q,160,seed+22)
    w=np.column_stack([noise3(q,12,seed+k)-.5 for k in (3,7,9)])*.045
    marble=noise3(q+w,19,seed+37)
    veins=np.exp(-((marble-.5)/.027)**2)*(.15+.45*noise3(q,7,seed+4))
    base=np.array([.42,.43,.38])[None,:]+(.18*(b-.5)+.095*(f-.5)+.04*(grain-.5))[:,None]
    warm=np.exp(-((y-1.42)/.24)**2-(x/.29)**2-((z-.13)/.24)**2)
    base+=warm[:,None]*[.12,.025,-.028]
    rusty=np.clip((noise3(q+w,13,seed+52)-.46)*3,0,1)*(.35+.35*np.clip(abs(x)/.6,0,1))
    base=base*(1-rusty[:,None])+rusty[:,None]*np.array([.53,.30,.21]);base-=veins[:,None]*[.14,.11,.08]
    scar=np.zeros(len(q));rim=np.zeros(len(q))
    for xc,yc,slope,l in [(-.12,1.43,.5,.13),(.23,1.27,-.55,.09),(-.39,.91,.35,.12),(.25,.68,.44,.12)]:
        delta=x-xc-slope*(y-yc)-.006*np.sin((y-yc)*62)
        env=np.exp(-((y-yc)/l)**6)*np.clip((z+.07)/.15,0,1)
        scar=np.maximum(scar,np.exp(-(delta/.0035)**2)*env);rim=np.maximum(rim,np.exp(-(delta/.010)**2)*env)
    base=base*(1-.45*rim[:,None])+rim[:,None]*.45*np.array([.43,.20,.16])
    base=base*(1-.7*scar[:,None])+scar[:,None]*.7*np.array([.67,.43,.36])
    return np.uint8(np.clip(base,0,1)*255+.5)

def generate(model,name,folder,size):
    _,_,p,t,_,_,_=part(model,name)
    for v in DIRECTIONS:
        cam=frame(p,v,size);basis,mid,scale=cam
        depth=raster_depth(project(p,cam,size),t,size)
        mask=np.isfinite(depth);y,x=np.where(mask)
        q=np.column_stack([(x-(size-1)/2)/scale+mid[0],(y-(size-1)/2)/scale+mid[1],depth[mask]])@basis.T
        rgba=np.zeros((size,size,4),np.uint8);rgba[y,x,:3]=color(q);rgba[y,x,3]=255
        Image.fromarray(rgba).save(folder/(v+"_color.png"))
