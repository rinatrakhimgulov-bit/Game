"""Texture-space material refinement on immutable Tripo source. No AI or re-generation."""
import sys,json,struct,io,hashlib
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
src,dst=map(Path,sys.argv[1:]); raw=src.read_bytes()
assert hashlib.sha256(raw).hexdigest()=="685531604e35bd2e0039ddd64ef3fe4662dd7724ab798b32b4b3abaab17f5ccf"
magic,ver,total=struct.unpack_from("<4sII",raw); assert magic==b"glTF" and ver==2
n,t=struct.unpack_from("<II",raw,12); j=json.loads(raw[20:20+n]); bn,bt=struct.unpack_from("<II",raw,20+n); binary=bytearray(raw[28+n:28+n+bn])
def accessor(k):
 a=j["accessors"][k]; v=j["bufferViews"][a["bufferView"]]; nc={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4}[a["type"]]; dt=np.dtype({5121:"u1",5123:"<u2",5125:"<u4",5126:"<f4"}[a["componentType"]]); off=v.get("byteOffset",0)+a.get("byteOffset",0)
 return np.ndarray((a["count"],nc),dtype=dt,buffer=binary,offset=off,strides=(v.get("byteStride",nc*dt.itemsize),dt.itemsize)).copy()
p=j["meshes"][0]["primitives"][0]; xyz=accessor(p["attributes"]["POSITION"]); uv=accessor(p["attributes"]["TEXCOORD_0"]); faces=accessor(p["indices"]).reshape(-1,3)
def read_image(i):
 v=j["bufferViews"][j["images"][i]["bufferView"]]; o=v.get("byteOffset",0); return Image.open(io.BytesIO(binary[o:o+v["byteLength"]])).convert("RGB")
mat=j["materials"][0]; pbr=mat["pbrMetallicRoughness"]
ai=j["textures"][pbr["baseColorTexture"]["index"]]["source"]; mi=j["textures"][pbr["metallicRoughnessTexture"]["index"]]["source"]; ni=j["textures"][mat["normalTexture"]["index"]]["source"]
base=read_image(ai); W,H=base.size; S=1024
# Rasterize actual surface coordinates into the existing UV atlas. Fill padding from nearest covered texel.
pos=np.zeros((S,S,3),np.float32); hit=np.zeros((S,S),bool)
for f in faces:
 q=uv[f]*S-.5; a,b,c=q
 x0=max(0,int(np.ceil(q[:,0].min())));x1=min(S-1,int(np.floor(q[:,0].max())))
 y0=max(0,int(np.ceil(q[:,1].min())));y1=min(S-1,int(np.floor(q[:,1].max())))
 if x1<x0 or y1<y0:continue
 X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
 if abs(d)<1e-10:continue
 u=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/d
 v=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/d
 ok=(u>=-1e-4)&(v>=-1e-4)&(u+v<=1.0001)
 if not ok.any():continue
 pos[Y[ok],X[ok]]=u[ok,None]*xyz[f[0]]+v[ok,None]*xyz[f[1]]+(1-u[ok,None]-v[ok,None])*xyz[f[2]];hit[Y[ok],X[ok]]=True
assert hit.mean()>.05
nearest=distance_transform_edt(~hit,return_distances=False,return_indices=True)
pos=pos[nearest[0],nearest[1]]
def resize_float(a):
 return np.asarray(Image.fromarray(a.astype(np.float32),mode="F").resize((W,H),Image.Resampling.BILINEAR),np.float32)
x,y,z=(resize_float(pos[:,:,i]) for i in range(3)); height=(y-xyz[:,1].min())/(np.ptp(xyz[:,1])+1e-8)
rgb=np.asarray(base,dtype=np.float32)/255
r,g,b=np.moveaxis(rgb,-1,0); lum=.2126*r+.7152*g+.0722*b
def smooth(a,lo,hi):
 q=np.clip((a-lo)/(hi-lo),0,1);return q*q*(3-2*q)
