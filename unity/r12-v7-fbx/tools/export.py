import bpy,sys
from pathlib import Path
src,dst=map(Path,sys.argv[-2:])
for source,name,expected in [
 ('Survivor_CenterSlash','Survivor',{'CenterSlash','CenterSlashCombo'}),
 ('Scavenger_Unity_PNG','Scavenger',{'ClawAttack','HeavyAttack','Idle','Death','HitReact','Walk'}),
 ('Machete','Machete',set())]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.context.scene.render.fps=60
 bpy.ops.import_scene.gltf(filepath=str(src/(source+'.glb')))
 arm=next((ob for ob in bpy.context.scene.objects if ob.type=='ARMATURE'),None)
 for ob in list(bpy.context.scene.objects):
  if ob.name=='Icosphere' and ob.type=='MESH' and not ob.vertex_groups: bpy.data.objects.remove(ob,do_unlink=True)
 counts=sorted(len(o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH')
 if arm:
  for t in arm.animation_data.nla_tracks:
   t.mute=False
   for s in t.strips:s.name=t.name;s.action.name=t.name
  bone_names={b.name for b in arm.data.bones}
 else: bone_names=set()
 assert bpy.ops.export_scene.fbx(filepath=str(dst/(name+'.fbx')),object_types={'ARMATURE','MESH','EMPTY'},
  add_leaf_bones=False,axis_forward='-Z',axis_up='Y',use_mesh_modifiers=False,
  bake_anim=bool(expected),bake_anim_use_all_actions=False,bake_anim_use_nla_strips=True,
  path_mode='STRIP',bake_anim_simplify_factor=0,bake_anim_step=1.0)=={'FINISHED'}
 bpy.ops.wm.read_factory_settings(use_empty=True)
 assert bpy.ops.import_scene.fbx(filepath=str(dst/(name+'.fbx')),use_anim=True)=={'FINISHED'}
 arm2=next((ob for ob in bpy.context.scene.objects if ob.type=='ARMATURE'),None)
 assert {b.name for b in arm2.data.bones}==bone_names if arm else arm2 is None
 assert sorted(len(o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH')==counts
 acts={a.name for a in bpy.data.actions}
 assert all(any(e in a for a in acts) for e in expected), acts
 print('VERIFIED',name,len(bone_names),'bones',sum(counts),'polygons',sorted(acts))
