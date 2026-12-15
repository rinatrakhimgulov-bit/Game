"""Create independently removable weighted modules using Creature Factory sweeps."""
import argparse
import json
import re
import sys
from pathlib import Path
import numpy as np
from compile_asset import File, Mesh, ensure
from creatures.anatomy import Rig
from creatures.geometry import Parts, unwrap, topology
from creatures.garments import panel
from creatures.surface_garments import shell, normals
from studio_material import rgb
from scipy.spatial import cKDTree


def cowl(parts,name,item):
    """Pleated over-hood with independent scalloped side drops. Dimensions in mm."""
    r=parts.rig
    anchor=r.j[item['joint']]
    width,height,depth=np.array(item['drape'],float)*.001
    ensure(0<min(width,height,depth) and max(width,height,depth)<.6,'Drape dimensions')
    def cover(u,v):
        t=(v-.5)*4.7
        side=np.clip(abs(t)-1.48,0,1)
        theta=np.clip(t,-1.48,1.48)
        fringe=(.024*np.sin(31*t)+.012*np.cos(57*t)+.009*np.sin(121*t))*(.36+.64*side)
        tail=side*(.29+.065*np.sin(18*u+t)+.021*np.sin(65*u))
        fold=.007*np.sin(14*t+1.6*u)+.003*np.cos(27*t-4*u)+side*.012*np.sin(30*u)
        x=np.sin(theta)*(width+fold-.044*u+.015*side)
        y=.012+(height+fold-.077*u*u)*np.cos(theta)-tail-.021*np.cos(t)*np.exp(-u*16)
        z=depth-.33*u+fringe*(1-u)**7-.034*side-.025*tail
        return anchor+[x,y,z]
    p,t=panel(cover,21,80)
    w=np.zeros((len(p),len(r.names)))
    neck=np.repeat(np.linspace(0,1,22)**2,81)*.66
    w[:,r.names.index('neck')]=neck
    w[:,r.names.index(item['joint'])]=1-neck
    parts.add(name,name,*shell(p,t,w,normals(p,t),0,thick=.002))


def waist_radius(body,y,theta,reach=.16):
    """Distance from the body axis to the surface at height y toward angle theta (x=sin, z=cos)."""
    # Torso only: arms hang beside the hips and would inflate the radius.
    sl=body[(abs(body[:,1]-y)<.03)&(abs(body[:,0])<.25)]
    ensure(len(sl)>0,'No body surface near waist slice')
    centre=(sl[:,0].mean(),sl[:,2].mean())
    d=sl[:,[0,2]]-centre
    ang=np.arctan2(d[:,0],d[:,1])
    near=abs((ang-theta+np.pi)%(2*np.pi)-np.pi)<reach
    return centre,(np.linalg.norm(d[near],axis=1).max() if near.any() else np.linalg.norm(d,axis=1).mean())


def rags(parts,name,item,body):
    """Layered hanging cloth strips with torn, tapering hems. Dimensions in mm."""
    spec=item['rags']
    rng=np.random.default_rng(spec.get('seed',7))
    y0=spec['y']*.001
    count=spec['count']
    for k in range(count):
        theta=2*np.pi*(k+rng.uniform(-.35,.35))/count
        if abs(np.sin(theta))>.97 and spec.get('keep_sides',True) is False: continue
        layer=k%3
        centre,r0=waist_radius(body,y0,theta)
        length=rng.uniform(*spec['drop'])*.001*(1-.18*layer)
        width=rng.uniform(*spec['width'])*.001
        lean=rng.uniform(-.2,.2)
        sway=rng.uniform(0,6.28)
        tatter=rng.uniform(.25,.7)
        def strip(u,v,theta=theta,r0=r0,length=length,width=width,lean=lean,sway=sway,tatter=tatter,layer=layer,centre=centre):
            # u runs down the strip, v across it.
            hem=1-tatter*abs(np.sin(5*v+sway))*u**3 if u>.8 else 1
            drop=u*length*hem
            across=(v-.5)*width*(1-.5*u)
            r=r0+.012+.008*layer+.05*u**1.6+.012*np.sin(9*u+sway)*u
            th=theta+across/max(r,.05)+lean*u*.3
            y=y0-drop+.004*np.sin(13*u+sway+4*v)*u
            return np.array([centre[0]+r*np.sin(th),y,centre[1]+r*np.cos(th)])
        p,t=panel(strip,14,5)
        w=np.zeros((len(p),len(parts.rig.names)))
        w[:,parts.rig.names.index(item['joint'])]=1
        parts.add(name,name,*shell(p,t,w,normals(p,t),0,thick=.0016))
    # Rope belt: a closed loop around the waist with two hanging cords.
    rope=spec.get('rope')
    if rope:
        ry=rope['y']*.001
        angles=np.linspace(0,2*np.pi,48,endpoint=False)
        pts=[]
        for th in angles:
            c,r=waist_radius(body,ry,th)
            pts.append([c[0]+(r+.016)*np.sin(th),ry+.006*np.sin(3*th),c[1]+(r+.016)*np.cos(th)])
        pts=np.array(pts+[list(np.array(pts[0])*.9999+np.array(pts[1])*.0001)])
        parts.curve(name,name,item['joint'],pts,np.full(len(pts),rope['radius']*.001),sides=8,flat=1,ridge=.12)

