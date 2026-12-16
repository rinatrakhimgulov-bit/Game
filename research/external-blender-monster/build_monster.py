"""Independent Blender/MPFB benchmark; never imports NEO code."""
import bpy, sys, json, importlib, math, struct, numpy as np
from mathutils.kdtree import KDTree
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
macro.update(gender=1.0, age=0.57, muscle=0.96, weight=0.56, height=0.75, proportions=0.64)
body = Human.create_human(macro_detail_dict=macro)
body.name = "Distorted_R1_Body"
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
clothing=choose(".mhclo",["male_jeans","male_pants","male_shorts","male_underwear","male_casualsuit04"])
def fit(p):
    return Human.add_mhclo_asset(str(p),body,material_type="GAMEENGINE",subdiv_levels=0,set_up_rigging=True,interpolate_weights=True,import_subrig=False,import_weights=False)
fit(clothing)
extra=[]
for keys in (["low-poly","lowpoly","high-poly","highpoly"],["shoes01","shoes02"]):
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

# Original mutant morphology on the MakeHuman anatomy, preserving skin weights.
bpy.context.view_layer.update()
objects=[o for o in bpy.data.objects if o.type=="MESH"]
points=[o.matrix_world@v.co for o in objects for v in o.data.vertices]
floor=min(v.z for v in points); ceiling=max(v.z for v in points); h=ceiling-floor
assert h>0
def gauss(t,m,w):
    return math.exp(-((t-m)/w)**2)
def deform(p,face=True):
    x,y,z=p
    t=(z-floor)/h
    a=abs(x)/h
    arm=min(1,max(0,(a-.095)/.16))*gauss(t,.66,.23)
    x*=1+.24*gauss(t,.76,.14)+.18*arm
    z+=h*(.037*gauss(t,.94,.13)-.035*arm)
    y-=h*.035*gauss(t,.83,.15)
    if face:
        q=abs(p.x)/h
        front=max(0,min(1,(-p.y/h+.01)/.055))
        # Broad angular mandible, narrow temples, pronounced orbital ridges.
        x*=1+.40*gauss(t,.87,.026)-.17*gauss(t,.955,.022)
        y-=h*front*(.025*gauss(t,.88,.023)+.014*gauss(t,.944,.009))
        y+=h*front*.012*gauss(t,.932,.008)*gauss(q,.021,.014)
        z+=h*.018*gauss(t,.975,.035)
        # lateral ears drawn into points
        x*=1+.22*gauss(t,.928,.025)*min(1,max(0,(q-.027)/.019))
    return Vector((x,y,z))
for o in objects:
    M=o.matrix_world.copy(); inv=M.inverted()
    for v in o.data.vertices:
        v.co=inv@deform(M@v.co)
    o.data.update()
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True); bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode="EDIT")
R=rig.matrix_world.copy(); Ri=R.inverted()
positions={b.name:(Ri@deform(R@b.head,False),Ri@deform(R@b.tail,False),b.use_connect) for b in rig.data.edit_bones}
for b in rig.data.edit_bones:b.use_connect=False
for b in rig.data.edit_bones:
    b.head,b.tail=positions[b.name][:2]
for b in rig.data.edit_bones:
    if positions[b.name][2] and b.parent and (b.head-b.parent.tail).length<1e-5:b.use_connect=True
