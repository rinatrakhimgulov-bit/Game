"""Create independently removable weighted modules using Creature Factory sweeps."""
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


def create(folder):
    spec=json.loads((folder/'modules.json').read_text())
    rig=Rig(json.loads((folder/'source.json').read_text()))
    src=Mesh(folder/'model.glb')
    _,attr,_,_=src.part('Organic')
    tree=cKDTree(attr['POSITION'])
    parts=Parts(rig)
    for name,item in spec.items():
        ensure(re.fullmatch('[A-Za-z][A-Za-z0-9_]{1,39}',name),'Module name')
        if 'drape' in item:
            cowl(parts,name,item)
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
            w.fill(0)
            np.add.at(w,(np.arange(len(p))[:,None,None],attr['JOINTS_0'][idx]),weights)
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
    out.save(folder/'anatomy.glb')


if __name__=='__main__':
    create(Path(sys.argv[1]).resolve())
