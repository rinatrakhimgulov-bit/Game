"""Blender diagnostic render of the actual NEO vertices, not a game screenshot."""
import bpy, json, os, sys
from mathutils import Vector
src,out=sys.argv[sys.argv.index('--')+1:]
data=json.load(open(src))
os.makedirs(out,exist_ok=True)
def mat(name,color):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.73
 return m
def positions(items): return list(zip(items[::3],items[1::3],items[2::3]))
def mesh(name,s,material):
 v=[(x,-z,y) for x,y,z in positions(s['positions'])]
 t=positions(s['indices'])
 m=bpy.data.meshes.new(name);m.from_pydata(v,[],t);m.update()
 ob=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(ob)
 m.materials.append(material)
 for p in m.polygons:p.use_smooth=True
 return ob
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
for kind,d in data.items():
 for state in ['closed','opened']:
  bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
  body=mat('face',(.49,.29,.21) if kind=='human' else (.27,.34,.29));eyes=mat('eyes',(.39,.45,.43))
  mesh('Astra H4 skin',d[state],body)
  for e in d['model']['segments'][1:]:mesh(e['name'],e,eyes)
  bpy.ops.object.camera_add(location=(.145,-.48,.14))
  cam=bpy.context.object;aim(cam,(0,0,.115));cam.data.type='ORTHO';cam.data.ortho_scale=.31;bpy.context.scene.camera=cam
  for pos,power,size in [((-.3,-.4,.48),12,.25),((.3,-.22,.14),4,.2),((.12,.18,.4),8,.23)]:
   bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;aim(o,(0,0,.12))
  sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=20;sc.cycles.use_denoising=False
  sc.world.use_nodes=True;sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.09,.12,.17,1)
  sc.render.resolution_x=360;sc.render.resolution_y=390;sc.render.resolution_percentage=100
  sc.render.image_settings.file_format='PNG';sc.render.filepath=os.path.join(out,kind+'-'+state+'.png')
  bpy.ops.render.render(write_still=True)
