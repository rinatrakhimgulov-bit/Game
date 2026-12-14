"""Convert a bounded external GLB into Astra's external-material staging format.
Never installs an actor. Raw source remains intact; rig/wardrobe/visual QA follow.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import struct
import tempfile
import shutil
from PIL import Image

MAX_FILE=128*1024*1024
ALLOWED_EXT={"EXT_texture_webp"}

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(b):
    return hashlib.sha256(b).hexdigest()

def read_glb(path):
    require(path.stat().st_size<=MAX_FILE,"GLB exceeds 128 MiB")
    raw=path.read_bytes()
    require(len(raw)>=28 and struct.unpack_from("<4sII",raw)==(b"glTF",2,len(raw)),"Invalid GLB header")
    chunks={}
    off=12
    while off<len(raw):
        require(off+8<=len(raw),"Truncated chunk")
        size,kind=struct.unpack_from("<I4s",raw,off)
        off+=8
        require(size%4==0 and off+size<=len(raw) and kind not in chunks,"Invalid chunk")
        chunks[kind]=raw[off:off+size]
        off+=size
    require(set(chunks)=={b"JSON",b"BIN\0"},"Expected JSON and BIN chunks only")
    doc=json.loads(chunks[b"JSON"])
    bin=chunks[b"BIN\0"]
    require(doc.get("asset",{}).get("version")=="2.0","glTF 2.0 required")
    require(len(doc.get("buffers",[]))==1 and "uri" not in doc["buffers"][0],"Single local buffer required")
    require(0<=len(bin)-doc["buffers"][0]["byteLength"]<=3,"Invalid buffer size")
    return raw,doc,bin

def write_glb(path,doc,bin):
    j=json.dumps(doc,separators=(",",":"),allow_nan=False).encode()
    j+=b" "*(-len(j)%4)
    bin+=b"\0"*(-len(bin)%4)
    path.write_bytes(struct.pack("<4sIII4s",b"glTF",2,28+len(j)+len(bin),len(j),b"JSON")+j+struct.pack("<I4s",len(bin),b"BIN\0")+bin)

def stage(source,out,asset_id,provider,license,provenance):
    require(re.fullmatch(r"[a-z][a-z0-9_]{1,39}",asset_id),"Invalid asset ID")
    require(all(x.strip() for x in (provider,license,provenance)),"Provider, license and provenance required")
    require(not out.exists(),"Choose a new output directory")
    raw,doc,bin=read_glb(source)
    ext=set(doc.get("extensionsUsed",[]))|set(doc.get("extensionsRequired",[]))
    require(ext<=ALLOWED_EXT,"Unsupported extensions: "+str(sorted(ext-ALLOWED_EXT)))
    require(not doc.get("extensions"),"Unsupported document extension")
    require(not any("uri" in i for i in doc.get("images",[])),"Embedded images only; no external fetching")
    triangles=0
    warnings=[]
    require(bool(doc.get("meshes")),"No mesh")
    for mesh in doc["meshes"]:
        require(len(mesh["primitives"])==1,"Split multiple primitives in Blender before staging")
        for p in mesh["primitives"]:
            require(not p.get("extensions") and not p.get("targets"),"Compressed/morph primitive not supported")
            require(p.get("mode",4)==4 and "indices" in p and "POSITION" in p["attributes"],"Indexed triangle mesh required")
            a=doc["accessors"][p["indices"]]
            require(a["count"]%3==0 and a["type"]=="SCALAR" and a["componentType"] in (5121,5123,5125),"Bad triangle index accessor")
            triangles+=a["count"]//3
    if triangles>70000: warnings.append("Triangle budget: reduce in Blender, retain raw source")
    if not doc.get("skins"): warnings.append("Static mesh: rig and bind to Astra before installation")
    else: warnings.append("External rig: verify joint names, bind matrices, weights and retargeting")
    require(bool(doc.get("materials")),"Explicit materials required")
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        dest=Path(temp)/"stage"
        dest.mkdir()
        surfaces={}
        files={}
        def image(info):
            require(info.get("texCoord",0)==0 and not info.get("extensions"),"Only TEXCOORD_0 without texture transforms supported")
            tex=doc["textures"][info["index"]]
            require(set(tex.get("extensions",{}))<=ALLOWED_EXT,"Unsupported texture extension")
            idx=tex.get("extensions",{}).get("EXT_texture_webp",{}).get("source",tex.get("source"))
            require(isinstance(idx,int) and 0<=idx<len(doc["images"]),"Missing image")
            im=doc["images"][idx]
            require(im.get("mimeType") in ("image/png","image/jpeg","image/webp") and "bufferView" in im,"Unsupported image")
            v=doc["bufferViews"][im["bufferView"]]
            lo=v.get("byteOffset",0); end=lo+v["byteLength"]
            require(v["buffer"]==0 and 0<=lo<end<=len(bin),"Invalid image buffer")
            with Image.open(io.BytesIO(bin[lo:end])) as decoded:
                require(decoded.width<=2048 and decoded.height<=2048,"Texture exceeds 2K; resize deliberately in Blender")
                require(decoded.format in ("PNG","JPEG","WEBP"),"Unsupported decoded image")
                return decoded.convert("RGBA" if "A" in decoded.getbands() or "transparency" in decoded.info else "RGB")
        def save(im,alias,slot):
            leaf=alias+"_"+slot.lower()+".png"
            path=dest/leaf
            im.save(path)
            key="assets/textures/"+leaf
            files[key]={"file":leaf,"sha256":sha(path.read_bytes())}
            return key
        for n,m in enumerate(doc["materials"]):
            require(not m.get("extensions"),"Unsupported material extension")
            require("occlusionTexture" not in m,"Occlusion texture requires deliberate material adaptation")
            alias=f"{asset_id}_mat_{n}"
            m["name"]=alias
            pbr=m.setdefault("pbrMetallicRoughness",{})
            surface={"tile":False}
            if "baseColorTexture" in pbr: surface["map"]=save(image(pbr.pop("baseColorTexture")),alias,"map")
            if "metallicRoughnessTexture" in pbr:
                im=image(pbr.pop("metallicRoughnessTexture")).convert("RGB")
                surface["roughnessMap"]=save(im.getchannel("G"),alias,"roughnessMap")
                surface["metalnessMap"]=save(im.getchannel("B"),alias,"metalnessMap")
            if "normalTexture" in m:
                info=m.pop("normalTexture")
                require(info.get("scale",1)==1,"Nonunit normal scale requires adaptation")
                surface["normalMap"]=save(image(info).convert("RGB"),alias,"normalMap")
            if "emissiveTexture" in m: surface["emissiveMap"]=save(image(m.pop("emissiveTexture")).convert("RGB"),alias,"emissiveMap")
            surfaces[alias]=surface
        for mesh in doc["meshes"]:
            for p in mesh["primitives"]:
                mat=p.get("material")
                require(isinstance(mat,int) and 0<=mat<len(doc["materials"]),"Missing primitive material")
                if len(surfaces[doc["materials"][mat]["name"]])>1:
                    require("TEXCOORD_0" in p["attributes"],"Textured primitive lacks UV")
        for key in ("images","textures","samplers","extensionsUsed","extensionsRequired"):
            doc.pop(key,None)
        staged=dest/(asset_id+"_staged.glb")
        write_glb(staged,doc,bin)
        report={"status":"staged_not_game_ready","source":{"provider":provider,"license":license,"provenance":provenance,"sha256":sha(raw)},
                "triangles":triangles,"skins":len(doc.get("skins",[])),"model":staged.name,"modelSha256":sha(staged.read_bytes()),
                "geometryBufferSha256":sha(bin),"warnings":warnings,"surfaces":surfaces,"textures":files,
                "next":["Blender topology, transforms and segmentation","Astra rig and pose checks","Manual concept comparison","Staged game importer"]}
        (dest/"staging.json").write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n")
        shutil.copytree(dest,out)
    return report

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",type=Path); p.add_argument("--out",type=Path,required=True)
    for k in ("asset-id","provider","license","provenance"): p.add_argument("--"+k,required=True)
    a=p.parse_args()
    print(json.dumps(stage(a.source,a.out,a.asset_id,a.provider,a.license,a.provenance),indent=2))

if __name__=="__main__":
    main()
