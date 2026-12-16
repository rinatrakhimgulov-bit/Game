"""Conservative cleanup of exact Tripo original; render a controlled before/after."""
import bpy, bmesh, sys, json, hashlib, math
from pathlib import Path
from mathutils import Vector
src,out=map(Path,sys.argv[sys.argv.index("--")+1:])
out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(src.read_bytes()).hexdigest()=="685531604e35bd2e0039ddd64ef3fe4662dd7724ab798b32b4b3abaab17f5ccf"
bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(src))
objects=[o for o in bpy.context.scene.objects if o.type=="MESH"]
assert objects
for o in objects: o.name="Scavenger_"+o.name
points=[o.matrix_world@Vector(c) for o in objects for c in o.bound_box]
lo=Vector(tuple(min(v[i] for v in points) for i in range(3)));hi=Vector(tuple(max(v[i] for v in points) for i in range(3)))
h=hi.z-lo.z;mid=(lo+hi)/2
assert h>0
scene=bpy.context.scene
world=bpy.data.worlds.new("Neutral audit studio");scene.world=world;world.use_nodes=True
world.node_tree.nodes["Background"].inputs[0].default_value=(.16,.16,.16,1)
world.node_tree.nodes["Background"].inputs[1].default_value=.38
def aim(o,t):o.rotation_euler=(t-o.location).to_track_quat("-Z","Y").to_euler()
def area(n,d,p,s,c):
 l=bpy.data.lights.new(n,"AREA");l.energy=p*h*h;l.shape="DISK";l.size=s*h;l.color=c
 o=bpy.data.objects.new(n,l);scene.collection.objects.link(o);o.location=mid+Vector(d)*h;aim(o,mid)
area("Key",(-1.5,-2,1.8),175,1.5,(1,.91,.83))
area("Fill",(1.6,-1.7,.6),85,1.8,(.77,.87,1))
area("Rim",(.6,1.8,1.3),240,1.0,(1,.87,.7))
camd=bpy.data.cameras.new("Locked audit camera");cam=bpy.data.objects.new("Locked audit camera",camd);scene.collection.objects.link(cam);scene.camera=cam
camd.type="ORTHO";camd.ortho_scale=h*1.14
scene.render.engine="CYCLES";scene.cycles.samples=24;scene.cycles.use_denoising=True
scene.render.resolution_x=720;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
def render(name,angle):
 a=math.radians(angle);cam.location=mid+Vector((math.sin(a)*3,-math.cos(a)*3,.12))*h;aim(cam,mid)
 scene.render.filepath=str(out/name);bpy.ops.render.render(write_still=True)
def stats(o):
 m=o.data;m.calc_loop_triangles()
 bm=bmesh.new();bm.from_mesh(m)
 d={"vertices":len(m.vertices),"triangles":len(m.loop_triangles),"loose_vertices":sum(not v.link_edges for v in bm.verts),"zero_area_faces":sum(f.calc_area()<1e-14*h*h for f in bm.faces),"boundary_edges":sum(e.is_boundary for e in bm.edges),"nonmanifold_edges":sum(not e.is_manifold for e in bm.edges)}
 bm.free();return d
before={o.name:stats(o) for o in objects}
render("before.png",35)
changes=[]
for o in objects:
 # Preserve UV layout, material textures, actual silhouette, and intentional open cloth edges.
 # Clean only disconnected geometry and genuinely degenerate faces. Avoid global remesh/smoothing.
 m=o.data;bm=bmesh.new();bm.from_mesh(m)
 deg=[f for f in bm.faces if f.calc_area()<1e-14*h*h]
 if deg:bmesh.ops.delete(bm,geom=deg,context="FACES")
 loose=[v for v in bm.verts if not v.link_edges]
 if loose:bmesh.ops.delete(bm,geom=loose,context="VERTS")
 if deg or loose:bm.to_mesh(m);m.update()
 bm.free()
 for p in m.polygons:p.use_smooth=True
 changes.append({"object":o.name,"removed_degenerate_faces":len(deg),"removed_loose_vertices":len(loose)})
# Retain the actual texture maps; apply a restrained correction to the normal map strength.
# A material edit is deliberately reversible. Do not invent anatomy or replace the model.
materials=[]
for mat in {m for o in objects for m in o.data.materials if m}:
 if not mat.use_nodes:continue
 for node in mat.node_tree.nodes:
  if node.type=="NORMAL_MAP":
   old=node.inputs["Strength"].default_value;node.inputs["Strength"].default_value=min(1.0,old*1.12)
   materials.append({"name":mat.name,"normal_strength_before":old,"normal_strength_after":node.inputs["Strength"].default_value})
# Adjust lighting in neither image. Export model only, not studio objects.
render("after.png",35)
render("after_front.png",0)
render("after_back.png",180)
bpy.ops.object.select_all(action="DESELECT")
for o in objects:o.select_set(True)
bpy.context.view_layer.objects.active=objects[0]
bpy.ops.export_scene.gltf(filepath=str(out/"scavenger-cleanup.glb"),export_format="GLB",use_selection=True,export_animations=False)
for im in bpy.data.images:
 if im.source=="FILE" and im.size[0] and not im.packed_file:im.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(out/"scavenger-cleanup.blend"))
after={o.name:stats(o) for o in objects}
report={"original_sha256":hashlib.sha256(src.read_bytes()).hexdigest(),"blender":bpy.app.version_string,"before":before,"after":after,"changes":changes,"materials":materials,"limitations":"Conservative cleanup and smooth shading only. No new anatomy, retopology, skeleton, or combat animation. No claim of visual improvement until reviewed."}
(out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
