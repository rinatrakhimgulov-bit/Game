"""Export a replaceable shoulder module with the actual Blender glTF add-on."""
import bpy, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from neo_blender_module_export import export_selected
out=Path(sys.argv[sys.argv.index('--')+1])
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(size=1, location=(.13,-.025,-.04))
plate=bpy.context.object;plate.name='metal';plate.scale=(.16,.21,.11)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
bevel=plate.modifiers.new('Edge bevel','BEVEL');bevel.width=.018;bevel.segments=3
bpy.ops.object.modifier_apply(modifier=bevel.name)
try:
    export_selected(bpy.context,out/'invalid.glb')
    raise AssertionError('missing attachment not rejected')
except ValueError as ex:
    assert 'NEO_ATTACH' in str(ex)
bpy.ops.object.empty_add(location=plate.location)
bpy.context.object.name='NEO_ATTACH'
plate.select_set(True)
export_selected(bpy.context,out/'shoulder-blender.glb')
print('NEO_BLENDER_MODULE_PASS',out/'shoulder-blender.glb')
