import bpy, math, sys, json, struct
from pathlib import Path
src=Path(sys.argv[sys.argv.index('--')+1])
raw=src.read_bytes(); magic,version,length=struct.unpack_from('<III',raw)
assert (magic,version,length)==(0x46546c67,2,len(raw))
n,typ=struct.unpack_from('<II',raw,12);doc=json.loads(raw[20:20+n])
assert typ==0x4e4f534a and not doc.get('extensionsRequired')
assert len(doc['skins'])==1 and len(doc['skins'][0]['joints'])==55
assert doc['images'] and all(i.get('mimeType')=='image/png' and 'bufferView' in i and 'uri' not in i for i in doc['images'])
material=next(m for m in doc['materials'] if m['name']=='Watchman_Skin')
assert 'normalTexture' in material
assert {'baseColorTexture','metallicRoughnessTexture'}<=material['pbrMetallicRoughness'].keys()
triangles=sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives'])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src.resolve()))
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
body=bpy.data.objects['Body']
assert len(rig.data.bones)==55
deps=bpy.context.evaluated_depsgraph_get()
ids=[i for i,v in enumerate(body.data.vertices) if v.co.z>1.68 and v.co.y<-.12]
assert len(ids)>30
def verts():
    ob=body.evaluated_get(deps)
    return [ob.matrix_world@ob.data.vertices[i].co for i in ids]
base=verts()
head=rig.pose.bones['head']
head.rotation_mode='XYZ';head.rotation_euler.z=math.radians(15)
bpy.context.view_layer.update()
turned=verts()
shift=max((a-b).length for a,b in zip(base,turned))
assert shift>.004
report={'triangles':triangles,'bones':len(rig.data.bones),'embeddedImages':len(doc['images']),
'unsupportedRequiredExtensions':doc.get('extensionsRequired',[]),'headPoseTest':'local Z +15° after fresh Blender import','maxFaceVertexMotionMm':round(shift*1000,3),'morphTargetsIncluded':sum(len(p.get('targets',[])) for m in doc['meshes'] for p in m['primitives'])}
src.with_name('import-report.json').write_text(json.dumps(report,indent=2))
print('NEO_WATCHMAN_ROUNDTRIP_PASS',report)
