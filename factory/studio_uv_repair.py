"""Conservative native UV repair: isolate sampled conflicting faces in unused space.
Research/staging only. No geometric or skin edits. No rescaling existing islands.
"""
import argparse,copy,json
from pathlib import Path
import numpy as np
from compile_asset import Mesh,File,ensure,write,digest


def inspect(p,t,uv,size,tolerance=.0002):
    ensure(size in (256,512,1024,2048),'Unsupported inspection resolution')
    ensure(np.isfinite(uv).all() and (uv>=0).all() and (uv<=1).all(),'Invalid UV')
    pos=np.full((size,size,3),np.nan,np.float32);owners=np.full((size,size),-1,np.int32)
    bad=np.zeros((size,size),bool);pairs=set();maxgap=0.;degenerate=0
    for i,tri in enumerate(t):
        u=uv[tri].astype(float)*size-.5;d,e=u[1]-u[0],u[2]-u[0];det=d[0]*e[1]-d[1]*e[0]
        if abs(det)<1e-10:degenerate+=1;continue
        lo=np.maximum(0,np.ceil(u.min(0)).astype(int));hi=np.minimum(size-1,np.floor(u.max(0)).astype(int))
        if np.any(hi<lo):continue
        x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1));dx=x-u[0,0];dy=y-u[0,1]
        s=(dx*e[1]-dy*e[0])/det;v=(d[0]*dy-d[1]*dx)/det
        mask=(s>=-1e-8)&(v>=-1e-8)&(s+v<=1+1e-8)
        if not mask.any():continue
        yy,xx=y[mask],x[mask];s=s[mask,None];v=v[mask,None]
        q=p[tri[0]]+s*(p[tri[1]]-p[tri[0]])+v*(p[tri[2]]-p[tri[0]])
        old=pos[yy,xx];gap=np.linalg.norm(old-q,axis=1);conf=np.isfinite(old[:,0])&(gap>tolerance)
        if conf.any():
            maxgap=max(maxgap,float(gap[conf].max()));bad[yy[conf],xx[conf]]=True
            pairs.update((int(k),i) for k in owners[yy[conf],xx[conf]])
        pos[yy,xx]=q;owners[yy,xx]=i
    return dict(size=size,conflicts=int(bad.sum()),pairs=[list(x) for x in sorted(pairs)],maxGapMm=maxgap*1000,
                degenerate=degenerate,coverage=float((owners>=0).mean()))


def repair(source,part,out):
    source=Path(source).resolve();out=Path(out).resolve();ensure(not out.exists() or not any(out.iterdir()),'Output must be empty');out.mkdir(parents=True,exist_ok=True)
    mesh=Mesh(source);node,a,t,_=mesh.part(part);p=a['POSITION'];uv=a['TEXCOORD_0'];n=len(p)
    ensure(set(a)<= {'POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0','COLOR_0'},'Unsupported vertex attributes')
    f=File();f.doc=copy.deepcopy(mesh.doc);f.binary=bytearray(mesh.data);prim=f.doc['meshes'][node['mesh']]['primitives'][0]
    ensure('targets' not in prim and sum(x.get('mesh')==node['mesh'] for x in mesh.doc['nodes'])==1,'Unsupported morph/shared mesh')
    before=[inspect(p,t,uv,s) for s in (512,1024,2048)]
    ensure(not any(x['degenerate'] for x in before),'Degenerate UV requires re-unwrap')
    affected=sorted({b for x in before for _,b in x['pairs']});ensure(affected,'No repair needed')
    ensure(len(affected)<=min(96,int(len(t)*.01)),'Too many conflicts for sparse repair')
    # Use only an actually empty right-hand strip, with padding measured at 1024.
    size=1024;rim=8;left=int(np.ceil(uv[:,0].max()*size))+rim;right=size-rim
    width=right-left;cell=32;cols=width//cell;rows=(size-2*rim)//cell
    ensure(cols>0 and len(affected)<=cols*rows,'No safe empty UV strip')
    ids=np.asarray(affected,int);new_ids=np.r_[np.arange(n),t[ids].ravel()];ensure(len(new_ids)<65536,'Vertex budget')
    faces=t.copy();faces[ids]=np.arange(n,len(new_ids)).reshape(-1,3)
    new_uv=np.vstack([uv,np.zeros((3*len(ids),2),np.float32)])
    for i,face in enumerate(ids):
        tri=p[t[face]].astype(float);edge=tri[1]-tri[0];length=np.linalg.norm(edge);ensure(length>1e-10,'Degenerate geometry')
        u=edge/length;v=tri[2]-tri[0];along=float(v@u);height=float(np.linalg.norm(v-along*u));ensure(height>1e-10,'Degenerate geometry')
        q=np.array([[0,0],[length,0],[along,height]],float);q-=q.min(0)
        # Preserve approximate original density where possible. Keep a minimum 4 px span.
        original=float(np.ptp(uv[t[face]],axis=0).max()*size)
        target=min(cell-2*rim,max(4,original));q*=target/q.max()
        origin=np.array([left+(i%cols)*cell,rim+(i//cols)*cell]);q+=(origin+(cell-q.max(0))/2)
        new_uv[n+3*i:n+3*i+3]=q/size
    after=[inspect(p[new_ids],faces,new_uv,s) for s in (512,1024,2048)]
    ensure(not any(x['conflicts'] or x['degenerate'] for x in after),'Repair failed strict multi-resolution check')
    ensure(all(x['coverage']>.2 for x in after),'Repair coverage')
    for k,data in a.items():
        data=new_uv if k=='TEXCOORD_0' else data[new_ids]
        kind={'f':'f','u':'B' if data.dtype.itemsize==1 else 'H'}[data.dtype.kind]
        ensure(data.dtype.kind=='f' or data.dtype.itemsize<=2,'Unsupported attribute dtype')
        prim['attributes'][k]=f.access(data,kind,bounds=k=='POSITION')
    prim['indices']=f.access(faces.ravel(),'H');f.save((out/'repaired.glb').resolve())
    actual=Mesh(out/'repaired.glb');_,aa,tt,_=actual.part(part)
    ensure(actual.data[:len(mesh.data)]==mesh.data and actual.doc.get('skins')==mesh.doc.get('skins') and actual.doc['nodes']==mesh.doc['nodes'],'Source binary or rig changed')
    np.testing.assert_array_equal(new_uv,aa['TEXCOORD_0'])
    for k in a:
        if k!='TEXCOORD_0':np.testing.assert_array_equal(a[k][t],aa[k][tt])
    np.testing.assert_array_equal(uv,aa['TEXCOORD_0'][:n]);ensure(len(tt)==len(t),'Triangle count changed')
    report=dict(status='staged_uv_repair',sourceSha256=digest(source),modelSha256=digest(out/'repaired.glb'),part=part,triangles=len(t),sourceVertices=n,newVertices=len(new_ids),movedFaces=affected,before=before,after=after,
                limitations=['Sampled texel centers, 0.2 mm spatial tolerance, not exact continuous triangle proof','Requires rebaking all maps for the new layout','No mip seam or visual approval'])
    write(out/'report.json',report);return report

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('source',type=Path);p.add_argument('--part',required=True);p.add_argument('--out',required=True,type=Path);a=p.parse_args();print(json.dumps(repair(a.source,a.part,a.out)))
