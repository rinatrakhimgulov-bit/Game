"""Render exact NEO GLBs and the computed normal texture, outside the browser."""
import bpy, sys
from pathlib import Path
from mathutils import Vector
out=Path(sys.argv[sys.argv.index('--')+1]).resolve()

def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
for mode,filename in [('source','source.glb'),('before','target.glb'),('after','target.glb')]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(out/filename))
 mesh=next(o for o in bpy.data.objects if o.type=='MESH')
 if mode=='after':
  mat=mesh.data.materials[0];tree=mat.node_tree
  p=next(x for x in tree.nodes if x.type=='BSDF_PRINCIPLED')
  tex=tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(out/'normal.png'));tex.image.colorspace_settings.name='Non-Color'
  n=tree.nodes.new('ShaderNodeNormalMap')
  tree.links.new(tex.outputs['Color'],n.inputs['Color']);tree.links.new(n.outputs['Normal'],p.inputs['Normal'])
  bpy.ops.object.select_all(action='SELECT')
  result=bpy.ops.export_scene.gltf(filepath=str(out/'target-baked.glb'),export_format='GLB',use_selection=True,export_tangents=True,export_draco_mesh_compression_enable=False)
  assert 'FINISHED' in result
 sc=bpy.context.scene
 bpy.ops.object.camera_add(location=(.14,-.52,.20))
 cam=bpy.context.object;aim(cam,(0,-.02,0));cam.data.type='ORTHO';cam.data.ortho_scale=.38;sc.camera=cam
 for pos,power,size in [((-.2,-.33,.27),18,.15),((.23,-.23,-.11),6,.22)]:
  bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;aim(o,(0,0,0))
 if sc.world is None:sc.world=bpy.data.worlds.new('World')
 sc.world.use_nodes=True;sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.105,.13,.17,1)
 sc.render.engine='CYCLES';sc.cycles.samples=32;sc.cycles.use_denoising=False;sc.render.resolution_percentage=100
 sc.render.resolution_x=380;sc.render.resolution_y=390
 sc.render.image_settings.file_format='PNG';sc.render.filepath=str(out/(mode+'.png'))
 bpy.ops.render.render(write_still=True)
print('NEO_DETAIL_PROOF_RENDER_PASS')
