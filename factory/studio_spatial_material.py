"""S5.2: bind-space layered PBR bake on checked existing native UVs.
Outputs staging only. No geometry edits, no runtime dependency, no external art.
"""
import argparse, copy, json, re
from pathlib import Path
import numpy as np
from scipy.ndimage import distance_transform_edt
from PIL import Image
from compile_asset import Mesh, File, ensure, load, write, digest
from studio_material import PROFILES, rgb, q8, linear_to_srgb, unit, bounded
from creatures.surface_paint import noise3


def anchors(mesh, node):
    if 'skin' not in node: return {}
    skin=mesh.doc['skins'][node['skin']]
    inv=mesh.get(skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
    bind=np.linalg.inv(inv.astype(float))
    names=[mesh.doc['nodes'][i]['name'] for i in skin['joints']]
    ensure(len(set(names))==len(names),'Duplicate joint names')
    return dict(zip(names,bind))


def vector(v,lo,hi):
    v=np.asarray(v,float)
    ensure(v.shape==(3,) and np.isfinite(v).all() and (v>=lo).all() and (v<=hi).all(),'Invalid vector')
    return v


def compile_layers(recipe, joints):
    layers=recipe.get('layers',[]);ensure(len(layers)<=12,'Maximum 12 layers')
    out=[]
    for i,raw in enumerate([recipe['base'],*layers]):
        profile=raw['profile'];ensure(profile in PROFILES,'Unknown profile')
        c,r,m,h=PROFILES[profile]
        spec=dict(profile=profile,color=rgb(raw.get('color',c)),rough=bounded(raw.get('roughness',r),.04,1),
                  metal=bounded(raw.get('metalness',m),0,1),relief=bounded(raw.get('reliefMm',h),0,1)/1000,
                  offset=bounded(raw.get('heightOffsetMm',0),-1,1)/1000,
                  scale=bounded(raw.get('scaleMm',25),2,500)/1000,
                  seed=int(recipe.get('seed',0))+i*97)
        mask=raw.get('mask',{'kind':'uniform'})
        if i==0:ensure(mask.get('kind','uniform')=='uniform' and mask.get('opacity',1)==1,'Opaque base required')
        kind=mask.get('kind','uniform');ensure(kind in ('uniform','noise','ellipsoid'),'Unknown mask')
        spec.update(kind=kind,opacity=bounded(mask.get('opacity',1),0,1))
        if kind=='noise':
            spec.update(maskScale=bounded(mask.get('scaleMm',60),3,2000)/1000,
                        threshold=bounded(mask.get('threshold',.5),0,1),soft=bounded(mask.get('softness',.15),.01,.5))
        if kind=='ellipsoid':
            spec['radii']=vector(mask['radiiMm'],1,2000)/1000
            offset=vector(mask.get('offsetMm',[0,0,0]),-3000,3000)/1000
            joint=mask.get('joint')
            if joint is not None:
                ensure(joint in joints,'Unknown anchor joint: '+joint)
                ensure('centerMm' not in mask,'Choose anchor or absolute center')
                spec['center']=(joints[joint]@np.r_[offset,1])[:3]
                spec['orientation']=joints[joint][:3,:3]
                ensure(np.allclose(spec['orientation'].T@spec['orientation'],np.eye(3),atol=1e-5),'Scaled bind transforms unsupported')
            else:
                spec['center']=vector(mask['centerMm'],-3000,3000)/1000+offset
                spec['orientation']=np.eye(3)
            spec['joint']=joint
        out.append(spec)
    return out


def smooth(x):
    x=np.clip(x,0,1);return x*x*(3-2*x)


def opacity(q,s):
    if s['kind']=='uniform':return np.full(len(q),s['opacity'])
    if s['kind']=='noise':
        n=noise3(q,1/s['maskScale'],s['seed']+41)
        return s['opacity']*smooth((n-s['threshold'])/s['soft']+.5)
    d=np.linalg.norm(((q-s['center'])@s['orientation'])/s['radii'],axis=1)
    return s['opacity']*smooth(1-d)


def field(q,s,height_only=False):
    """Position, not UV, drives every sample. Relief height in meters."""
    f=1/s['scale'];seed=s['seed'];kind=s['profile']
    n=noise3(q,f,seed+1);fine=noise3(q,f*4,seed+2)
    h=.5*(n-.5)+.22*(fine-.5);v=.82+.22*n+.10*fine;tint=1.
    if kind=='skin':
        pore=np.maximum(0,.35-fine);h=.24*(n-.5)-.9*pore
        veins=np.exp(-((n-.5)/.045)**2)
        v=.9+.1*n+.08*fine;tint=np.stack([1-.04*veins,1-.16*veins,1-.09*veins],1)
    elif kind=='chitin':
        plate=np.tanh(2.4*(np.cos(2*np.pi*f*q[:,1]+2*n)+np.cos(2*np.pi*f*q[:,0]+2*fine)))
        h=.4*plate+.2*(fine-.5);v=.83+.11*plate+.12*n
    elif kind=='fabric':
        # Object-space fibres; for directional woven UV material use S5.1.
        wave=np.cos(2*np.pi*f*q[:,0])*np.cos(2*np.pi*f*q[:,1])*np.cos(2*np.pi*f*q[:,2])
        h=.55*wave+.15*(fine-.5);v=.85+.12*wave+.1*n
    elif kind=='steel':
        scratch=np.exp(-(np.sin(2*np.pi*f*q[:,1]+.5*n)/.10)**2)*fine
        h=.16*(fine-.5)-.7*scratch;v=.96-.15*scratch
    elif kind=='rust':
        h=.55*(n-.5)-.85*np.maximum(0,.4-fine);v=.72+.32*n+.1*fine
    elif kind=='scar':
        h=.25*(fine-.5);v=.89+.15*n
    elif kind=='oil':
        h=.1*(n-.5);v=.85+.15*n
    h=h*s['relief']+s['offset']
    if height_only:return h
    return np.clip(s['color'][None,:]*v[:,None]*tint,0,1),np.clip(s['rough']+.12*(n-.5)+.05*(fine-.5),.04,1),np.full(len(q),s['metal']),h


def evaluate(q,layers,height_only=False):
    if height_only:
        h=field(q,layers[0],True)
        for s in layers[1:]:
            a=opacity(q,s);h=h*(1-a)+field(q,s,True)*a
        return h
    b,r,m,h=field(q,layers[0]);masks=[]
    for s in layers[1:]:
        a=opacity(q,s);bb,rr,mm,hh=field(q,s)
        b=b*(1-a[:,None])+bb*a[:,None];r=r*(1-a)+rr*a;m=m*(1-a)+mm*a;h=h*(1-a)+hh*a
        masks.append(a)
    return b,r,m,h,masks


def tangent_frame(n,du,dv):
    n=unit(n);t=unit(du-n*np.sum(du*n,axis=1,keepdims=True));b=np.cross(n,t)
    b*=np.where(np.sum(b*dv,axis=1,keepdims=True)<0,-1.,1.)
    ensure((np.linalg.norm(t,axis=1)>.999).all() and (np.linalg.norm(b,axis=1)>.999).all(),'Invalid tangent frame')
    return t,b


def bake(a,faces,layers,size,*,evaluator=evaluate,albedo=None):
    p=a['POSITION'].astype(float);norm=a['NORMAL'].astype(float);uv=a['TEXCOORD_0'].astype(float)
    ensure((uv>=0).all() and (uv<=1).all(),'UV outside unit square')
    ensure(np.isfinite(norm).all() and (np.linalg.norm(norm,axis=1)>.5).all(),'Invalid normals')
    pos=np.full((size,size,3),np.nan,np.float32);tangent=np.zeros_like(pos);bitangent=np.zeros_like(pos)
    conflicts=np.zeros((size,size),bool);degenerate=0;covered_faces=0
    for tri in faces:
        u=uv[tri]*size-.5;d,e=u[1]-u[0],u[2]-u[0];det=d[0]*e[1]-d[1]*e[0]
        if abs(det)<1e-10:degenerate+=1;continue
        lo=np.maximum(0,np.ceil(u.min(0)).astype(int));hi=np.minimum(size-1,np.floor(u.max(0)).astype(int))
        if np.any(hi<lo):continue
        x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1))
        dx=x-u[0,0];dy=y-u[0,1];s=(dx*e[1]-dy*e[0])/det;v=(d[0]*dy-d[1]*dx)/det
        inside=(s>=-1e-8)&(v>=-1e-8)&(s+v<=1+1e-8)
        if not inside.any():continue
        covered_faces+=1;yy,xx=y[inside],x[inside];s=s[inside,None];v=v[inside,None]
        ep,fp=p[tri[1]]-p[tri[0]],p[tri[2]]-p[tri[0]]
        q=p[tri[0]]+s*ep+v*fp
        old=pos[yy,xx];conflicts[yy,xx]|=np.isfinite(old[:,0])&(np.linalg.norm(old-q,axis=1)>0.0002)
        n=norm[tri[0]]+s*(norm[tri[1]]-norm[tri[0]])+v*(norm[tri[2]]-norm[tri[0]])
        t,b=tangent_frame(n,(e[1]*ep-d[1]*fp)/det,(-e[0]*ep+d[0]*fp)/det)
        pos[yy,xx]=q;tangent[yy,xx]=t;bitangent[yy,xx]=b
    valid=np.isfinite(pos[:,:,0]);count=int(valid.sum());overlap=int(conflicts.sum())
    ensure(degenerate==0,f'Degenerate UV faces: {degenerate}')
    ensure(overlap==0,f'Overlapping UV samples: {overlap}')
    ensure(count>size*size*.20,'Insufficient atlas coverage')
    maps={k:np.zeros((size,size,3),np.uint8) for k in ('map','normalMap','roughnessMap','metalnessMap')}
    maps['normalMap'][:]=[128,128,255];maps['roughnessMap'][:]=255
    masks=np.zeros((size,size,3),np.uint8);sum_mask=np.zeros(len(layers)-1);max_mask=np.zeros_like(sum_mask)
    yy,xx=np.where(valid);max_angle=0.;height_min=np.inf;height_max=-np.inf;max_length=0.
    eps=.0001
    for start in range(0,count,32768):
        y,x=yy[start:start+32768],xx[start:start+32768];q=pos[y,x].astype(float);t=tangent[y,x].astype(float);b=bitangent[y,x].astype(float)
        c,r,m,h,alpha=evaluator(q,layers)
        if albedo is not None: c=albedo(c,q,y,x)
        du=(evaluator(q+t*eps,layers,True)-evaluator(q-t*eps,layers,True))/(2*eps)
        dv=(evaluator(q+b*eps,layers,True)-evaluator(q-b*eps,layers,True))/(2*eps)
        n=unit(np.stack([-du,-dv,np.ones_like(du)],1))
        ensure(np.isfinite(n).all() and (n[:,2]>0).all(),'Invalid normal')
        max_angle=max(max_angle,float(np.degrees(np.arccos(np.clip(n[:,2],0,1))).max()))
        max_length=max(max_length,float(np.max(abs(np.linalg.norm(n,axis=1)-1))))
        height_min=min(height_min,float(h.min()));height_max=max(height_max,float(h.max()))
        maps['map'][y,x]=q8(linear_to_srgb(c));maps['normalMap'][y,x]=q8(n*.5+.5)
        maps['roughnessMap'][y,x]=q8(r[:,None]);maps['metalnessMap'][y,x]=q8(m[:,None])
        for i,k in enumerate(alpha):
            sum_mask[i]+=k.sum();max_mask[i]=max(max_mask[i],k.max())
            if i<3:masks[y,x,i]=q8(k)
    # Extend nearest texels into a bounded rim. Not a guarantee at all mip levels.
    dist,indices=distance_transform_edt(~valid,return_indices=True);rim=(~valid)&(dist<=6)
    for arr in maps.values():arr[rim]=arr[indices[0][rim],indices[1][rim]]
    stats=dict(size=size,coverage=count/(size*size),covered=count,overlappingSamples=overlap,
               degenerateUVFaces=degenerate,facesWithTexelCenter=covered_faces,triangles=len(faces),paddingTexels=int(rim.sum()),
               maxNormalAngleDeg=max_angle,normalLengthError=max_length,heightRangeMm=[height_min*1000,height_max*1000],
               masks=[dict(profile=s['profile'],joint=s.get('joint'),meanOpacity=float(mean/count),maxOpacity=float(mx),
                           centerMm=(s['center']*1000).tolist() if 'center' in s else None) for s,mean,mx in zip(layers[1:],sum_mask,max_mask)])
    ensure(max_angle<85,'Excessive microrelief')
    for s,mx in zip(layers[1:],max_mask):ensure(s['opacity']==0 or mx>0,'Layer does not reach surface')
    return maps,masks,stats


