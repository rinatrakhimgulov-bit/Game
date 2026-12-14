"""S3: bounded pose-space corrective targets for native Astra skin.

A joint-only dual-quaternion reference (standard DLB rigid blend) supplies a
volume-preserving candidate. Convert it back into pre-skin morph deltas.
No global change to the runtime skinning algorithm or existing assets.
"""
import argparse,copy,json,struct,hashlib,subprocess,tempfile,shutil
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from studio import Mesh,rig_from_mesh,source_path,weights,check,vec,number,HERE,digest,write,load

def unit(x):
    return x/np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1e-12)

def joint_mask(rig,joint):
    k=rig.names.index(joint);check(k>0,"Root cannot be a corrective joint")
    mask=np.zeros(len(rig.names),bool);mask[k]=True
    for i,parent in enumerate(rig.parents):
        if parent>=0 and mask[parent]:mask[i]=True
    return mask

def blend(p,pivot,w,axis,theta):
    # All descendants rotate about the same joint. A common pivot makes
    # normalized quaternion blending equivalent to dual-quaternion skinning.
    q=Rotation.from_rotvec(axis*theta)
    M=np.eye(3)[None]+w[:,None,None]*(q.as_matrix()-np.eye(3))[None]
    x=p-pivot
    linear=np.einsum("nij,nj->ni",M,x)+pivot
    quaternion=np.column_stack((w[:,None]*q.as_quat()[:3],1-w+w*q.as_quat()[3]))
    target=Rotation.from_quat(unit(quaternion)).apply(x)+pivot
    return linear,target,M

def normals(p,t):
    n=np.zeros_like(p)
    np.add.at(n,t.ravel(),np.repeat(np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]),3,axis=0))
    return unit(n)

def area(p,t):
    return np.linalg.norm(np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]),axis=1)

def activation(theta,cal):
    return np.clip(theta/cal,0,1)**2

def patch_glb(source,out,node_name,delta,nd,driver):
    from glb import File
    m=Mesh(source);f=File();f.doc=copy.deepcopy(m.doc);f.binary=bytearray(m.data)
    node=next(n for n in f.doc["nodes"] if n.get("name")==node_name and "mesh" in n)
    mesh=f.doc["meshes"][node["mesh"]];prim=mesh["primitives"][0]
    check(not prim.get("targets") and "weights" not in mesh and "weights" not in node,"Existing targets require separate review")
    prim["targets"]=[{"POSITION":f.access(delta,bounds=True),"NORMAL":f.access(nd)}]
    mesh["weights"]=[0.0];mesh.setdefault("extras",{})["targetNames"]=["S3_joint_corrective"]
    node.setdefault("extras",{})["astraCorrectives"]=[driver]
    f.save(Path(out).resolve())