bpy.ops.object.mode_set(mode="OBJECT")
bpy.context.view_layer.update()
# Recolor the actual UV textures, not a rendered image. Preserve freckles/skin shading.
def recolor(mat,kind):
    if not mat or not mat.use_nodes:return
    nodes=mat.node_tree.nodes; links=mat.node_tree.links
    bs=next((n for n in nodes if n.type=="BSDF_PRINCIPLED"),None)
    if not bs:return
    socket=bs.inputs["Base Color"]
    node=socket.links[0].from_node if socket.is_linked else None
    if node and node.type=="TEX_IMAGE" and node.image and node.image.size[0]>0:
        im=node.image; w,hh=im.size
        pixels=np.empty(w*hh*4,dtype=np.float32); im.pixels.foreach_get(pixels)
        px=pixels.reshape(hh,w,4); old=px[:,:,:3].copy()
        luminance=old[:,:,0]*.30+old[:,:,1]*.59+old[:,:,2]*.11
        if kind=="skin":
            xx=np.linspace(0,2*np.pi,w,dtype=np.float32)[None,:]
            yy=np.linspace(0,2*np.pi,hh,dtype=np.float32)[:,None]
            noise=(np.sin(xx*13+np.sin(yy*19))*np.sin(yy*17+np.cos(xx*11))+.35*np.sin(xx*71+yy*49)+.13*np.cos(xx*211-yy*179))
            factor=np.clip(.73+noise*.11,.48,.96)
            px[:,:,:3]=np.clip(luminance[:,:,None]*factor[:,:,None]*np.array([.56,.68,.59],dtype=np.float32)+np.array([.015,.022,.018],dtype=np.float32),0,1)
        elif kind=="eye":
            # Keep sclera, transform the colored iris to tarnished amber.
            mask=(np.max(old,axis=2)-np.min(old,axis=2))>.08
            px[:,:,:3]=np.where(mask[:,:,None],np.clip(luminance[:,:,None]*np.array([1.5,.87,.30]),0,1),old*.67)
        else:
            px[:,:,:3]=np.clip(luminance[:,:,None]*np.array([.24,.23,.19],dtype=np.float32),0,1)
        new=bpy.data.images.new("Mutant_"+kind+"_"+im.name,width=w,height=hh,alpha=True)
        new.colorspace_settings.name=im.colorspace_settings.name
        new.pixels.foreach_set(pixels);new.update();new.pack();node.image=new
    else:
        socket.default_value={"skin":(.22,.29,.23,1),"eye":(.6,.27,.04,1),"cloth":(.055,.047,.034,1)}[kind]
    bs.inputs["Roughness"].default_value=.73 if kind=="skin" else .28 if kind=="eye" else .87
    if kind=="skin" and "Subsurface Weight" in bs.inputs:bs.inputs["Subsurface Weight"].default_value=.055
for o in objects:
    kind="skin" if o==body else "eye" if "low-poly" in o.name or "lowpoly" in o.name else "cloth"
    for mat in o.data.materials:recolor(mat,kind)
# Skin microrelief for actual Blender render; export is still standard PBR.
skinmat=body.data.materials[0]
if skinmat and skinmat.use_nodes:
    n=skinmat.node_tree.nodes; L=skinmat.node_tree.links
    bs=next((a for a in n if a.type=="BSDF_PRINCIPLED"),None)
    if bs and not bs.inputs["Normal"].is_linked:
        # A UV normal texture, baked numerically, survives GLB export.
        sz=512
        u=np.linspace(0,2*np.pi,sz,dtype=np.float32)
        X,Y=np.meshgrid(u,u)
        q=.21*np.sin(55*X+31*Y)+.13*np.cos(91*Y-71*X)+.07*np.sin(113*X-151*Y)
        dy,dx=np.gradient(q); N=np.stack((-dx*2,-dy*2,np.ones_like(q)),axis=2)
        N/=np.linalg.norm(N,axis=2,keepdims=True)
        pix=np.concatenate((N*.5+.5,np.ones((sz,sz,1),dtype=np.float32)),axis=2).astype(np.float32)
        im=bpy.data.images.new("Mutant_skin_micro_normal",width=sz,height=sz,alpha=True)
        im.colorspace_settings.name="Non-Color";im.pixels.foreach_set(pix.ravel());im.update();im.pack()
        tex=n.new("ShaderNodeTexImage");tex.image=im
        normal=n.new("ShaderNodeNormalMap");normal.inputs["Strength"].default_value=.46
        L.new(tex.outputs["Color"],normal.inputs["Color"]);L.new(normal.outputs["Normal"],bs.inputs["Normal"])
