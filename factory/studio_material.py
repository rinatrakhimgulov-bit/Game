"""S5.1 layered physically based material authoring for Astra.
Periodic procedural maps; explicit color-space, height scale, channel contracts.
No proprietary content, no installation of generated assets.
"""
import argparse,copy,hashlib,json,re,sys
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image
from compile_asset import HERE,Mesh,File,load,write,digest,ensure

PROFILES={
    "skin":("#996a58",.64,0.,.10),
    "fabric":("#4b5048",.86,0.,.18),
    "steel":("#a5a9aa",.31,1.,.025),
    "chitin":("#53423c",.48,0.,.12),
    "rust":("#74351e",.88,0.,.16),
    "dirt":("#48382b",.94,0.,.08),
    "scar":("#b27664",.72,0.,.07),
    "oil":("#352b24",.21,0.,.012)
}
def bounded(v,lo,hi):
    x=float(v);ensure(np.isfinite(x) and lo<=x<=hi,f"Expected {lo}..{hi}")
    return x
def srgb_to_linear(v):
    return np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
def linear_to_srgb(v):
    v=np.clip(v,0,1)
    return np.where(v<=.0031308,12.92*v,1.055*v**(1/2.4)-.055)
def rgb(value):
    ensure(isinstance(value,str) and re.fullmatch(r"#[a-fA-F0-9]{6}",value),"Expected sRGB hex")
    return srgb_to_linear(np.array(list(bytes.fromhex(value[1:])),float)/255)
def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
def q8(v):return np.uint8(np.clip(v,0,1)*255+.5)
def sha(v):return hashlib.sha256(v).hexdigest()
def smooth(x):
    x=np.clip(x,0,1);return x*x*(3-2*x)
class Fields:
    def __init__(self,size,seed):
        self.size=size;self.seed=seed;self.cache={}
        self.v,self.u=np.indices((size,size),dtype=float)/size
    def noise(self,cycles,salt):
        key=(cycles,salt)
        if key not in self.cache:
            rng=np.random.default_rng(self.seed+salt)
            raw=rng.normal(size=(self.size,self.size))
            z=gaussian_filter(raw,max(.6,self.size/(cycles*5)),mode="wrap")
            z=z/max(z.std(),1e-9)
            self.cache[key]=np.clip(.5+.18*z,0,1)
        return self.cache[key]