def create(folder, recipe=None, output=None):
    spec=json.loads((recipe or folder/'modules.json').read_text())
    rig=Rig(json.loads((folder/'source.json').read_text()))
    src=Mesh(folder/'model.glb')
    _,attr,_,_=src.part('Organic')
    tree=cKDTree(attr['POSITION'])
    parts=Parts(rig)
    rigid={}  # per module: one flag per vertex, True keeps the joint weight
    for name,item in spec.items():
        ensure(re.fullmatch('[A-Za-z][A-Za-z0-9_]{1,39}',name),'Module name')
        if 'drape' in item:
            cowl(parts,name,item)
            continue
        if 'rags' in item:
            rags(parts,name,item,attr['POSITION'])
            continue
        for line in item['paths']:
            joint=line.get('joint',item['joint'])
            ensure(joint in rig.names,'Missing joint '+joint)
            points=np.array(line['path'],float)*.001
            ensure(points.ndim==2 and points.shape[1]==4 and np.isfinite(points).all()
                   and np.all(points[:,3]>0) and np.max(np.abs(points))<.8,'Expected mm path')
            sides=line.get('sides',9)
            ensure(5<=sides<=20,'Section count')
            for side in ([1,-1] if line.get('mirror',True) else [1]):
                bone=joint.replace('_l','_r') if side==-1 else joint
                centers=rig.j[bone]+points[:,:3]*[side,1,1]
                parts.curve(name,name,bone,centers,points[:,3],sides=sides,
                            flat=line.get('flat',1),ridge=line.get('ridge',.04))
                added=len(parts.groups[name][-1][0])
                rigid.setdefault(name,[]).extend([bool(line.get('rigid'))]*added)
    out=File(rig)
    for name,item in spec.items():
        p,t,w=parts.mesh(name)
        topo=topology(p,t)
        ensure(not topo['boundary'] and not topo['nonManifold'],name)
        if item.get('transfer'):
            distance,idx=tree.query(p,k=4)
            weights=attr['WEIGHTS_0'][idx].astype(float)
            weights/=np.maximum(1e-10,weights.sum(2,keepdims=True))
            blend=1/(.001+distance)**2
            weights*= (blend/blend.sum(1,keepdims=True))[:,:,None]
            fixed=np.array(rigid.get(name,[False]*len(p)),bool);own=w[fixed].copy()
            w.fill(0)
            np.add.at(w,(np.arange(len(p))[:,None,None],attr['JOINTS_0'][idx]),weights)
            w[fixed]=own
        src,faces,uv=unwrap(p,t)
        colors=(.82+.13*np.cos(p[:,0]*311+p[:,1]*192)+.05*np.sin(p[:,2]*420))[:,None]*np.ones((1,3))
        if 'drape' in item:
            folds=.65+.22*np.cos(96*p[:,0]+p[:,2]*19)+.13*np.sin(72*p[:,1]-p[:,2]*51)
            colors*=folds[:,None]
        out.mesh(name,name,p,faces,source=src,uv=uv,weights=w,colors=colors,rough=item['rough'])
        material=out.doc['materials'][-1]
        material['pbrMetallicRoughness']['baseColorFactor']=[*rgb(item['color']),1.]
        if 'glow' in item:material['emissiveFactor']=rgb(item['glow']).tolist()
        print(name,len(t),topo)
    out.save(output or folder/'anatomy.glb')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--recipe',type=Path,help='Optional module recipe; defaults to folder/modules.json')
    parser.add_argument('--output',type=Path,help='Separate generated GLB; defaults to folder/anatomy.glb')
    args=parser.parse_args()
    create(args.folder.resolve(),args.recipe.resolve() if args.recipe else None,args.output.resolve() if args.output else None)