# Curved keratin/bone growths are actual skinned meshes.
hornmat=bpy.data.materials.new("Weathered keratin");hornmat.use_nodes=True
pbs=hornmat.node_tree.nodes.get("Principled BSDF")
pbs.inputs["Base Color"].default_value=(.105,.075,.045,1);pbs.inputs["Roughness"].default_value=.62
bodypoints=[body.matrix_world@v.co for v in body.data.vertices]
tree=KDTree(len(bodypoints))
for i,p in enumerate(bodypoints):tree.insert(p,i)
tree.balance()
def growth(name,path,radius,bone):
    verts=[];faces=[]; rings=9; sides=9
    for j in range(rings):
        t=j/(rings-1)
        p=(1-t)**2*path[0]+2*t*(1-t)*path[1]+t*t*path[2]
        tangent=(2*(1-t)*(path[1]-path[0])+2*t*(path[2]-path[1])).normalized()
        a=tangent.cross(Vector((0,1,0)))
        if a.length<.05:a=tangent.cross(Vector((1,0,0)))
        a.normalize();b=tangent.cross(a).normalized()
        r=radius*((1-t)**.82)*(.91+.09*math.cos(j*2.7))+.00045*h
        for k in range(sides):
            ang=2*math.pi*k/sides; verts.append(p+r*(math.cos(ang)*a+math.sin(ang)*b))
    for j in range(rings-1):
        for k in range(sides):
            a=j*sides+k;b=j*sides+(k+1)%sides
            faces.append((a,b,b+sides,a+sides))
    faces.extend([tuple(range(sides-1,-1,-1)),tuple(range((rings-1)*sides,rings*sides))])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);o.data.materials.append(hornmat)
    for p in mesh.polygons:p.use_smooth=True
    vg=o.vertex_groups.new(name=bone);vg.add(list(range(len(verts))),1.0,"REPLACE")
    mod=o.modifiers.new("Skin to skeleton","ARMATURE");mod.object=rig
    return o
def anchor(p):
    co,idx,dist=tree.find(Vector(p));return co
for sign,side in ((1,"l"),(-1,"r")):
    # Paired cranial horns, asymmetrically curved, starting inside the skull.
    origin=anchor((sign*.036*h,-.006*h,floor+.995*h))
    root=origin+Vector((-sign*.004*h,0,-.006*h))
    growth("Cranial_growth_"+side,[root,root+Vector((sign*.052*h,.015*h,.044*h)),root+Vector((sign*.072*h,.045*h,(.083 if sign==1 else .068)*h))],.020*h,"head")
    # Small claw tips following the terminal finger bones.
    for finger in ("index","middle","ring","pinky","thumb"):
        bn=finger+"_03_"+side; b=rig.data.bones.get(bn)
        if b:
            A=rig.matrix_world@b.head_local; B=rig.matrix_world@b.tail_local
            d=(B-A).normalized()
            base=anchor(B)
            if (base-B).length<.032*h:
                growth("Claw_"+bn,[base-d*.008*h,base+d*.012*h,base+d*.027*h+Vector((0,-.004*h,-.006*h))],.0053*h,bn)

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
area("Key",mid+Vector((-1.4,-2,1.3))*h,140*h*h,1.5*h,(1,.88,.78))
area("Fill",mid+Vector((1.5,-1.7,.6))*h,55*h*h,1.8*h,(.72,.84,1))
area("Rim",mid+Vector((.4,1.2,1.2))*h,200*h*h,h,(.85,.94,1))
camd=bpy.data.cameras.new("Audit camera");cam=bpy.data.objects.new("Audit camera",camd);scene.collection.objects.link(cam);scene.camera=cam
camd.type="ORTHO";camd.ortho_scale=h*1.15
scene.render.engine="CYCLES";scene.cycles.samples=20;scene.cycles.use_denoising=True
scene.render.resolution_x=840;scene.render.resolution_y=1050;scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
def render(name,target,direction,scale):
    cam.location=target+Vector(direction)*h;aim(cam,target);camd.ortho_scale=scale
    scene.render.filepath=str(out/name);bpy.ops.render.render(write_still=True)
render("front.png",mid,(0,-3,.03),h*1.18)
render("three_quarter.png",mid,(1.8,-3,.13),h*1.18)
render("head.png",Vector((mid.x,mid.y,hi.z-h*.17)),(.7,-3,.03),h*.43)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"character.blend"))
print(json.dumps(report,indent=2))
