import bpy, math, sys, json, struct, hashlib
import numpy as np
from pathlib import Path
from mathutils import Vector, Quaternion, Euler
src,out=map(Path,sys.argv[sys.argv.index("--")+1:]);out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(src))
scene=bpy.context.scene
meshes=[o for o in scene.objects if o.type=="MESH"];assert len(meshes)==1
mesh=meshes[0]; mesh.name="Scavenger"; mesh.data.name="Scavenger_Skin"
for o in list(scene.objects):
 if o!=mesh:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.object.select_all(action="DESELECT");mesh.select_set(True);bpy.context.view_layer.objects.active=mesh
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
# Source is one unit high, +X forward, Blender Y=-source lateral. Keep exact original model and UVs.
def W(p):
 x,h,l=p;return Vector((x*1.85,-l*1.85,(h+.5)*1.85))
for v in mesh.data.vertices:v.co=W((v.co.x,v.co.z,-v.co.y))
mesh.data.update()
arm=bpy.data.armatures.new("ScavengerSkeleton");rig=bpy.data.objects.new("Scavenger_Rig",arm);scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig;mesh.select_set(False);rig.select_set(True);bpy.ops.object.mode_set(mode="EDIT")
spec=[]
def bone(n,a,b,parent=None,deform=True):
 eb=arm.edit_bones.new(n);eb.head=W(a);eb.tail=W(b);eb.use_deform=deform
 if parent:eb.parent=arm.edit_bones[parent]
 spec.append((n,np.array(W(a)),np.array(W(b)),deform));return eb
bone("Root",(0,-.5,0),(0,-.38,0),deform=False)
bone("Pelvis",(-.10,-.005,0),(-.07,.10,0),"Root")
bone("Spine",(-.07,.10,0),(-.015,.235,0),"Pelvis")
bone("Chest",(-.015,.235,0),(.025,.34,0),"Spine")
bone("Neck",(.025,.34,0),(.080,.405,0),"Chest")
bone("Head",(.080,.405,0),(.115,.485,0),"Neck")
# Independent asymmetric landmark fit: source stance is already bent, not a T pose.
limbs={
"L":{"s":(.025,.335,-.115),"e":(-.027,.190,-.211),"w":(.047,.025,-.252),"h":(.092,-.045,-.275),"f":(.102,-.112,-.273),"hip":(-.095,.01,-.076),"k":(.035,-.229,-.185),"a":(-.021,-.442,-.235),"toe":(.098,-.48,-.258),"tip":(.133,-.48,-.265)},
"R":{"s":(-.025,.335,.12),"e":(-.136,.179,.20),"w":(-.025,.026,.242),"h":(.025,-.053,.275),"f":(.039,-.115,.273),"hip":(-.105,.01,.076),"k":(-.085,-.219,.17),"a":(-.135,-.444,.224),"toe":(-.015,-.48,.247),"tip":(.028,-.48,.258)}}
for s,d in limbs.items():
 bone("Clavicle."+s,(.015,.315,0),d["s"],"Chest")
 bone("UpperArm."+s,d["s"],d["e"],"Clavicle."+s)
 bone("Forearm."+s,d["e"],d["w"],"UpperArm."+s)
 bone("Hand."+s,d["w"],d["h"],"Forearm."+s)
 bone("Claws."+s,d["h"],d["f"],"Hand."+s)
 bone("Thigh."+s,d["hip"],d["k"],"Pelvis")
 bone("Shin."+s,d["k"],d["a"],"Thigh."+s)
 bone("Foot."+s,d["a"],d["toe"],"Shin."+s)
 bone("Toe."+s,d["toe"],d["tip"],"Foot."+s)
bpy.ops.object.mode_set(mode="OBJECT");rig.show_in_front=True;arm.display_type="OCTAHEDRAL"
# Distance-to-anatomical segment weights with region exclusion and graph smoothing on welded topology.
V=np.array([v.co[:] for v in mesh.data.vertices]);names=[n for n,a,b,d in spec if d];ds=[]
x=V[:,0]/1.85;h=V[:,2]/1.85-.5;l=-V[:,1]/1.85
def smooth(z,a,b):
 t=np.clip((z-a)/(b-a),0,1);return t*t*(3-2*t)
