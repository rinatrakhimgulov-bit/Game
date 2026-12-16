"""NEO A7 multi-view orthographic image-to-UV production tool.

Uses existing mesh/UV reader and PBR writer. No image generation, learned
reconstruction or de-lighting. Input images must match the generated cameras
and contain unlit base colour. Invisible regions retain an explicit fallback.
"""
import argparse
import hashlib
import json
from pathlib import Path
import tempfile
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from compile_asset import Mesh, File, digest, ensure, write
from creatures.unique_atlas import position_map
from creatures.pbr_export import embed_pbr

ROOT=Path(__file__).resolve().parents[1]
DIRECTIONS={"front":[0,0,1],"back":[0,0,-1],"left":[-1,0,0],"right":[1,0,0],
            "front_left":[-1,0,1],"front_right":[1,0,1],
            "back_left":[-1,0,-1],"back_right":[1,0,-1],
            "top":[0,1,0],"bottom":[0,-1,0]}

def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-20)

def frame(p,view,size):
    d=unit(np.array(DIRECTIONS[view],float))
    up=np.array([0,1,0.] if abs(d[1])<.9 else [0,0,-1.])
    right=unit(np.cross(up,d)); up=np.cross(d,right)
    basis=np.stack([right,-up,d],axis=1)
    q=p@basis
    mid=(q[:,:2].max(0)+q[:,:2].min(0))/2
    scale=(size*.90)/max(np.ptp(q[:,:2],axis=0))
    return basis,mid,scale

def project(p,cam,size):
    basis,mid,scale=cam
    q=p@basis
    q[:,:2]=(q[:,:2]-mid)*scale+(size-1)/2
    return q

def raster_depth(q,t,size):
    """Orthographic frontmost depth, higher means nearer the camera."""
    depth=np.full((size,size),-np.inf)
    for tri in t:
        a,b,c=q[tri]; e=b-a; f=c-a
        det=e[0]*f[1]-e[1]*f[0]
        if abs(det)<1e-10:continue
        lo=np.maximum(0,np.ceil(q[tri,:2].min(0)).astype(int))
        hi=np.minimum(size-1,np.floor(q[tri,:2].max(0)).astype(int))
        if np.any(hi<lo):continue
        x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1))
        dx=x-a[0];dy=y-a[1]
        u=(dx*f[1]-dy*f[0])/det;v=(e[0]*dy-e[1]*dx)/det
        ok=(u>=-1e-7)&(v>=-1e-7)&(u+v<=1+1e-7)
        z=a[2]+u*e[2]+v*f[2]
        yy,xx=y[ok],x[ok]
        depth[yy,xx]=np.maximum(depth[yy,xx],z[ok])
    return depth

def part(path,name):
    ensure(path.is_file() and path.stat().st_size<=128*1024**2,"GLB input exceeds budget")
    mesh=Mesh(path)
    node,a,t,mat=mesh.part(name)
    ensure("TEXCOORD_0" in a and "NORMAL" in a,"UV and normals required")
    ensure("COLOR_0" not in a,"Use a unique atlas GLB without vertex colour multiplication")
    ensure(len(t)<=150000 and len(a["POSITION"])<=100000,"Mesh exceeds projection budget")
    p=a["POSITION"].astype(float);uv=a["TEXCOORD_0"].astype(float)
    ensure(np.max(np.ptp(p,axis=0))>1e-6 and np.all((uv>=-1e-6)&(uv<=1+1e-6)),"Invalid projection mesh")
    return mesh,node,p,t,uv,a["NORMAL"].astype(float),mat

def output_folder(out):
    out=out.resolve()
    ensure(not out.exists() and not any(out.is_relative_to(ROOT/k) for k in ("astra","factory",".git","game")),
           "Choose a new output directory outside engine code")
    out.parent.mkdir(parents=True,exist_ok=True)
    return out

