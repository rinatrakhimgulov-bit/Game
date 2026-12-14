"""One-off offline probe. Run blender -b --factory-startup --python-exit-code 1 -P probe.py."""
import bpy
import json

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2)
obj = bpy.context.active_object
g = bpy.data.node_groups.new('Volume smoke test', 'GeometryNodeTree')
for direction in ['INPUT', 'OUTPUT']:
    g.interface.new_socket(name="Geometry", in_out=direction, socket_type='NodeSocketGeometry')
source = g.nodes.new('NodeGroupInput')
target = g.nodes.new('NodeGroupOutput')
volume = g.nodes.new('GeometryNodeMeshToVolume')
mesh = g.nodes.new('GeometryNodeVolumeToMesh')
g.links.new(source.outputs[0], volume.inputs[0])
g.links.new(volume.outputs[0], mesh.inputs[0])
g.links.new(mesh.outputs[0], target.inputs[0])
mod = obj.modifiers.new(name='Probe', type='NODES')
mod.node_group = g
evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
result = evaluated.to_mesh()
stats = dict(blender=bpy.app.version_string, openvdb=bpy.app.build_options.openvdb,
             initial=len(obj.data.polygons), evaluated=len(result.polygons))
evaluated.to_mesh_clear()
bpy.ops.preferences.addon_enable(module='rigify')
bpy.ops.object.armature_human_metarig_add()
stats['metarigBones'] = len(bpy.context.active_object.data.bones)
assert stats['openvdb'] and stats['evaluated'] > stats['initial'] and stats['metarigBones'] > 0
print(json.dumps(stats))