arm_region=smooth(abs(l),.135,.225)*smooth(h,-.16,-.095)
leg_region=(1-smooth(h,-.16,-.025))*smooth(abs(l),.075,.15)
for n,a,b,d in spec:
 if not d:continue
 ab=b-a; t=np.clip((V-a)@ab/(ab@ab),.03,.97); dist=np.linalg.norm(V-(a+t[:,None]*ab),axis=1)/1.85
 side=1 if n.endswith(".R") else -1
 if n.startswith(("UpperArm","Forearm","Hand","Claws")):
  dist+=.28*(1-arm_region)+.42*smooth(-l*side,.0,.08)+.4*(1-smooth(h,-.18,-.12))
 elif n.startswith(("Thigh","Shin","Foot","Toe")):
  dist+=.28*arm_region+.40*smooth(-l*side,.0,.10)+.30*smooth(h,.025,.14)
  if n.startswith(("Shin","Foot","Toe")):dist+=.18*(1-leg_region)
 elif n.startswith("Clavicle"):
  dist+=.30*smooth(-l*side,.0,.10)+.15*(1-smooth(h,.15,.25))
 else:
  dist+=.23*arm_region+.21*leg_region
  if n in ("Head","Neck"):dist+=.24*(1-smooth(h,.28,.36))
  if n=="Pelvis":dist+=.12*smooth(h,.17,.30)
 ds.append(dist)
D=np.stack(ds,axis=1)
# Localized soft assignment. Smooth only along actual mesh adjacency to avoid detached limb bleed.
D-=D.min(axis=1,keepdims=True)
A=np.exp(-D/.045);A/=A.sum(axis=1,keepdims=True)
edges=np.array([e.vertices[:] for e in mesh.data.edges],dtype=np.int32);ii=np.r_[edges[:,0],edges[:,1]];jj=np.r_[edges[:,1],edges[:,0]]
degree=np.bincount(ii,minlength=len(V))[:,None]
for _ in range(26):
 acc=np.zeros_like(A);np.add.at(acc,ii,A[jj]);A=.62*A+.38*acc/np.maximum(degree,1);A/=A.sum(axis=1,keepdims=True)
# Preserve hard claw and toe tips while keeping neighboring joint gradients.
top=np.argpartition(A,-4,axis=1)[:,-4:];mask=np.zeros_like(A,dtype=bool);np.put_along_axis(mask,top,True,axis=1);A[~mask]=0;A[A<.004]=0;A/=A.sum(axis=1,keepdims=True)
for k,n in enumerate(names):
 vg=mesh.vertex_groups.new(name=n)
 for i in np.flatnonzero(A[:,k]>0):vg.add([int(i)],float(A[i,k]),"REPLACE")
mod=mesh.modifiers.new("Scavenger deformation","ARMATURE");mod.object=rig;mod.use_deform_preserve_volume=False
mesh.parent=rig
assert np.isfinite(A).all() and np.max(np.abs(A.sum(axis=1)-1))<1e-5
# Quaternion keyframes in rest-world axes; preserve original stance.
pbs=rig.pose.bones
for pb in pbs:pb.rotation_mode="QUATERNION"
def pose(changes=None,offset=(0,0,0)):
 for pb in pbs:
  pb.rotation_quaternion=Quaternion();pb.location=(0,0,0);pb.scale=(1,1,1)
 for n,angles in (changes or {}).items():
  pb=pbs[n]; q=Euler(tuple(math.radians(v) for v in angles),"XYZ").to_quaternion()
  rest=pb.bone.matrix_local.to_quaternion();pb.rotation_quaternion=rest.inverted()@q@rest
 root=pbs["Root"];root.location=root.bone.matrix_local.to_3x3().inverted()@Vector(offset)
def make(name,keys):
 action=bpy.data.actions.new(name);action.use_fake_user=True
 rig.animation_data_create();rig.animation_data.action=action
 for f,changes,offset in keys:
  # Limit local joint excursion; death uses rigid root pitch plus modest joint flexion.
  scale={"ClawAttack":.65,"HeavyAttack":.70,"HitReact":.75,"Walk":.80,"Death":.32}.get(name,1.)
  changes={n:tuple(v*scale for v in xyz) for n,xyz in changes.items()}
  if name=="Death":
   pelvis=changes.get("Pelvis",(0,0,0)); changes["Root"]=(0,pelvis[1]*2.7,0);changes["Pelvis"]=(0,pelvis[1]*.18,0)
  scene.frame_set(f);pose(changes,offset)
  for pb in pbs:
   pb.keyframe_insert(data_path="rotation_quaternion",frame=f,group=pb.name)
  pbs["Root"].keyframe_insert(data_path="location",frame=f,group="Root")
 return action