# Tripo body is forward +X, width along Z. Mask the hood, torso wrap, skirt using actual coordinates.
hood=smooth(height,.77,.88)*(1-smooth(x,.055,.145)*(1-smooth(height,.92,.97)))
backwrap=smooth(height,.67,.78)*(1-smooth(x,-.10,.015))*(1-smooth(abs(z),.13,.22))
center=1-smooth(abs(z),.105,.18)
torso=smooth(height,.48,.56)*(1-smooth(height,.76,.85))*center
skirt=smooth(height,.31,.43)*(1-smooth(height,.59,.65))*center
cloth=np.clip(np.maximum.reduce([hood,backwrap,torso*.83,skirt*.85]),0,1)
# Retain source color cues in ambiguous areas; only confidently identified hood receives strong correction.
warm=smooth(g-b,.005,.06)*(1-smooth(r-g,.045,.15))
cloth=np.maximum(cloth,.25*warm*smooth(height,.30,.40))
cloth=np.clip(cloth,0,1);skin=1-cloth
# Seam-stable 3D detail. Fabric fiber weave and coarse grime; skin pore scale + fine irregular mottling.
pi=np.pi
def wave(a,b,c,f,phase=0):return np.sin(2*pi*f*(a*x+b*y+c*z)+phase)
grime=(wave(.77,.39,.19,11)+wave(-.3,.55,.72,17,1.4)+wave(.15,-.82,.38,31,.7))/3
micro=(wave(.81,.47,.12,133)+wave(.19,-.37,.91,181,1.1)+wave(-.51,.23,.83,239,.7))/3
weave=wave(.16,.97,.11,173)*wave(.11,.06,.99,179)
# Preserve original image contrast, lift deeply baked shadows slightly, replace chalky hood tones with worn brown.
lift=rgb*.84+np.power(np.clip(rgb,0,1),.78)*.16
L=.2126*lift[:,:,0]+.7152*lift[:,:,1]+.0722*lift[:,:,2]
cloth_target=(L[:,:,None]*np.array([.92,.70,.48],np.float32)+np.array([.027,.017,.009],np.float32))*(.91+.12*grime[:,:,None]+.045*weave[:,:,None])
cloth_weight=(.40+.37*hood)*cloth
skin_target=lift*np.array([1.03,.90,.80],np.float32)*(1+.11*grime[:,:,None]+.035*micro[:,:,None])
result=lift*(1-cloth_weight[:,:,None])+cloth_target*cloth_weight[:,:,None]
result=result*(1-.38*skin[:,:,None])+skin_target*(.38*skin[:,:,None])
result=np.clip(result,0,1)
# Tangent-space normal correction from procedural relief, small amplitude. Preserve existing sculpt normals.
heightmap=cloth*(.6*weave+.35*micro+.24*grime)+skin*(.47*micro+.28*grime)
gy,gx=np.gradient(heightmap); old=np.asarray(read_image(ni),dtype=np.float32)/127.5-1
old[:,:,0]-=gx*.44;old[:,:,1]+=gy*.44
old/=np.maximum(np.linalg.norm(old,axis=-1,keepdims=True),1e-6)
norm=(old*.5+.5).clip(0,1)
# glTF metallic/roughness texture channels: G roughness, B metalness. Cloth rougher, skin moderately matte.
mr=np.array(read_image(mi),dtype=np.float32)/255
mr[:,:,1]=np.clip(mr[:,:,1]*(1-.30*cloth)+(.88+.04*grime)*.30*cloth-.07*skin, .5,.98)
mr[:,:,2]*=.25
def replace(i,a):
 img=Image.fromarray(np.uint8(np.round(a.clip(0,1)*255)),"RGB"); buf=io.BytesIO();img.save(buf,format="PNG",optimize=False); data=buf.getvalue()
 while len(binary)%4:binary.append(0)
 view={"buffer":0,"byteOffset":len(binary),"byteLength":len(data)}
 binary.extend(data);j["bufferViews"].append(view);j["images"][i].update({"bufferView":len(j["bufferViews"])-1,"mimeType":"image/png"});j["images"][i].pop("uri",None)
replace(ai,result);replace(mi,mr);replace(ni,norm)
while len(binary)%4:binary.append(0)
j["buffers"][0]["byteLength"]=len(binary)
s=json.dumps(j,separators=(",",":")).encode();s+=b" "*((-len(s))%4)
dst.parent.mkdir(parents=True,exist_ok=True)
dst.write_bytes(struct.pack("<4sII",b"glTF",2,12+8+len(s)+8+len(binary))+struct.pack("<I4s",len(s),b"JSON")+s+struct.pack("<I4s",len(binary),b"BIN\0")+binary)
report={"original_sha256":hashlib.sha256(raw).hexdigest(),"triangles":int(len(faces)),"uv_coverage":float(hit.mean()),"texture_resolution":[W,H],"albedo_mean_abs_change":float(np.abs(result-rgb).mean()),"cloth_mask_mean":float(cloth.mean()),"output_bytes":dst.stat().st_size,"edits":["Spatial hood and cloth material treatment","Brown fabric grading and fine weave","Skin mottling and shadow lift","Normal-map microdetail","Roughness and metallic correction"],"preserved":["Original mesh and indices","UVs","Original texture information","Silhouette"],"limitations":"Procedural material refinement, approximate spatial mask, not manual sculpt; no rig or animation."}
(dst.parent/"material-report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
