"""Install as a Blender add-on, or import export_selected in a headless build."""
bl_info = {"name":"NEO Character GLB", "author":"NEO", "version":(1,0,0), "blender":(4,3,0),
           "location":"File > Export > NEO Character GLB", "category":"Import-Export"}
import bpy
from bpy_extras.io_utils import ExportHelper
from bpy.props import EnumProperty


def export_selected(context, path, mode='MODULE'):
    if mode not in {'MODULE','RIG'}:
        raise ValueError('Unknown NEO export profile')
    selected=list(context.selected_objects)
    meshes=[o for o in selected if o.type=='MESH']
    if not meshes:
        raise ValueError('Select at least one mesh')
    if context.scene.unit_settings.scale_length != 1.0:
        raise ValueError('Use metres (scene unit scale 1) before exporting')
    if mode=='MODULE':
        anchors=[o for o in selected if o.type=='EMPTY' and o.name=='NEO_ATTACH']
        if len(anchors)!=1 or any(o.type not in {'MESH','EMPTY'} for o in selected):
            raise ValueError('Select the meshes and one NEO_ATTACH Empty; no rig, lights or camera')
        if any(m.type=='ARMATURE' for o in meshes for m in o.modifiers):
            raise ValueError('Module must be rigid or have shape keys, not a second armature')
    else:
        rigs=[o for o in selected if o.type=='ARMATURE']
        if len(rigs)!=1 or any(o.type not in {'MESH','EMPTY','ARMATURE'} for o in selected):
            raise ValueError('Select one armature, its meshes and any socket_ Empties')
        if not any(m.type=='ARMATURE' and m.object==rigs[0] for o in meshes for m in o.modifiers):
            raise ValueError('No selected mesh has weights bound to the selected armature')
        sockets=[o for o in selected if o.type=='EMPTY' and o.name.startswith('socket_')]
        if any(o.parent!=rigs[0] or o.parent_type!='BONE' for o in sockets):
            raise ValueError('Parent each custom socket_ Empty directly to a bone of the selected rig')
    result=bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,
             export_extras=True,export_animations=True,export_skins=True,export_morph=True,
             export_draco_mesh_compression_enable=False)
    if 'FINISHED' not in result:
        raise RuntimeError('Blender glTF export did not finish')


class NEO_OT_export_glb(bpy.types.Operator, ExportHelper):
    bl_idname="export_scene.neo_character_glb"
    bl_label="NEO Character GLB"
    filename_ext=".glb"
    mode: EnumProperty(name="NEO profile",items=[
        ('MODULE','Module','Rigid or morph-animated meshes plus NEO_ATTACH'),
        ('RIG','Base rig','One armature, skinned meshes and optional socket Empties')])
    def execute(self,context):
        try:
            export_selected(context,self.filepath,self.mode)
        except (ValueError,RuntimeError) as e:
            self.report({'ERROR'},str(e));return {'CANCELLED'}
        return {'FINISHED'}


def menu(self,context):
    self.layout.operator(NEO_OT_export_glb.bl_idname)


def register():
    bpy.utils.register_class(NEO_OT_export_glb)
    bpy.types.TOPBAR_MT_file_export.append(menu)


def unregister():
    bpy.types.TOPBAR_MT_file_export.remove(menu)
    bpy.utils.unregister_class(NEO_OT_export_glb)


if __name__=="__main__":
    register()