zero=(0,0,0)
idle={ "Chest":(0,2,1.5),"Head":(0,-2,-2),"UpperArm.L":(1,-2,0),"UpperArm.R":(-1,2,0),"Hand.L":(0,3,0),"Hand.R":(0,-3,0)}
actions=[]
actions.append(make("Idle",[(1,{},zero),(31,idle,zero),(61,{},zero)]))
actions.append(make("ClawAttack",[(1,{},zero),(9,{"Chest":(0,-8,-14),"Head":(0,4,8),"UpperArm.L":(-12,-38,-22),"Forearm.L":(0,-25,-12),"Hand.L":(0,-12,6),"UpperArm.R":(0,8,7)},(-.06,0,0)),(15,{"Chest":(0,9,21),"Spine":(0,5,8),"Head":(0,-5,-9),"UpperArm.L":(-9,-57,30),"Forearm.L":(0,24,17),"Hand.L":(0,14,0),"UpperArm.R":(0,-15,-9)},(.14,0,0)),(23,{"Chest":(0,5,8),"UpperArm.L":(0,-23,10),"Forearm.L":(0,5,0)},(.06,0,0)),(36,{},zero)]))
actions.append(make("HeavyAttack",[(1,{},zero),(13,{"Chest":(0,-12,-6),"Head":(0,-10,0),"UpperArm.L":(-15,-76,-8),"UpperArm.R":(15,-76,8),"Forearm.L":(0,-27,0),"Forearm.R":(0,-27,0)},(-.08,0,.03)),(22,{"Chest":(0,17,0),"Spine":(0,8,0),"UpperArm.L":(-5,-28,8),"UpperArm.R":(5,-28,-8),"Forearm.L":(0,18,0),"Forearm.R":(0,18,0)},(.20,0,-.035)),(42,{},zero)]))
actions.append(make("HitReact",[(1,{},zero),(6,{"Chest":(0,-15,-9),"Spine":(0,-8,0),"Head":(0,-16,11),"UpperArm.L":(-12,10,-10),"UpperArm.R":(12,10,10)},(-.10,0,.02)),(14,{"Chest":(0,5,2),"Head":(0,7,-4)},(-.03,0,0)),(28,{},zero)]))
actions.append(make("Walk",[(1,{"Thigh.L":(0,-12,0),"Thigh.R":(0,12,0),"UpperArm.L":(0,11,0),"UpperArm.R":(0,-11,0)},zero),(9,{"Shin.R":(0,-18,0),"Thigh.L":(0,4,0)},(0,0,.015)),(17,{"Thigh.L":(0,12,0),"Thigh.R":(0,-12,0),"UpperArm.L":(0,-11,0),"UpperArm.R":(0,11,0)},zero),(25,{"Shin.L":(0,-18,0),"Thigh.R":(0,4,0)},(0,0,.015)),(33,{"Thigh.L":(0,-12,0),"Thigh.R":(0,12,0),"UpperArm.L":(0,11,0),"UpperArm.R":(0,-11,0)},zero)]))
actions.append(make("Death",[(1,{},zero),(12,{"Spine":(0,12,0),"Chest":(0,20,0),"Head":(0,17,0),"UpperArm.L":(-10,14,0),"UpperArm.R":(10,14,0),"Thigh.L":(0,-12,0),"Thigh.R":(0,-12,0),"Shin.L":(0,22,0),"Shin.R":(0,22,0)},(-.12,0,-.10)),(25,{"Pelvis":(0,50,0),"Spine":(0,20,0),"Chest":(0,10,8),"Head":(0,15,0),"UpperArm.L":(-15,-20,0),"UpperArm.R":(15,-20,0),"Thigh.L":(0,-35,0),"Thigh.R":(0,-35,0),"Shin.L":(0,60,0),"Shin.R":(0,60,0)},(-.10,0,-.30)),(48,{"Pelvis":(0,78,0),"Spine":(0,12,0),"Chest":(0,3,8),"Head":(0,6,0),"UpperArm.L":(-12,-14,0),"UpperArm.R":(12,-14,0),"Thigh.L":(0,-50,0),"Thigh.R":(0,-50,0),"Shin.L":(0,60,0),"Shin.R":(0,60,0)},(-.05,0,-.47))]))
scene.render.fps=30
# Choose a single deformation-safe motion scale per clip from actual Blender evaluations.
# Retain global root pitch/translation; attenuate local articulation only. Then ground and bake.
base_lengths=np.linalg.norm(V[edges[:,0]]-V[edges[:,1]],axis=1); valid_edges=base_lengths>1e-5
scales={}
def evaluated_positions():
 bpy.context.view_layer.update()
 dg=bpy.context.evaluated_depsgraph_get();ev=mesh.evaluated_get(dg)
 buf=np.empty(len(V)*3,dtype=np.float32);ev.data.vertices.foreach_get("co",buf)
 return buf.reshape(-1,3)