def cameras(path,name,out,size=512,views=None):
    ensure(size in (256,512,1024,2048),"Unsupported view size")
    views=list(DIRECTIONS) if views is None else views
    ensure(1<=len(views)<=10 and len(set(views))==len(views) and all(v in DIRECTIONS for v in views),"Invalid camera list")
    _,_,p,t,_,_,_=part(path,name)
    out=output_folder(out)
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        dest=Path(temp)/"product";dest.mkdir()
        entries=[]
        for view in views:
            cam=frame(p,view,size)
            q=project(p,cam,size);depth=raster_depth(q,t,size)
            mask=np.isfinite(depth);ensure(mask.any(),"Empty camera")
            z=depth[mask];shade=np.zeros_like(depth)
            shade[mask]=.20+.8*(z-z.min())/max(1e-9,np.ptp(z))
            image=np.zeros((size,size,4),np.uint8)
            image[:,:,:3]=np.uint8(shade[:,:,None]*255);image[:,:,3]=mask*255
            Image.fromarray(image).save(dest/(view+"_depth.png"))
            entries.append(dict(view=view,image=view+"_color.png",depth=view+"_depth.png"))
        manifest=dict(schema="neo.projection.v1",modelSha256=digest(path),mesh=name,size=size,
                      colorSpace="sRGB_base_color",views=entries)
        write(dest/"views.json",manifest)
        dest.rename(out)
    return manifest

def raster_normals(n,t,uv,size,valid):
    # Reuse positional rasterizer only for interpolation; the geometry pass
    # already checked UV overlap. Interpolated normals are normalized afterwards.
    nm,mask,_=position_map(n,t,uv,size)
    ensure(np.array_equal(mask,valid),"Normal and position coverage differ")
    return unit(nm[valid].astype(float))

def srgb_linear(x):
    return np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)

def linear_srgb(x):
    return np.where(x<=.0031308,12.92*x,1.055*np.maximum(x,0)**(1/2.4)-.055)

def bake(p,t,uv,n,images,view_size,atlas_size,fallback):
    ensure(atlas_size in (256,512,1024,2048),"Unsupported atlas size")
    pos,valid,conflict=position_map(p,t,uv,atlas_size)
    ensure(not conflict.any() and valid.mean()>.10,"Projection requires non-overlapping UV atlas")
    xyz=pos[valid].astype(float);nn=raster_normals(n,t,uv,atlas_size,valid)
    accum=np.zeros_like(xyz);weights=np.zeros(len(xyz));counts={}
    for view,rgba in images:
        ensure(rgba.shape==(view_size,view_size,4),"View image must match camera resolution")
        cam=frame(p,view,view_size);q=project(p,cam,view_size)
        depth=raster_depth(q,t,view_size)
        samples=project(xyz,cam,view_size)
        x=np.clip(np.rint(samples[:,0]).astype(int),0,view_size-1)
        y=np.clip(np.rint(samples[:,1]).astype(int),0,view_size-1)
        facing=np.maximum(0,nn@cam[0][:,2])
        # Pixel quantization tolerance, bounded in world units. Facing angle
        # removes grazing views, and depth blocks projection through the body.
        visible=(facing>.20)&np.isfinite(depth[y,x])&(abs(depth[y,x]-samples[:,2])<=1.75/cam[2])
        alpha=rgba[y,x,3]/255.
        w=np.where(visible,facing**4*alpha,0.)
        accum+=srgb_linear(rgba[y,x,:3]/255.)*w[:,None]
        weights+=w;counts[view]=int((w>0).sum())
    accepted=weights>1e-8
    rgb=np.broadcast_to(srgb_linear(np.asarray(fallback)/255.),xyz.shape).copy()
    rgb[accepted]=accum[accepted]/weights[accepted,None]
    atlas=np.zeros((atlas_size,atlas_size,3),np.uint8)
    atlas[valid]=np.uint8(np.clip(linear_srgb(rgb)*255+.5,0,255))
    confidence=np.zeros(valid.shape,np.uint8);confidence[valid]=accepted*255
    dist,idx=distance_transform_edt(~valid,return_indices=True)
    rim=(~valid)&(dist<=6);atlas[rim]=atlas[idx[0][rim],idx[1][rim]]
    return atlas,confidence,dict(uvTexels=int(valid.sum()),projectedTexels=int(accepted.sum()),
         fallbackTexels=int((~accepted).sum()),coverage=float(accepted.mean()),perView=counts,
         conflicts=int(conflict.sum()),paddingTexels=int(rim.sum()))

