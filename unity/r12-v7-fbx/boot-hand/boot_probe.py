import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector
src,out=map(Path,sys.argv[-2:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(src),use_anim=True)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.find_armature()==rig)
clip=next(a for a in bpy.data.actions if a.name.endswith('|CenterSlash'))
rig.animation_data.action=clip
frame=clip.frame_range[0]
bpy.context.scene.frame_set(int(frame),subframe=frame-int(frame))
bpy.context.view_layer.update()
up=Vector((0,0,1))
def pos(n):return (rig.matrix_world@rig.pose.bones[n].matrix).translation
def horiz(v):return Vector((v.x,v.y,0))
rows={}
ev=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get());ms=ev.to_mesh()
for s in 'lr':
    t='r' if s=='l' else 'l'; ankle=pos('foot_'+s);ball=pos('ball_'+s)
    f=horiz(ball-ankle).normalized();side=up.cross(f).normalized()
    if side.dot(ankle-pos('foot_'+t))<0:side=-side
    groups={v.index for v in mesh.vertex_groups if v.name in ('foot_'+s,'ball_'+s)}
    points=[]
    for i,vertex in enumerate(ms.vertices):
        d=(ev.matrix_world@vertex.co)-ankle
        if d.z>-.028 or d.z<-.30 or d.length>.34:continue
        w=sum(g.weight for g in mesh.data.vertices[i].groups if g.group in groups)
        if w<.45:continue
        x=d.dot(side);y=d.dot(f)
        if abs(x)>.115 or y<-.10 or y>.29:continue
        points.append([x,y,d.z,w])
    rows[s]=points
ev.to_mesh_clear()
out.write_text(json.dumps(rows))
for s,data in rows.items():
    toe=[(x,y) for x,y,z,w in data if y>.12]
    print(s,len(data),'toe x range',min(x for x,y in toe),max(x for x,y in toe),'toe center',sorted(toe,key=lambda a:a[1],reverse=True)[:6])