def run(job,out):
    source=source_path(job);m=Mesh(source);rig=rig_from_mesh(m)
    if job["family"]=="creature":
        from studio import Reference
        check(rig.names not in (Reference("male").names,Reference("female").names),"Human rig not creature source")
    part=job["part"];joint=job["joint"];check(joint in rig.names,"Unknown joint")
    _,a,t,_=m.part(part)
    p=a["POSITION"].astype(float);w=weights(a,rig)
    pivot=rig.heads[rig.names.index(joint)]
    radius=number(job.get("radius",.16),.025,.4)
    axis=vec(job["axis"]);check(np.linalg.norm(axis)>.001,"Zero axis");axis=unit(axis)
    angle=number(job.get("angle",75),25,115);theta=np.radians(angle)
    max_move=number(job.get("maxMoveMm",12),1,30)/1000
    mix=w[:,joint_mask(rig,joint)].sum(1).clip(0,1)
    region=(np.linalg.norm(p-pivot,axis=1)<radius)&(mix>1e-4)&(mix<1-1e-4)
    check(region.sum()>10,"Insufficient mixed-weight joint surface")
    # Weld only in the normal solver. Preserve every original accessor and UV.
    pp,first,back=np.unique(p,axis=0,return_index=True,return_inverse=True)
    back=back.reshape(-1);tt=back[t]
    check(np.allclose(mix[first][back],mix,atol=1e-6),"Source seam disagreement")
    l,d,M=blend(p,pivot,mix,axis,theta)
    delta=np.linalg.solve(M,(d-l)[...,None])[...,0]
    fall=np.clip(1-(np.linalg.norm(p-pivot,axis=1)/radius)**4,0,1)
    delta*=fall[:,None];delta[~region]=0
    delta*=np.minimum(1,max_move/np.maximum(np.linalg.norm(delta,axis=1),1e-12))[:,None]
    check(np.max(np.linalg.norm(delta,axis=1))>.0001,"No corrective deformation")
    # Compare exactly the same triangles across all poses, including intermediates.
    faces=region[t].any(1);rest=area(p,t);faces&=rest>1e-10
    check(faces.sum()>20,"Insufficient control faces")
    # Reuse welded mesh adjacency to regularize candidates without
    # changing any source weights, geometry or thresholds.
    from scipy.sparse import coo_matrix,diags
    edges=np.unique(np.sort(tt[:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1),axis=0)
    edges=np.vstack((edges,edges[:,::-1]))
    graph=coo_matrix((np.ones(len(edges)),edges.T),shape=(len(pp),len(pp))).tocsr()
    graph=diags(1/np.maximum(np.asarray(graph.sum(1)).ravel(),1))@graph
    frames=[]
    for frac in (0.,.25,.5,.75,1.,1.15):
        beta=theta*frac;base,ref,mm=blend(p,pivot,mix,axis,beta)
        a0=area(base,t)[faces]/rest[faces]
        e0=float(np.sqrt(np.mean(np.sum((base[region]-ref[region])**2,axis=1)))*1000)
        log0=float(np.mean(abs(np.log(np.maximum(a0,1e-10)))))
        frames.append((frac,base,ref,mm*activation(beta,theta),a0,e0,log0))
    result=[];selected=None;best=float("inf");selection=None
    for smooth in (0,4,12,24):
        z=delta[first].copy()
        for _ in range(smooth):
            z=.5*z+.5*(graph@z);z[~region[first]]=0
        for strength in (1.,.75,.5,.25,.125):
            dx=z[back]*strength;rows=[];valid=True
            for frac,base,ref,mm,a0,e0,log0 in frames:
                corrected=base+np.einsum("nij,nj->ni",mm,dx)
                a1=area(corrected,t)[faces]/rest[faces]
                collapse0=int((a0<.2).sum());collapse1=int((a1<.2).sum())
                newly=int(((a0>=.2)&(a1<.2)).sum())
                log1=float(np.mean(abs(np.log(np.maximum(a1,1e-10)))))
                e1=float(np.sqrt(np.mean(np.sum((corrected[region]-ref[region])**2,axis=1)))*1000)
                ok=e1<=e0+1e-5 and collapse1<=collapse0 and newly==0 and log1<=log0+.005
                valid &=ok
                rows.append(dict(fraction=frac,baseRmsMm=e0,correctedRmsMm=e1,baseCollapsed=collapse0,correctedCollapsed=collapse1,
                                 newlyCollapsed=newly,baseLogArea=log0,correctedLogArea=log1,gate=bool(ok)))
            passed=valid and rows[4]["correctedRmsMm"]<.9*rows[4]["baseRmsMm"]
            result.append(dict(smoothing=smooth,strength=strength,gate=bool(passed),poses=rows))
            if passed and rows[4]["correctedRmsMm"]<best:
                selected=dx;best=rows[4]["correctedRmsMm"];selection=dict(smoothing=smooth,strength=strength)
    check(selected is not None,"No corrective candidate meets all pose gates: "+json.dumps(result))
    # Recompute normal delta at full target; UV seams stay welded.
    n0=normals(pp,tt);n1=normals(pp+selected[first],tt)
    nd=(n1-n0)[back]
    check(np.allclose(selected[first][back],selected,atol=1e-7),"Corrective seam split")
    driver={"joint":joint,"axis":axis.tolist(),"angle":float(theta),"coneCos":.85,"target":0}
    out=Path(out).resolve();out.mkdir(parents=True,exist_ok=True)
    path=out/"model.glb"
    patch_glb(source,path,part,selected,nd,driver)
    actual=Mesh(path);node,aa,tri,_=actual.part(part)
    check(actual.data[:len(m.data)]==m.data,"Original model data changed")
    for key in a:np.testing.assert_array_equal(a[key],aa[key])
    np.testing.assert_array_equal(t,tri)
    newrig=rig_from_mesh(actual)
    check(newrig.names==rig.names and newrig.parents==rig.parents and np.array_equal(newrig.heads,rig.heads),"Rig changed")
    prim=actual.doc["meshes"][node["mesh"]]["primitives"][0]
    np.testing.assert_allclose(actual.get(prim["targets"][0]["POSITION"]),selected,atol=1e-8)
    report=dict(status="staged_not_game_ready",family=job["family"],part=part,joint=joint,driver=driver,
                vertices=len(p),triangles=len(t),mixedVertices=int(region.sum()),controlFaces=int(faces.sum()),
                maxMoveMm=float(np.linalg.norm(selected,axis=1).max()*1000),selected=selection,candidates=result,
                sourceSha256=digest(source),modelSha256=digest(path),
                sourceBytes=source.stat().st_size,modelBytes=path.stat().st_size,
                limitations=["Isolated joint reference, not full animation or garment validation","No dynamic muscle simulation","Artistic approval required"])
    write(out/"recipe.json",job);write(out/"report.json",report)
    return report

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("recipe",type=Path);p.add_argument("--out",type=Path,required=True)
    a=p.parse_args();print(json.dumps(run(load(a.recipe),a.out),ensure_ascii=False,allow_nan=False))
