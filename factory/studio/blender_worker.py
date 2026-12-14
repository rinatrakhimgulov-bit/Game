"""Private Blender subprocess. No file names or Python expressions from a recipe."""
import json
import sys
from pathlib import Path
import bpy
import numpy as np

work = Path(sys.argv[-1])
request = json.loads((work / 'request.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)

if request['task'] == 'rigify':
    bpy.ops.preferences.addon_enable(module='rigify')
    bpy.ops.object.armature_human_metarig_add()
    obj = bpy.context.active_object
    meta = len(obj.data.bones)
    bpy.ops.pose.rigify_generate()
    control = bpy.context.active_object
    if control.type != "ARMATURE" or len(control.data.bones) <= meta:
        raise RuntimeError("Rigify generation failed")
    bpy.ops.wm.save_as_mainfile(filepath=str(work / 'source.blend'), compress=True)
    stats = dict(metarig=meta, controls=len(control.data.bones),
                 deform=sum(b.use_deform for b in control.data.bones))
else:
    if not bpy.app.build_options.openvdb:
        raise RuntimeError("OpenVDB absent in this Blender build")
    data = np.load(work / 'input.npz', allow_pickle=False)
    mesh = bpy.data.meshes.new("Astra source")
    mesh.from_pydata(data['p'].tolist(), [], data['t'].tolist())
    mesh.update()
    obj = bpy.data.objects.new("Sculpt", mesh)
    bpy.context.collection.objects.link(obj)
    if request["task"] == "quad":
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.context.view_layer.update()
        # Regularize thin marching-cubes slivers before computing the quad field.
        obj.data.remesh_voxel_size = request["step"]
        obj.data.use_remesh_preserve_volume = True
        bpy.ops.object.voxel_remesh()
        bpy.context.view_layer.update()
        status = bpy.ops.object.quadriflow_remesh(
            mode="FACES", target_faces=request["target"]//2, seed=7,
            use_mesh_symmetry=False, use_preserve_sharp=False, use_preserve_boundary=True)
        if "FINISHED" not in status or not all(len(f.vertices) == 4 for f in obj.data.polygons):
            raise ValueError("QuadriFlow could not remesh this surface")
        bpy.ops.wm.save_as_mainfile(filepath=str(work/"retopo.blend"), compress=True)
    else:
        graph = bpy.data.node_groups.new('Astra volume', 'GeometryNodeTree')
        for direction in ['INPUT', 'OUTPUT']:
            graph.interface.new_socket(name="Geometry", in_out=direction, socket_type='NodeSocketGeometry')
        source = graph.nodes.new('NodeGroupInput')
        target = graph.nodes.new('NodeGroupOutput')
        volume = graph.nodes.new('GeometryNodeMeshToVolume')
        volume.resolution_mode = 'VOXEL_SIZE'
        volume.inputs['Voxel Size'].default_value = request['step']
        volume.inputs['Density'].default_value = 1
        # Keep the inside filled so that the level set has no hidden inner shell.
        if "Interior Band Width" in volume.inputs:
            volume.inputs["Interior Band Width"].default_value = 1.0
        result = graph.nodes.new('GeometryNodeVolumeToMesh')
        result.inputs['Threshold'].default_value = .02
        result.inputs['Adaptivity'].default_value = 0
        graph.links.new(source.outputs[0], volume.inputs['Mesh'])
        graph.links.new(volume.outputs[0], result.inputs['Volume'])
        graph.links.new(result.outputs[0], target.inputs[0])
        obj.modifiers.new(name='VDB', type='NODES').node_group = graph
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m = evaluated.to_mesh()
    m.calc_loop_triangles()
    if not 4 <= len(m.loop_triangles) <= 1500000:
        raise ValueError("Invalid remesh size")
    p = np.empty(len(m.vertices) * 3, np.float32)
    t = np.empty(len(m.loop_triangles) * 3, np.int32)
    m.vertices.foreach_get("co", p)
    m.loop_triangles.foreach_get("vertices", t)
    np.savez(work / 'mesh.npz', p=p.reshape(-1, 3), t=t.reshape(-1, 3))
    stats = dict(backend=request["task"], triangles=len(t)//3)
    if request["task"] == "quad":
        stats["quads"] = len(m.polygons)
    evaluated.to_mesh_clear()
stats['version'] = bpy.app.version_string
(work / 'blender.json').write_text(json.dumps(stats))
