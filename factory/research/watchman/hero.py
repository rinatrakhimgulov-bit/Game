import bpy, math, sys, json, os
from mathutils import Vector
from pathlib import Path
ROOT=Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/male-rig.glb'))
scene=bpy.context.scene
objects={o.name:o for o in scene.objects if o.type=='MESH' and o.name!='Icosphere'}
rig=next(o for o in scene.objects if o.type=='ARMATURE')
assert len(rig.data.bones)==55
body=objects['Body']
def pbr(mat,c=None,rough=None,metal=0):
    mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF')
    if c is not None:p.inputs['Base Color'].default_value=(*c,1)
    if rough is not None:p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    return p
def image_node(m,path,noncolor=False):
    nt=m.node_tree;t=nt.nodes.new('ShaderNodeTexImage')
    t.image=bpy.data.images.load(str(ROOT/path),check_existing=True)
    if noncolor:t.image.colorspace_settings.name='Non-Color'
    return t
def embed_color(m,path):
    p=pbr(m)
    i=image_node(m,path)
    m.node_tree.links.new(i.outputs['Color'],p.inputs['Base Color'])
    return i
def paint(m,c,r,metal=0):
    pbr(m,c,r,metal)
m=body.data.materials[0]
p=pbr(m,rough=.52)
tex=embed_color(m,'made/hero-skin.png')
nor=image_node(m,'made/hero-normal.png',True)
rough=image_node(m,'made/hero-roughness.png',True)
normal=m.node_tree.nodes.new('ShaderNodeNormalMap')
normal.inputs['Strength'].default_value=.65
m.node_tree.links.new(nor.outputs['Color'],normal.inputs['Color'])
m.node_tree.links.new(normal.outputs['Normal'],p.inputs['Normal'])
sep=m.node_tree.nodes.new('ShaderNodeSeparateColor')
m.node_tree.links.new(rough.outputs['Color'],sep.inputs['Color'])
m.node_tree.links.new(sep.outputs['Green'],p.inputs['Roughness'])
m.name='Watchman_Skin'
m=objects['Eyes'].data.materials[0]
pbr(m,rough=.20);embed_color(m,'made/eyes.png');m.name='Watchman_Eyes'
m=objects['Lashes'].data.materials[0]; p=pbr(m,rough=.83)
tx=embed_color(m,'made/lashes.png');m.node_tree.links.new(tx.outputs['Alpha'],p.inputs['Alpha'])
for name,c,r,metal in [
    ('Shirt',(.047,.063,.071),.82,0),('Pants',(.029,.039,.036),.91,0),
    ('BaseTop',(.034,.074,.074),.81,0),('BaseShorts',(.024,.033,.035),.88,0),
    ('Boots',(.024,.018,.014),.63,0),('Belt',(.065,.056,.046),.62,.08),
    ('Brows',(.077,.046,.032),.86,0),('Undercut',(.042,.026,.018),.72,0),
    ('Crop',(.052,.031,.020),.70,0)]:
    paint(objects[name].data.materials[0],c,r,metal)
# Use the original baked shaved scalp, rather than the two coarse hair shells.
for name in ['Crop','Undercut']:bpy.data.objects.remove(objects.pop(name),do_unlink=True)
for v in objects['Brows'].data.vertices:v.co.z=1.728+(v.co.z-1.728)*.67
objects['Brows'].data.update()
def ease(x):
    x=max(0,min(1,x));return x*x*(3-2*x)
def gauss(x,c,w):return math.exp(-((x-c)/w)**2)
# Shape the original hero without changing the UVs, weights, topology or joint hierarchy.
change=0;greatest=0
for v in body.data.vertices:
    x,y,z=v.co
    if not (1.605<z<1.702 and y<-.030 and abs(x)<.10): continue
    env=ease((z-1.605)/.029)*ease((1.702-z)/.023)*ease((-.030-y)/.048)
    jaw=gauss(z,1.654,.024)*gauss(abs(x),.054,.031)*env
    cheek=gauss(z,1.690,.016)*gauss(abs(x),.053,.023)*env
    v.co.x += math.copysign(.0057*jaw + .0013*cheek,x)
    v.co.y -= .0026*jaw+.0026*cheek
    v.co.z -= .0010*jaw
    shift=(v.co-Vector((x,y,z))).length
    if shift>.00001:change+=1
    greatest=max(greatest,shift)
body.data.update()
# Push only the covered chest area out a few millimetres. Neckline and sleeve ends stay fixed.
shirt=objects['Shirt']
for v in shirt.data.vertices:
    x,y,z=v.co
    patch=ease((z-1.11)/.11)*ease((1.56-z)/.08)*ease((.235-abs(x))/.06)
    if patch>0:
        direction=Vector((x,-0.025+y,0.0))
        if direction.length>.001:v.co+=direction.normalized()*(.0050*patch)
shirt.data.update()
Path('out').mkdir(exist_ok=True)
# Export the intact hero before adding camera meshes or studio lighting.
bpy.ops.object.select_all(action='DESELECT')
for o in [rig,*objects.values()]:o.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(ROOT/'out/NEO_Watchman_R1.glb'),export_format='GLB',use_selection=True,
    export_skins=True,export_animations=False,export_tangents=True,export_image_format='AUTO')
with open('out/model-report.json','w') as f:json.dump({
  'character':'Watchman R1','bone_count':len(rig.data.bones),'edited_body_vertices':change,
  'max_local_change_mm':greatest*1000,'named_mesh_objects':list(objects),'working_engine_replaced':False
},f,indent=2)
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def light(pos,target,power,size,col):
    bpy.ops.object.light_add(type='AREA',location=pos)
    o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.data.color=col;aim(o,target)
# Fixed comparative lighting for front, 3/4 and profile.
center=(0,-.042,1.69)
light((-.46,-.62,2.38),center,24,.51,(1,.91,.84))
light((.50,-.27,1.76),center,12,.54,(.74,.84,1))
light((.25,.25,2.10),center,26,.42,(.84,.91,1))
bpy.ops.object.camera_add()
cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO'
scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.105,.125,.15,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.45
scene.render.engine='CYCLES';scene.cycles.samples=64;scene.cycles.use_denoising=False
scene.render.resolution_x=540;scene.render.resolution_y=640;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='AgX'
for label,position,target,scale in [
  ('front',(0,-.88,1.72),center,.35),
  ('threequarter',(.42,-.75,1.74),center,.35),
  ('profile',(.83,-.045,1.72),center,.35),
  ('bust',(.37,-.92,1.62),(0,0,1.51),.61),
  ('full',(2.4,-5.7,2.4),(0,0,.92),2.02)]:
    if os.getenv('NEO_RENDER_ONLY') not in (None,label):continue
    cam.location=position;cam.data.ortho_scale=scale;aim(cam,target)
    scene.render.filepath=str(ROOT/f'out/{label}.png');bpy.ops.render.render(write_still=True)
print('NEO_WATCHMAN_PASS',len(rig.data.bones),change,greatest)