def texture(path,manifest_path,out,atlas_size=1024,fallback=(128,115,105),min_coverage=.8,maps_dir=None,portable=None):
    ensure(manifest_path.stat().st_size<=65536,"Manifest too large")
    config=json.loads(manifest_path.read_text())
    ensure(config["schema"]=="neo.projection.v1" and config["modelSha256"]==digest(path)
           and config["colorSpace"]=="sRGB_base_color","Camera manifest must match exact source GLB")
    size=config["size"];ensure(size in (256,512,1024,2048),"Invalid camera size")
    ensure(0<=min_coverage<=1 and len(fallback)==3 and all(0<=v<=255 for v in fallback),"Invalid fallback/coverage")
    mesh,node,p,t,uv,n,mat=part(path,config["mesh"])
    views=config["views"];ids=[v["view"] for v in views]
    ensure(1<=len(ids)<=10 and len(ids)==len(set(ids)) and all(v in DIRECTIONS for v in ids),"Invalid views")
    images=[];hashes={}
    for v in views:
        leaf=v["image"]
        ensure(leaf==Path(leaf).name,"Local image filenames only")
        file=manifest_path.parent/leaf
        ensure(file.is_file() and file.stat().st_size<=32*1024**2,"Missing or oversized colour view "+leaf)
        with Image.open(file) as im:
            ensure(im.format=="PNG" and im.size==(size,size),"Use exact-size PNG colour view")
            images.append((v["view"],np.array(im.convert("RGBA"))))
        hashes[leaf]=digest(file)
    atlas,confidence,report=bake(p,t,uv,n,images,size,atlas_size,fallback)
    ensure(report["coverage"]>=min_coverage,"Projection coverage below gate: "+str(report["coverage"]))
    out=output_folder(out)
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        dest=Path(temp)/"product";dest.mkdir()
        Image.fromarray(atlas).save(dest/"textures_projection.png")
        Image.fromarray(confidence).save(dest/"coverage.png")
        actor=File();actor.doc=mesh.doc;actor.binary=bytearray(mesh.data)
        prim=actor.doc["meshes"][node["mesh"]]["primitives"][0]
        # Isolate selected material: do not repaint any other mesh sharing it.
        import copy
        new=copy.deepcopy(mat);new["name"]="neo_projected_skin"
        new["pbrMetallicRoughness"]["baseColorFactor"]=[1.,1.,1.,1.]
        prim["material"]=len(actor.doc["materials"]);actor.doc["materials"].append(new)
        surfaces={"neo_projected_skin":{"map":"assets/textures/projection.png","tile":False}}
        if maps_dir is not None:
            # Optional original generated normal/roughness maps from the same
            # unique-atlas product; caller supplies and verifies provenance.
            for slot,name in (("normalMap","normal.png"),("roughnessMap","roughness.png")):
                file=maps_dir/name
                if file.exists():
                    with Image.open(file) as im:
                        ensure(im.size==(atlas_size,atlas_size),"PBR map resolution mismatch")
                        im.convert("RGB").save(dest/("textures_"+name))
                    surfaces["neo_projected_skin"][slot]="assets/textures/"+name
                    hashes[name]=digest(file)
        embed_pbr(actor,surfaces,dest)
        actor.save(dest/"projected.glb")
        report.update(modelSha256=config["modelSha256"],sourceImages=hashes,mesh=config["mesh"],
             geometryUnchanged=True,rigUnchanged=True,atlasSize=atlas_size,
             resultSha256=digest(dest/"projected.glb"),visualApproved=False,
             unlitInputRequired=True,algorithm="orthographic_depth_normal_weighted_v1")
        if portable is not None:
            from projection_portable import replace_color
            report["portablePBR"]=replace_color(path,portable,config["mesh"],dest/"textures_projection.png",dest/"portable_projected.glb")
        write(dest/"report.json",report)
        dest.rename(out)
    return report

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest="action",required=True)
    a=sub.add_parser("views");a.add_argument("model",type=Path);a.add_argument("--mesh",default="Organic")
    a.add_argument("--out",type=Path,required=True);a.add_argument("--size",type=int,default=512)
    a=sub.add_parser("bake");a.add_argument("model",type=Path);a.add_argument("manifest",type=Path)
    a.add_argument("--out",type=Path,required=True);a.add_argument("--size",type=int,default=1024)
    a.add_argument("--min-coverage",type=float,default=.8);a.add_argument("--maps-dir",type=Path);a.add_argument("--portable",type=Path,help="Matching original portable PBR GLB; preserve all other maps")
    args=parser.parse_args(argv)
    result=cameras(args.model,args.mesh,args.out,args.size) if args.action=="views" else texture(args.model,args.manifest,args.out,args.size,min_coverage=args.min_coverage,maps_dir=args.maps_dir,portable=args.portable)
    print(json.dumps(result,sort_keys=True));return 0
