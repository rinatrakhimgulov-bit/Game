"""S5.3. Reuse S5.2's checked rasterizer and tangent basis. Bake face
projection and anchored surface pigmentation into portable character PBR maps."""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from studio_spatial_material import Mesh, anchors, bake, noise3
from studio_material import srgb_to_linear, rgb

ASSETS=Path(__file__).resolve().parents[1]/'astra/assets'

def smooth(a,b,x):
    f=np.clip((x-a)/(b-a),0,1)
    return f*f*(3-2*f)


def layer(q,profile,height_only=False):
    s=profile[0]
    monster=s['family']=='rift_biped'
    joint=s['anchor']
    x,y,z=(q-joint).T
    broad=noise3(q,11,s['seed'])
    mid=noise3(q,48,s['seed']+7)
    pore=noise3(q,218,s['seed']+11)
    warp=q+(mid[:,None]-.5)*[.008,.003,.006]
    vein=np.clip(1-abs(noise3(warp,22,s['seed']+4)-.5)/.076,0,1)**2
    sinew=np.sin(q[:,0]*403+q[:,1]*113+q[:,2]*239+mid*8+broad*16)
    fiber=(.5+.5*sinew)**4
    h=(.32*(mid-.5)+.28*(pore-.5)+.22*vein+.18*fiber)*s['reliefMm']*.001
    if height_only:return h
    color=np.ones_like(q)
    rough=.59+.21*(mid-.5)+.21*(pore-.5)-.14*vein
    if monster:
        # Distances relative to the head joint, independent of atlas orientation.
        face=smooth(.207,.073,np.sqrt(x*x+y*y+(z-.065)**2))
        color[:]=rgb(s['skin'])
        color+=(rgb(s['bone'])-color)*face[:,None]
        color*=np.clip(.77+.68*(broad-.5)+.91*(mid-.5)+.5*(pore-.5),.09,1.56)[:,None]
        color*=1-vein[:,None]*[.34,.81,.76]
        worn=smooth(.53,.73,broad+.27*(pore-.5))*(1-face*.8)
        color*=1-worn[:,None]*[.23,.82,.78]
        color*=1-fiber[:,None]*[.13,.23,.22]
        rough-=.14*worn
        for zone in s['zones']:
            axis=np.array([abs(x),y,z]).T*1000
            d=np.linalg.norm((axis-zone['center'])/zone['radius'],axis=1)
            t=smooth(1.05,.51,d+.21*(mid-.5))*zone['opacity']
            color*=1-t[:,None]*np.array(zone['absorb'])
        for name,p in s['extremities'].items():
            dirt=smooth(.32,.08,np.linalg.norm(q-p,axis=1))
            color*=1-dirt[:,None]*[.52,.68,.67]
    else:
        color*=np.clip(.95+.22*(broad-.5)+.28*(mid-.5)+.28*(pore-.5),.46,1.36)[:,None]
        color*=1-vein[:,None]*[.06,.12,.08]
    return np.clip(color,0,1),np.clip(rough,.16,.87),np.zeros(len(q)),h,[]


def atlas_source(s,size):
    raw=Image.open(ASSETS/'textures'/(s['family']+'.webp')).convert('RGB')
    base=np.array(raw.resize((size,size),Image.Resampling.LANCZOS))
    if s.get('portrait'):
        face=srgb_to_linear(np.array(Image.open(ASSETS/'textures'/s['portrait']).convert('RGB'),float)/255)
    def paint(c,q,iy,ix):
        original=srgb_to_linear(base[iy,ix]/255.)
        if not s.get('portrait'):return original*c
        # The same projection and masks as src/content.js, now persisted in UV.
        x,y,z=q.T
        v=np.where(y>=1.7196,.424-(y-1.7196)*3.42,np.where(y>=1.649,.424+(1.7196-y)*3.48,.67+(1.649-y)*3.03))
        u=.5+3.915*x
        mask=smooth(.063,.117,z)*(1-smooth(.055,.078,abs(x)))*smooth(1.575,1.601,y)
        eye=1-smooth(.004,.012,abs(y-1.7196))
        mask*=1-.33*eye*(1-smooth(.009,.022,abs(abs(x)-.03)))
        coords=np.array([v*face.shape[0]-.5,u*face.shape[1]-.5])
        detail=np.column_stack([map_coordinates(channel,coords,order=1,mode='nearest') for channel in face.transpose(2,0,1)])
        return (original*[.54,.44,.37]*(1-mask[:,None])+detail*mask[:,None])*c
    return paint


def produce(profile,out,size):
    s=dict(profile)
    beast=s['family']=='rift_biped'
    path=ASSETS.parent/'concept/scavenger/model.glb' if beast else ASSETS/'characters'/(s['family']+'.glb')
    mesh=Mesh(path)
    node,a,t,_=mesh.part('Organic' if beast else 'Body')
    joints=anchors(mesh,node)
    s['anchor']=joints['head'][:3,3]
    s['extremities']={k:joints[k][:3,3] for k in ['hand_l','hand_r','foot_l','foot_r']}
    maps,_,stats=bake(a,t,[s],size,evaluator=layer,albedo=None if beast else atlas_source(s,size))
    out.mkdir(exist_ok=True,parents=True)
    for k,data in maps.items():
        if k=='metalnessMap':continue  # dielectric
        Image.fromarray(data).save(out/(s['family']+'_'+k+'.webp'),lossless=k!='map',quality=95,method=4)
    print(s['family'],stats,flush=True)
    return stats


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('recipe',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--size',type=int,choices=[512,1024,2048],default=2048)
    args=p.parse_args()
    profiles=json.loads(args.recipe.read_text())
    stats={s['family']:produce(s,args.out,args.size) for s in profiles}
    (args.out/'report.json').write_text(json.dumps(stats,indent=2)+'\n')
