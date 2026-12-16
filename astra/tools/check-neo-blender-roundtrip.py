"""Open the exact exported NEO characters with the Blender glTF add-on."""
import bpy, sys
from pathlib import Path
for name in sys.argv[sys.argv.index('--')+1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(Path(name).resolve()))
    armatures=[o for o in bpy.data.objects if o.type=='ARMATURE']
    assert len(armatures)==1 and armatures[0].data.bones.get('chest')
    model=bpy.data.objects.get('face__head_skin')
    assert model and model.data.shape_keys and len(model.data.shape_keys.key_blocks)>=2
    assert any('body_sway' in a.name for a in bpy.data.actions)
    assert any('face__jaw_open_close' in a.name for a in bpy.data.actions)
    assert bpy.data.objects.get('pad__metal')
    print('NEO_BLENDER_ROUNDTRIP_PASS',name)
