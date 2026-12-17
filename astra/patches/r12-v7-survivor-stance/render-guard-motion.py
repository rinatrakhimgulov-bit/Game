import bpy,sys,json,math
from pathlib import Path
from mathutils import Matrix,Vector
base=Path(sys.argv[-3]); frames=json.loads(Path(sys.argv[-2]).read_text()); out=Path(sys.argv[-1]);out.mkdir(exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(base/'assets/characters/survivor-v5.glb'))
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
hero=next(o for o in bpy.context.scene.objects if o.type=='MESH')
original={b.name:rig.matrix_world @ b.matrix for b in rig.pose.bones}
C=Matrix.Rotation(math.pi/2,4,'X')
convert=lambda mat:C @ Matrix([mat[4*i:4*i+4] for i in range(4)]).transposed() @ C.inverted()
W=rig.matrix_world.inverted()
before=set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=str(base/'assets/weapons/relic.glb'))
props={o:o.matrix_world.copy() for o in set(bpy.context.scene.objects)-before if o.parent is None}
anchor=frames['000']['anchor'][0]+.65
def point(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.mesh.primitive_plane_add(size=200,location=(anchor,0,-.013))
floor=bpy.context.object;mat=bpy.data.materials.new('Slate');mat.diffuse_color=(.075,.085,.097,1);floor.data.materials.append(mat)
scene=bpy.context.scene
scene.world.color=(.27,.28,.31)
for pos,power,size in [((anchor-2,4,4),570,4),((anchor+3,4,3),350,3),((anchor+2,-3,3),760,3)]:
 bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;point(o,(anchor,0,.92))
bpy.ops.object.camera_add(location=(anchor+.58,-5.1,1.20));cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=3.45;point(cam,(anchor,0,.90))
scene.render.engine='CYCLES';scene.cycles.samples=8;scene.cycles.use_denoising=False
scene.render.resolution_x=560;scene.render.resolution_y=480;scene.view_settings.view_transform='AgX'
for n,frame in frames.items():
 for b in rig.pose.bones:
  if b.name in frame['delta']:
   bpy.context.view_layer.update()
   b.matrix=W @ convert(frame['delta'][b.name]) @ original[b.name]
 bpy.context.view_layer.update()
 for o,m in props.items():o.matrix_world=convert(frame['grip']) @ m
 scene.render.filepath=str(out/(n+'.png'))
 bpy.ops.render.render(write_still=True)
