"""Independent Blender/MPFB benchmark; never imports NEO code."""
import bpy, sys, json, importlib, math, struct
from pathlib import Path
from mathutils import Vector

extension, assets, out = map(Path, sys.argv[sys.argv.index("--")+1:])
out.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.extensions.package_install_files(filepath=str(extension.resolve()), enable_on_install=True, repo="user_default")
module = next(m for m in sys.modules if m.endswith(".mpfb") or m == "mpfb")
Human = importlib.import_module(module+".services.humanservice").HumanService
Target = importlib.import_module(module+".services.targetservice").TargetService
macro = Target.get_default_macro_info_dict()
macro.update(gender=1.0, age=0.46, muscle=0.78, weight=0.49, height=0.59, proportions=0.53)
body = Human.create_human(macro_detail_dict=macro)
body.name = "External_R1_Body"
Human.add_builtin_rig(body, "game_engine")
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
def choose(suffix, preferred):
    paths = sorted(assets.rglob("*"+suffix))
    for key in preferred:
        for p in paths:
            if key.lower() in p.name.lower():
                return p
    raise RuntimeError("No matching asset: "+str(preferred))
skin=choose(".mhmat", ["young_caucasian_male","middleage_caucasian_male","young_male"])
# Avoid painted special suit materials if a normal skin is available.
if "suit" in skin.name.lower():
    candidates=[p for p in assets.rglob("*.mhmat") if "male" in p.name.lower() and "female" not in p.name.lower() and "suit" not in p.name.lower() and "skin" in str(p.parent).lower()]
    if candidates: skin=sorted(candidates)[0]
Human.set_character_skin(str(skin),body,skin_type="GAMEENGINE")
clothing=choose(".mhclo",["male_casualsuit04","male_casualsuit01","male_casualsuit02","male_worksuit01"])
def fit(p):
    return Human.add_mhclo_asset(str(p),body,material_type="GAMEENGINE",subdiv_levels=0,set_up_rigging=True,interpolate_weights=True,import_subrig=False,import_weights=False)
fit(clothing)
extra=[]
for keys in (["low-poly","lowpoly","high-poly","highpoly"],["shoes01","shoes02"],["short01","short02"]):
    try:
        p=choose(".mhclo",keys)
        fit(p); extra.append(str(p.relative_to(assets)))
    except Exception as exc:
        print("Optional asset skipped:",str(exc))
# Commit body macro geometry; keep the rig and UVs intact.
bpy.context.view_layer.objects.active=body
body.select_set(True)
if body.data.shape_keys:
    mix=body.shape_key_add(name="Baked phenotype",from_mix=True)
    coords=[v.co.copy() for v in mix.data]
    bpy.ops.object.shape_key_remove(all=True)
    for v,co in zip(body.data.vertices,coords):v.co=co
for modifier in list(body.modifiers):
    if modifier.type=="MASK":
        bpy.ops.object.modifier_apply(modifier=modifier.name)
for o in bpy.data.objects:
    if o.type=="MESH":
        for p in o.data.polygons:p.use_smooth=True
# A simple diagnostic skeletal clip, not production mocap.
scene=bpy.context.scene
scene.render.fps=30
scene.frame_start=1;scene.frame_end=61
head=rig.pose.bones.get("head")
if head:
    head.rotation_mode="XYZ"
    for f,angle in ((1,0),(31,0.28),(61,0)):
        head.rotation_euler=(0,angle,0)
        head.keyframe_insert(data_path="rotation_euler",frame=f)
    if rig.animation_data and rig.animation_data.action:
        rig.animation_data.action.name="Head_turn_diagnostic"
scene.frame_set(1)
bpy.context.view_layer.update()
for im in bpy.data.images:
    if im.source=="FILE" and im.size[0] and im.size[1]:
        im.pack()
meshes=[o for o in bpy.data.objects if o.type=="MESH"]
bpy.ops.object.select_all(action="DESELECT")
for o in meshes+[rig]:o.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(out/"character.glb"),export_format="GLB",use_selection=True,export_animations=True,export_yup=True)
# Measure exported GLB rather than infer runtime metrics from Blender.
data=(out/"character.glb").read_bytes()
length,kind=struct.unpack_from("<II",data,12)
assert kind==0x4e4f534a
g=json.loads(data[20:20+length])
acc=g["accessors"]
prims=[p for m in g["meshes"] for p in m["primitives"]]
tri=sum((acc[p["indices"]]["count"] if "indices" in p else acc[p["attributes"]["POSITION"]]["count"])//3 for p in prims if p.get("mode",4)==4)
report={"blender":bpy.app.version_string,"source":"MakeHuman MPFB CC0 system assets","macro":macro,"skin":str(skin.relative_to(assets)),"clothing":str(clothing.relative_to(assets)),"optional_assets":extra,"stored_triangles":tri,"mesh_count":len(g["meshes"]),"material_count":len(g.get("materials",[])),"images":len(g.get("images",[])),"skins":len(g.get("skins",[])),"joints_per_skin":[len(s["joints"]) for s in g.get("skins",[])],"animations":[{"name":a.get("name"),"channels":len(a["channels"])} for a in g.get("animations",[])],"glb_bytes":len(data)}
assert tri>1000 and report["skins"]>0 and report["images"]>0,report
(out/"report.json").write_text(json.dumps(report,indent=2))
# Studio renders, using real mesh, not a generated image.
points=[o.matrix_world@Vector(c) for o in meshes for c in o.bound_box]
lo=Vector(tuple(min(v[i] for v in points) for i in range(3)))
hi=Vector(tuple(max(v[i] for v in points) for i in range(3)))
h=hi.z-lo.z
assert h>0
mid=(lo+hi)/2
def aim(obj,target):obj.rotation_euler=(target-obj.location).to_track_quat("-Z","Y").to_euler()
def area(name,location,power,size,color):
    d=bpy.data.lights.new(name,"AREA");d.energy=power;d.shape="DISK";d.size=size;d.color=color
    o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=location;aim(o,mid)
world=bpy.data.worlds.new("Neutral studio");scene.world=world;world.use_nodes=True
world.node_tree.nodes["Background"].inputs[0].default_value=(.09,.11,.14,1)
world.node_tree.nodes["Background"].inputs[1].default_value=.45
area("Key",mid+Vector((-1.4,-2,1.3))*h,550*h*h,1.5*h,(1,.88,.78))
area("Fill",mid+Vector((1.5,-1.7,.6))*h,230*h*h,1.8*h,(.72,.84,1))
area("Rim",mid+Vector((.4,1.2,1.2))*h,400*h*h,h,(.85,.94,1))
camd=bpy.data.cameras.new("Audit camera");cam=bpy.data.objects.new("Audit camera",camd);scene.collection.objects.link(cam);scene.camera=cam
camd.type="ORTHO";camd.ortho_scale=h*1.15
scene.render.engine="CYCLES";scene.cycles.samples=16;scene.cycles.use_denoising=True
scene.render.resolution_x=720;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
def render(name,target,direction,scale):
    cam.location=target+Vector(direction)*h;aim(cam,target);camd.ortho_scale=scale
    scene.render.filepath=str(out/name);bpy.ops.render.render(write_still=True)
render("front.png",mid,(0,-3,.03),h*1.18)
render("three_quarter.png",mid,(1.8,-3,.13),h*1.18)
render("head.png",Vector((mid.x,mid.y,hi.z-h*.10)),(.7,-3,.03),h*.31)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"character.blend"))
print(json.dumps(report,indent=2))
