import bpy,sys,math,json
from pathlib import Path
src,variant,out=map(Path,sys.argv[-3:])
def read(file):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(file),use_anim=True)
    rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.find_armature()==rig)
    return dict(mesh=mesh.data.name,verts=[tuple(v.co) for v in mesh.data.vertices],
                weights=[tuple((g.group,g.weight) for g in v.groups) for v in mesh.data.vertices],
                edges=[tuple(e.vertices) for e in mesh.data.edges],
                polys=[tuple(f.vertices) for f in mesh.data.polygons],
                bones={b.name:(None if b.parent is None else b.parent.name,tuple(tuple(r) for r in b.matrix_local)) for b in rig.data.bones},
                uv=[tuple(tuple(z.vector) for z in layer.uv) for layer in mesh.data.uv_layers],
                clips=sorted((a.name.split('|')[-1],tuple(a.frame_range),len(a.fcurves)) for a in bpy.data.actions))
a,b=read(src),read(variant)
for field in ('mesh','weights','edges','polys','bones','uv','clips'):
    assert a[field]==b[field],field
changes=[i for i,(l,r) in enumerate(zip(a['verts'],b['verts'])) if math.dist(l,r)>1e-8]
assert len(changes)==2403
report={'vertices':len(a['verts']),'changed_boot_vertices':len(changes),'tri_and_polygon_entries':len(a['polys']),
        'bones':len(a['bones']),'animations':b['clips'],'max_displacement':max(math.dist(a['verts'][i],b['verts'][i]) for i in changes)}
out.write_text(json.dumps(report,indent=2))
print('VERIFIED_AUTHORED_FBX',report)
