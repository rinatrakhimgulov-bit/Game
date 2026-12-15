"""Portable glTF PBR package from existing procedural NEO materials.
No Epic code or assets. The game GLB and runtime catalog are not modified.
"""
import io
import hashlib
from pathlib import Path
import numpy as np
from PIL import Image

def embed_pbr(actor, surfaces, folder):
    """Attach generated texture maps to an existing File writer before save.
    glTF core expects PNG/JPEG and roughness in G, metalness in B.
    Deduplicate identical texture bytes + sampler, preserve original UVs/rig.
    """
    doc=actor.doc
    cache={}
    sampler_cache={}
    def texture(slot, path, tile):
        leaf=Path(path).name
        if not path.startswith("assets/textures/") or path!="assets/textures/"+leaf:
            raise ValueError("Invalid generated texture path")
        with Image.open(folder/("textures_"+leaf)) as image:
            if max(image.size)>4096:
                raise ValueError("Texture dimensions exceed authoring budget")
            rgb=image.convert("RGB")
            if slot=="roughnessMap":
                g=np.asarray(rgb)[:,:,1]
                # Metalness factor remains zero for organic/dielectric materials.
                rgb=Image.fromarray(np.stack([np.full_like(g,255),g,np.zeros_like(g)],axis=2))
            buf=io.BytesIO()
            rgb.save(buf,format="PNG",compress_level=4)
        blob=buf.getvalue()
        key=(hashlib.sha256(blob).hexdigest(),bool(tile))
        if key in cache:
            return cache[key]
        if tile not in sampler_cache:
            samplers=doc.setdefault("samplers",[])
            sampler_cache[tile]=len(samplers)
            samplers.append(dict(magFilter=9729,minFilter=9987,wrapS=10497 if tile else 33071,wrapT=10497 if tile else 33071))
        views=doc["bufferViews"];idx=len(views)
        views.append(dict(buffer=0,byteOffset=len(actor.binary),byteLength=len(blob)))
        actor.binary+=blob
        actor.binary+=bytes(-len(actor.binary)%4)
        images=doc.setdefault("images",[]);i=len(images)
        images.append(dict(bufferView=idx,mimeType="image/png",name=leaf))
        textures=doc.setdefault("textures",[]);j=len(textures)
        textures.append(dict(source=i,sampler=sampler_cache[tile]))
        cache[key]=j
        return j
    mapped=0
    for m in doc.get("materials",[]):
        config=surfaces.get(m["name"],{})
        if not config:
            continue
        pbr=m["pbrMetallicRoughness"]
        tile=bool(config.get("tile",False))
        for slot,target in (("map","baseColorTexture"),("roughnessMap","metallicRoughnessTexture"),("normalMap","normalTexture")):
            if slot not in config:
                continue
            idx=texture(slot,config[slot],tile)
            info=dict(index=idx,texCoord=0)
            if slot=="normalMap":
                m[target]=dict(info,scale=1.0)
            else:
                pbr[target]=info
        if "roughnessMap" in config:
            # Factory roughness maps represent absolute roughness, not a multiplier.
            pbr["roughnessFactor"]=1.0
        mapped+=1
    return dict(materialsMapped=mapped,textures=len(cache),images=len(doc.get("images",[])),format="glTF2_PBR_PNG",subsurfaceScattering=False)
