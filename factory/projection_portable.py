"""Preserve original A8.1 portable PBR while replacing only one base-color map.
The source is the same untextured catalog GLB used by the projection manifest.
"""
import copy
import json
import struct
from PIL import Image
from compile_asset import Mesh, File, ensure, digest

def read_portable(path):
    ensure(path.is_file() and path.stat().st_size<=128*1024**2,"Invalid portable GLB size")
    raw=path.read_bytes()
    ensure(len(raw)>=28 and struct.unpack_from("<4sII",raw)==(b"glTF",2,len(raw)),"Invalid GLB header")
    size,kind=struct.unpack_from("<I4s",raw,12);end=20+size
    ensure(kind==b"JSON" and end+8<=len(raw),"Invalid GLB JSON")
    doc=json.loads(raw[20:end]);length,kind=struct.unpack_from("<I4s",raw,end)
    ensure(kind==bytes((66,73,78,0)) and end+8+length==len(raw),"Invalid GLB binary")
    ensure(len(doc["buffers"])==1 and doc["buffers"][0]=={"byteLength":length},"External or invalid GLB buffer")
    return doc,raw[end+8:]

def replace_color(source,portable,name,atlas,out):
    ensure(not out.exists(),"Choose new GLB output")
    original=Mesh(source);node,_,_,_=original.part(name)
    doc,binary=read_portable(portable)
    for k in ("nodes","scenes","scene","accessors","meshes","skins","animations"):
        ensure(doc.get(k)==original.doc.get(k),"Portable source geometry or rig mismatch: "+k)
    ensure(binary.startswith(original.data),"Portable geometry bytes differ from source")
    ensure(doc["bufferViews"][:len(original.doc["bufferViews"])]==original.doc["bufferViews"],"Geometry buffer views differ")
    ensure(len(doc["materials"])==len(original.doc["materials"]),"Original material list differs")
    prim=doc["meshes"][node["mesh"]]["primitives"][0]
    mid=prim["material"];mat=doc["materials"][mid]
    ensure(mat["name"]==original.doc["materials"][mid]["name"],"Material identity differs")
    pbr=mat["pbrMetallicRoughness"];old=pbr["baseColorTexture"]
    ensure(old.get("texCoord",0)==0 and not old.get("extensions"),"Unsupported UV transform")
    ensure(pbr.get("baseColorFactor",[1,1,1,1])==[1,1,1,1],"Atlas requires untinted original material")
    sampler=doc["textures"][old["index"]]["sampler"]
    ensure(doc["samplers"][sampler].get("wrapS")==33071 and doc["samplers"][sampler].get("wrapT")==33071,"Unique clamped atlas required")
    with Image.open(atlas) as im:
        ensure(im.format=="PNG" and im.mode=="RGB" and im.width==im.height and im.width in (256,512,1024,2048),"Invalid projected atlas")
    blob=atlas.read_bytes()
    actor=File();actor.doc=doc;actor.binary=bytearray(binary)
    view=len(doc["bufferViews"])
    doc["bufferViews"].append(dict(buffer=0,byteOffset=len(binary),byteLength=len(blob)))
    actor.binary+=blob;actor.binary+=bytes(-len(actor.binary)%4)
    image=len(doc["images"]);doc["images"].append(dict(bufferView=view,mimeType="image/png",name="neo_projected_color"))
    tex=len(doc["textures"]);doc["textures"].append(dict(source=image,sampler=sampler))
    # If material is shared, isolate the single target primitive.
    uses=sum(x.get("material")==mid for m in doc["meshes"] for x in m["primitives"])
    if uses>1:
        mat=copy.deepcopy(mat);prim["material"]=len(doc["materials"]);doc["materials"].append(mat)
    mat["pbrMetallicRoughness"]["baseColorTexture"]={**old,"index":tex}
    actor.save(out)
    return dict(sourceSha256=digest(source),portableSha256=digest(portable),atlasSha256=digest(atlas),
                resultSha256=digest(out),geometryUnchanged=True,rigUnchanged=True,
                otherMapsPreserved=True,isolatedSharedMaterial=uses>1)
