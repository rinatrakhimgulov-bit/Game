"""Use actual Blender imports for both GLBs, matched camera and lighting."""
import bpy,sys,json,math,bmesh
from pathlib import Path
from mathutils import Vector
src,refined,out=map(Path,sys.argv[sys.argv.index("--")+1:]);out.mkdir(exist_ok=True,parents=True)
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
def load(p):
 bpy.ops.import_scene.gltf(filepath=str(p));return [o for o in bpy.context.selected_objects if o.type=="MESH"]
old=load(src);assert old
pts=[o.matrix_world@Vector(c) for o in old for c in o.bound_box]
lo=Vector([min(v[i] for v in pts) for i in range(3)]);hi=Vector([max(v[i] for v in pts) for i in range(3)])
h=hi.z-lo.z;mid=(hi+lo)/2
scene=bpy.context.scene
world=bpy.data.worlds.new("Audit studio");world.use_nodes=True;scene.world=world
world.node_tree.nodes["Background"].inputs[0].default_value=(.16,.16,.16,1)
world.node_tree.nodes["Background"].inputs[1].default_value=.38
def aim(o,t):o.rotation_euler=(t-o.location).to_track_quat("-Z","Y").to_euler()
def area(n,d,p,s,c):
 l=bpy.data.lights.new(n,"AREA");l.energy=p*h*h;l.shape="DISK";l.size=s*h;l.color=c
 o=bpy.data.objects.new(n,l);scene.collection.objects.link(o);o.location=mid+Vector(d)*h;aim(o,mid)
# Face points +X. Use frontal key and neutral fill rather than reference-dependent colored filters.
area("Key",(2,-1.5,1.8),175,1.5,(1,.94,.87))
area("Fill",(1.7,1.6,.6),85,1.8,(.85,.92,1))
area("Rim",(-1.8,.6,1.3),240,1.0,(1,.9,.79))
cd=bpy.data.cameras.new("Matched camera");cam=bpy.data.objects.new("Matched camera",cd);scene.collection.objects.link(cam);scene.camera=cam;cd.type="ORTHO";cd.ortho_scale=h*1.14
scene.render.engine="CYCLES";scene.cycles.samples=24;scene.cycles.use_denoising=True
scene.render.resolution_x=720;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
def render(name,angle):
 a=math.radians(angle);cam.location=mid+Vector((math.cos(a)*3,math.sin(a)*3,.12))*h;aim(cam,mid)
 scene.render.filepath=str(out/name);bpy.ops.render.render(write_still=True)
def stats(objects):
 d={}
 for o in objects:
  m=o.data;m.calc_loop_triangles();bm=bmesh.new();bm.from_mesh(m)
  d[o.name]={"vertices":len(m.vertices),"triangles":len(m.loop_triangles),"nonmanifold_edges":sum(not e.is_manifold for e in bm.edges),"degenerate_faces":sum(f.calc_area()<1e-14*h*h for f in bm.faces)}
  bm.free()
 return d
before=stats(old);render("before.png",-35)
for o in old:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
new=load(refined);assert new
# Weld only coincident vertices, retaining per-loop UVs. Revert if this changes triangle count or introduces degenerates.
weld=[]
for o in new:
 m=o.data;m.calc_loop_triangles();expected=len(m.loop_triangles);bm=bmesh.new();bm.from_mesh(m);v0=len(bm.verts)
 bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=h*1e-7)
 tri=sum(max(0,len(f.verts)-2) for f in bm.faces);deg=sum(f.calc_area()<1e-14*h*h for f in bm.faces)
 if tri==expected and deg==0:
  bm.to_mesh(m);m.update();weld.append({"object":o.name,"merged_vertices":v0-len(bm.verts)})
 else:weld.append({"object":o.name,"merged_vertices":0,"reverted":True})
 bm.free()
 for p in m.polygons:p.use_smooth=True
after=stats(new)
render("after.png",-35);render("after_front.png",0);render("after_back.png",180)
bpy.ops.object.select_all(action="DESELECT")
for o in new:o.select_set(True)
bpy.context.view_layer.objects.active=new[0]
bpy.ops.export_scene.gltf(filepath=str(out/"Scavenger-R2.glb"),export_format="GLB",use_selection=True,export_animations=False)
for im in bpy.data.images:
 if im.source=="FILE" and im.size[0] and not im.packed_file:im.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(out/"Scavenger-R2.blend"))
report={"blender":bpy.app.version_string,"before":before,"after":after,"weld":weld,"rigged":False,"animation_count":0,"camera":"Matched +X front, -35 degree comparison, same light/exposure"}
(out/"blender-report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report))