for action in actions:
 rig.animation_data.action=action
 frames=list(range(int(action.frame_range[0]),int(action.frame_range[1])+1))
 saved={}
 for frame in frames:
  scene.frame_set(frame)
  saved[frame]=({pb.name:pb.rotation_quaternion.copy() for pb in pbs},pbs["Root"].location.copy())
 def set_sample(frame,scale):
  scene.frame_set(frame)
  rotations,location=saved[frame]
  for pb in pbs:
   q=rotations[pb.name]
   pb.rotation_quaternion=q if pb.name=="Root" else Quaternion().slerp(q,scale)
  pbs["Root"].location=location
  return evaluated_positions()
 accepted=None
 for scale in [1.,.80,.64,.50,.40,.32,.25,.20,.15,.10,.05]:
  worst=0.
  for frame in frames:
   vv=set_sample(frame,scale)
   ratio=np.linalg.norm(vv[edges[:,0]]-vv[edges[:,1]],axis=1)[valid_edges]/base_lengths[valid_edges]
   worst=max(worst,float(np.percentile(ratio,99)))
   if worst>=1.43:break
  if worst<1.43:
   accepted=scale;break
 assert accepted is not None,(action.name,"no safe articulation amplitude")
 scales[action.name]={"local_motion_scale":accepted,"pre_grounding_p99":worst}
 for frame in frames:
  vv=set_sample(frame,accepted)
  root=pbs["Root"]
  correction=root.bone.matrix_local.to_3x3().inverted()@Vector((0,0,-float(vv[:,2].min())))
  root.location+=correction
  for pb in pbs:pb.keyframe_insert(data_path="rotation_quaternion",frame=frame,group=pb.name)
  root.keyframe_insert(data_path="location",frame=frame,group="Root")
# Validate actual evaluated skinned deformation for every action at representative frames.
checks={}
for a in actions:
 rig.animation_data.action=a;scene.frame_set(int(a.frame_range[0]));bpy.context.view_layer.update()
 dg=bpy.context.evaluated_depsgraph_get();v0=np.array([v.co[:] for v in mesh.evaluated_get(dg).data.vertices])
 maxmove=0;minz=1e9;maxratio=0
 base=np.linalg.norm(V[edges[:,0]]-V[edges[:,1]],axis=1)
 valid=base>1e-5
 for f in range(int(a.frame_range[0]),int(a.frame_range[1])+1):
  scene.frame_set(int(f));bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();vv=np.array([v.co[:] for v in mesh.evaluated_get(dg).data.vertices])
  assert np.isfinite(vv).all()
  maxmove=max(maxmove,float(np.linalg.norm(vv-v0,axis=1).max()));minz=min(minz,float(vv[:,2].min()))
  rr=np.linalg.norm(vv[edges[:,0]]-vv[edges[:,1]],axis=1)[valid]/base[valid];maxratio=max(maxratio,float(np.percentile(rr,99)))
 assert maxmove>.004
 assert minz>=-.004,(a.name,minz)
 assert maxratio<1.50,(a.name,maxratio)
 checks[a.name]={"frames":list(a.frame_range),"max_vertex_motion_m":maxmove,"lowest_vertex_m":minz,"edge_stretch_p99":maxratio}
rig.animation_data.action=actions[0];scene.frame_set(1);bpy.context.view_layer.update()
# Export six named actions and actual weights. Blender file stays fully editable.
bpy.ops.object.select_all(action="DESELECT");rig.select_set(True);mesh.select_set(True);bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(out/"Scavenger-Combat.glb"),export_format="GLB",use_selection=True,export_animations=True,export_animation_mode="ACTIONS",export_anim_single_armature=True,export_force_sampling=True)
for im in bpy.data.images:
 if im.source=="FILE" and im.size[0] and not im.packed_file:im.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(out/"Scavenger-Combat.blend"))
raw=(out/"Scavenger-Combat.glb").read_bytes();n,t=struct.unpack_from("<II",raw,12);j=json.loads(raw[20:20+n])
exported=[a["name"] for a in j.get("animations",[])];assert set(a.name for a in actions)<=set(exported),exported
assert len(j.get("skins",[]))==1 and len(j["skins"][0]["joints"])>=20
report={"blender":bpy.app.version_string,"source_sha256":hashlib.sha256(src.read_bytes()).hexdigest(),"vertices":len(V),"triangles":len(mesh.data.polygons),"bones":len(arm.bones),"weighted_vertices":int(np.count_nonzero(A.sum(axis=1)>0)),"max_influences":int((A>0).sum(axis=1).max()),"exported_animations":exported,"checks":checks,"deformation_scale":scales,"limitations":"Hand-fitted asymmetric combat-pose rig, grouped claws, FK animation. No individual finger rig, IK foot lock, cloth simulation or production retopology."}
(out/"rig-report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
