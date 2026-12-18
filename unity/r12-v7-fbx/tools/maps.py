from pathlib import Path
from PIL import Image,ImageOps
import io,struct,json
here=Path(__file__).resolve().parent
models=here.parent/'unity-transfer/handoff/Models'
dst=here/'Assets/Iskazhenie/Models/Maps'
dst.mkdir(exist_ok=True)
for label,name in [('Survivor','Survivor_Original'),('Scavenger','Scavenger_Unity_PNG')]:
 d=(models/(name+'.glb')).read_bytes(); n=struct.unpack_from('<I',d,12)[0]
 g=json.loads(d[20:20+n]); binary=d[28+n:]
 mat=g['materials'][0]; pbr=mat['pbrMetallicRoughness']
 def get(info):
  t=g['textures'][info['index']]; i=g['images'][t['source']]; view=g['bufferViews'][i['bufferView']]
  off=view.get('byteOffset',0); bytes_=binary[off:off+view['byteLength']]
  return bytes_,Image.open(io.BytesIO(bytes_)),i['mimeType']
 raw,im,mime=get(pbr['baseColorTexture'])
 if mime=='image/jpeg':(dst/(label+'_Base.jpg')).write_bytes(raw)
 else:im.convert('RGB').save(dst/(label+'_Base.jpg'),quality=98,subsampling=0)
 raw,im,mime=get(mat['normalTexture'])
 if mime=='image/png':(dst/(label+'_Normal.png')).write_bytes(raw)
 else: im.convert('RGB').save(dst/(label+'_Normal.png'))
 _,im,_=get(pbr['metallicRoughnessTexture'])
 _,rough,metal=im.convert('RGB').split()
 metal=metal.point(lambda v:round(v*pbr.get('metallicFactor',1)))
 rough=rough.point(lambda v:round(v*pbr.get('roughnessFactor',1)))
 zero=Image.new('L',im.size)
 Image.merge('RGBA',(metal,zero,zero,ImageOps.invert(rough))).save(dst/(label+'_MetalSmooth.png'))
 print(label,im.size)