def layer(fields,profile,spec,salt):
    ensure(profile in PROFILES,"Unknown material profile")
    color,rough,metal,depth=PROFILES[profile]
    color=rgb(spec.get("color",color))
    rough=bounded(spec.get("roughness",rough),.04,1)
    metal=bounded(spec.get("metalness",metal),0,1)
    depth=bounded(spec.get("reliefMm",depth),0,1)
    coarse,med,fine=[fields.noise(k,salt+i) for i,k in enumerate((5,24,110))]
    x,y=fields.u,fields.v
    h=fine-.5;v=.83+.20*coarse+.10*med
    if profile=="skin":
        pores=np.maximum(0,.35-fine)*2
        veins=np.exp(-((med-.5)/.027)**2)*coarse
        h=.4*(med-.5)-.8*pores
        v=.9+.12*coarse+.06*fine
        tint=np.stack([1-.10*veins,1-.28*veins,1-.17*veins],axis=-1)
    elif profile=="fabric":
        threads=int(bounded(spec.get("threads",min(48,fields.size//5)),8,fields.size//5))
        warp=np.cos(2*np.pi*threads*x);weft=np.cos(2*np.pi*threads*y)
        interleave=np.cos(np.pi*2*(threads//2)*x)*np.cos(np.pi*2*(threads//2)*y)
        weave=.5*(warp+weft)+.22*interleave
        h=.55*weave+.18*(fine-.5);v=.79+.13*coarse+.09*weave
        tint=1.
    elif profile=="steel":
        scratches=np.exp(-((np.sin(2*np.pi*(44*x+2*y)+2*med))/.11)**2)*coarse
        h=.24*(fine-.5)-.8*scratches
        v=.91+.08*med-.10*scratches
        tint=1.
    elif profile=="chitin":
        xx=x+.009*(coarse-.5);yy=y+.009*(med-.5)
        scale=np.cos(2*np.pi*18*xx)+np.cos(2*np.pi*22*yy+np.sin(2*np.pi*9*xx))
        plates=np.tanh(2.2*scale)
        h=.48*plates+.12*(fine-.5);v=.77+.13*coarse+.10*plates
        tint=1.
    elif profile=="rust":
        pits=np.maximum(0,.38-fine)
        h=.65*(med-.5)-.9*pits;v=.70+.24*coarse+.15*fine;tint=1.
    elif profile=="scar":
        h=.38*(med-.5);v=.88+.16*med;tint=1.
    elif profile=="oil":
        h=.15*(med-.5);v=.8+.23*coarse;tint=1.
    else:
        h=.4*(fine-.5);v=.65+.35*coarse;tint=1.
    base=np.clip(color[None,None,:]*v[:,:,None]*tint,0,1)
    r=np.clip(rough+.12*(med-.5)+.07*(fine-.5),.04,1)
    return base,r,np.full_like(r,metal),h*depth
def mask(fields,spec,salt):
    kind=spec.get("kind","noise")
    amount=bounded(spec.get("opacity",1),0,1)
    if kind=="noise":
        f=fields.noise(int(bounded(spec.get("cycles",9),2,64)),salt)
        threshold=bounded(spec.get("threshold",.55),0,1)
        width=bounded(spec.get("softness",.15),.01,.5)
        return amount*smooth((f-threshold+width/2)/width)
    if kind=="uniform":return np.full_like(fields.u,amount)
    if kind=="stripe":
        # All authored frequencies are integers, so masks wrap on both axes.
        k=int(bounded(spec.get("cycles",3),1,64))
        f=(np.sin(2*np.pi*k*fields.u+2*np.pi*fields.v)+1)/2
        return amount*smooth((f-.65)/.30)
    raise ValueError("Unknown layer mask")
def normal_from_height(h,span):
    step=span/h.shape[0]
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))/(2*step)
    dy=(np.roll(h,-1,0)-np.roll(h,1,0))/(2*step)
    # Increasing exported U and V. Astra textures use flipY=false.
    return unit(np.stack([-dx,-dy,np.ones_like(h)],axis=-1))
def synthesize(recipe):
    size=int(recipe.get("size",512));ensure(size in (128,256,512,1024,2048),"Map resolution")
    span=bounded(recipe.get("tileMm",100),5,2000)
    seed=int(recipe.get("seed",0));ensure(0<=seed<2**31-1000,"Seed range")
    f=Fields(size,seed)
    base,r,m,h=layer(f,recipe["base"]["profile"],recipe["base"],10)
    layers=recipe.get("layers",[]);ensure(len(layers)<=8,"Eight overlay maximum")
    coverage=[];f.cache.clear()
    for i,spec in enumerate(layers):
        a=mask(f,spec.get("mask",{}),110+i*19)
        b,rr,mm,hh=layer(f,spec["profile"],spec,200+i*31)
        # Linear reflectance, scalar PBR properties, shared surface mask.
        base=base*(1-a[:,:,None])+b*a[:,:,None]
        r=r*(1-a)+rr*a;m=m*(1-a)+mm*a
        h=h*(1-a)+hh*a+a*bounded(spec.get("heightOffsetMm",0),-1,1)
        coverage.append({"profile":spec["profile"],"meanOpacity":float(a.mean()),"maxOpacity":float(a.max())})
        f.cache.clear()
    normal=normal_from_height(h,span)
    ensure(np.isfinite(normal).all() and (normal[:,:,2]>0).all(),"Invalid normals")
    # Encode scalar data as RGB for Astra's current separate map slots.
    maps={"map":q8(linear_to_srgb(base)),"normalMap":q8(normal*.5+.5),
          "roughnessMap":q8(np.repeat(r[:,:,None],3,axis=2)),
          "metalnessMap":q8(np.repeat(m[:,:,None],3,axis=2))}
    stats={"size":size,"nominalTileMm":span,"layerCoverage":coverage,
           "roughnessRange":[float(r.min()),float(r.max())],"metalnessRange":[float(m.min()),float(m.max())],
           "heightRangeMm":[float(h.min()),float(h.max())],
           "normalMaxAngleDeg":float(np.degrees(np.arccos(np.clip(normal[:,:,2],0,1))).max()),
           "normalLengthError":float(np.max(abs(np.linalg.norm(normal,axis=-1)-1)))}
    return maps,stats
def stage_model(recipe,out,alias):
    cfg=recipe.get("target")
    if not cfg:return None
    source=Path(cfg["source"]).resolve()
    ensure(source.is_file() and source.stat().st_size<=128*1024**2,"Native source GLB")
    mesh=Mesh(source);node,a,t,mat=mesh.part(cfg["part"])
    ensure("TEXCOORD_0" in a,"UV required")
    f=File();f.doc=copy.deepcopy(mesh.doc);f.binary=bytearray(mesh.data)
    n=next(n for n in f.doc["nodes"] if n.get("name")==cfg["part"] and "mesh" in n)
    ensure(sum(x.get("mesh")==n["mesh"] for x in f.doc["nodes"])==1,"Shared mesh: duplicate first")
    prim=f.doc["meshes"][n["mesh"]]["primitives"][0]
    # New alias only on selected primitive, even if source material is shared.
    new=copy.deepcopy(mat);new["name"]=alias
    new.pop("normalTexture",None);new.pop("occlusionTexture",None);new.pop("emissiveTexture",None);new.pop("emissiveFactor",None)
    new["pbrMetallicRoughness"]={"baseColorFactor":[1,1,1,1],"roughnessFactor":1,"metallicFactor":1}
    prim["material"]=len(f.doc["materials"]);f.doc["materials"].append(new)
    # Existing painted vertex colors would multiply the absolute albedo.
    removed="COLOR_0" in prim["attributes"] and cfg.get("neutralizeVertexColor",False)
    if removed:del prim["attributes"]["COLOR_0"]
    f.save((out/"model.glb").resolve())
    actual=Mesh(out/"model.glb");_,aa,tt,mm=actual.part(cfg["part"])
    ensure(actual.data==mesh.data,"Original binary geometry changed")
    ensure(actual.doc.get("skins")==mesh.doc.get("skins") and actual.doc["nodes"]==mesh.doc["nodes"],"Skeleton changed")
    np.testing.assert_array_equal(t,tt)
    for k in aa:np.testing.assert_array_equal(a[k],aa[k])
    ensure(mm["name"]==alias,"Wrong material alias")
    return {"sourceSha256":digest(source),"modelSha256":digest(out/"model.glb"),
            "part":cfg["part"],"vertices":len(a["POSITION"]),"triangles":len(t),"vertexTintRemoved":removed,
            "note":"Review material UV density visually. TileMm is nominal, not measured physical texel density."}
def run(recipe,out):
    out=Path(out).resolve()
    ensure(not out.exists() or not any(out.iterdir()),"Choose empty output directory")
    out.mkdir(parents=True,exist_ok=True)
    alias=recipe["id"];ensure(re.fullmatch(r"[a-z][a-z0-9_]{0,47}",alias),"Invalid material ID")
    maps,stats=synthesize(recipe)
    surface={"tile":True};files={}
    for slot,data in maps.items():
        leaf=alias+"_"+slot.lower()+".webp";path=out/leaf
        Image.fromarray(data,"RGB").save(path,"WEBP",lossless=True,method=4)
        with Image.open(path) as im:np.testing.assert_array_equal(np.asarray(im.convert("RGB")),data)
        rel="assets/textures/"+leaf;surface[slot]=rel
        files[rel]={"file":leaf,"sha256":digest(path),"bytes":path.stat().st_size}
    stage=stage_model(recipe,out,alias)
    write(out/"surface_patch.json",{"surfaces":{alias:surface},"files":files})
    write(out/"recipe.json",recipe)
    report=dict(status="staged_not_game_ready",id=alias,stats=stats,model=stage,files=files,
                textureBytes=sum(x["bytes"] for x in files.values()),
                provenance="Original procedural textures; no external image input",
                limitations=["Tileable UV texture, not unique anatomical paint","No measured material reflectance",
                             "No renderer or artistic approval implied","No change to installed assets"])
    write(out/"report.json",report)
    return report
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("recipe",type=Path);p.add_argument("--out",type=Path,required=True)
    a=p.parse_args();print(json.dumps(run(load(a.recipe),a.out),ensure_ascii=False))