def stage(mesh,part,alias,out):
    node,a,t,mat=mesh.part(part);f=File();f.doc=copy.deepcopy(mesh.doc);f.binary=bytearray(mesh.data)
    ensure(sum(x.get('mesh')==node['mesh'] for x in mesh.doc['nodes'])==1,'Shared mesh unsupported')
    prim=f.doc['meshes'][node['mesh']]['primitives'][0]
    ensure('targets' not in prim,'Morph-bearing primitive requires separate validation')
    new={'name':alias,'pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'roughnessFactor':1,'metallicFactor':1}}
    ensure(mat.get('alphaMode','OPAQUE')=='OPAQUE','Transparent/cutout material unsupported')
    if mat.get('doubleSided'):new['doubleSided']=True
    prim['material']=len(f.doc['materials']);f.doc['materials'].append(new)
    prim['attributes'].pop('COLOR_0',None)
    f.save((out/'model.glb').resolve())
    actual=Mesh(out/'model.glb');_,aa,tt,mm=actual.part(part)
    ensure(actual.data==mesh.data and actual.doc.get('skins')==mesh.doc.get('skins') and actual.doc['nodes']==mesh.doc['nodes'],'Source binary or rig changed')
    np.testing.assert_array_equal(t,tt)
    for k in aa:np.testing.assert_array_equal(a[k],aa[k])
    ensure(mm['name']==alias,'Wrong material')
    return dict(part=part,vertices=len(a['POSITION']),triangles=len(t),modelSha256=digest(out/'model.glb'),vertexTintDetached='COLOR_0' in a)


def run(recipe,out):
    out=Path(out).resolve();ensure(not out.exists() or not any(out.iterdir()),'Output must be empty');out.mkdir(parents=True,exist_ok=True)
    alias=recipe['id'];ensure(re.fullmatch(r'[a-z][a-z0-9_]{0,47}',alias),'Invalid ID')
    size=int(recipe.get('size',1024));ensure(size in (256,512,1024,2048),'Resolution unsupported')
    seed=int(recipe.get('seed',0));ensure(0<=seed<2**31-2000,'Seed out of range')
    source=Path(recipe['target']['source']).resolve();part=recipe['target']['part'];ensure(source.is_file() and source.stat().st_size<=128*1024**2,'Native GLB required')
    mesh=Mesh(source);node,a,t,_=mesh.part(part);ensure('TEXCOORD_0' in a and 'NORMAL' in a,'UV and normal required')
    layers=compile_layers(recipe,anchors(mesh,node));maps,masks,stats=bake(a,t,layers,size)
    info=stage(mesh,part,alias,out);info['sourceSha256']=digest(source)
    surface={'tile':False};files={}
    for slot,arr in maps.items():
        leaf=alias+'_'+slot.lower()+'.webp';path=out/leaf
        Image.fromarray(arr).save(path,'WEBP',lossless=True,method=4)
        with Image.open(path) as im:np.testing.assert_array_equal(np.asarray(im.convert('RGB')),arr)
        rel='assets/textures/'+leaf;surface[slot]=rel;files[rel]=dict(file=leaf,sha256=digest(path),bytes=path.stat().st_size)
    Image.fromarray(masks).save(out/'diagnostic_layer_masks.png')
    write(out/'recipe.json',recipe);write(out/'surface_patch.json',dict(surfaces={alias:surface},files=files))
    report=dict(id=alias,status='staged_not_installed',stats=stats,model=info,files=files,textureBytes=sum(x['bytes'] for x in files.values()),
                limitations=['Existing UV only; overlap test at texel centers with 0.2 mm spatial tolerance, not continuous triangle proof','No automatic seam/mipmap guarantee','No artistic approval','No external materials imported'])
    write(out/'report.json',report);return report

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('recipe',type=Path);ap.add_argument('--out',required=True,type=Path)
    a=ap.parse_args();print(json.dumps(run(load(a.recipe),a.out),ensure_ascii=False))
