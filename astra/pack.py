"""Repack Quaternius GLBs onto one rig. Run only when importing new parts."""
import json
from pathlib import Path
import struct
import sys

source = Path(sys.argv[1])
assets = Path(__file__).parent / "assets"
clips = {"Idle_Sword", "Idle", "Sword_Slash", "Punch_Right", "Punch_Left",
         "Death", "HitRecieve", "Interact", "Wave"}


def load(name):
    data = (source / (name + ".glb")).read_bytes()
    end = 20 + struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:end]), data[end+8:]


def chunk(tag, data, fill=b'\0'):
    data += fill * (-len(data) % 4)
    return struct.pack("<I", len(data)) + tag + data


def write(name, model, buf):
    model['buffers'] = [{'byteLength': len(buf)}]
    meta = json.dumps(model, separators=(',', ':')).encode()
    body = chunk(b'JSON', meta, b' ') + chunk(b'BIN\0', buf)
    (assets / name).write_bytes(struct.pack('<4sII', b'glTF', 2, len(body)+12) + body)


base, _ = load("aAdventurer")
rig = base['skins'][0]
joint_count = len(rig['joints'])
nodes = base['nodes'][:joint_count]
def export(name, selected, animations=False):
    """Emit independent glTF files, all using the same joint indices and rest pose."""
    root = {'name': 'CharacterArmature', 'children': [rig['joints'][0]]}
    out = dict(asset=base['asset'], scenes=[dict(nodes=[joint_count])], scene=0,
               nodes=nodes+[root], materials=[], meshes=[], animations=[], skins=[],
               accessors=[], bufferViews=[])
    buf = bytearray()
    views = {}
    for outfit, slots in selected.items():
        model, binary = load("a"+outfit)
        copied = {}

        def copy_accessor(i):
            if i in copied:
                return copied[i]
            a = model['accessors'][i].copy()
            v = model['bufferViews'][a['bufferView']]
            start = v.get('byteOffset', 0)
            payload = binary[start:start+v['byteLength']]
            if payload not in views:
                views[payload] = len(out['bufferViews'])
                out['bufferViews'].append(dict(v, byteOffset=len(buf)))
                buf.extend(payload)
                buf.extend(b'\0' * (-len(buf) % 4))
            a['bufferView'] = views[payload]
            copied[i] = len(out['accessors'])
            out['accessors'].append(a)
            return copied[i]

        skin = model['skins'][0]
        if model['nodes'][:joint_count] != nodes or skin['joints'] != rig['joints']:
            raise ValueError(f"{outfit}: incompatible bind pose or joint indices")
        if animations:
            for clip in model['animations']:
                if clip['name'] in clips:
                    for sampler in clip['samplers']:
                        for key in ('input', 'output'):
                            sampler[key] = copy_accessor(sampler[key])
                    out['animations'].append(clip)
            if {c['name'] for c in out['animations']} != clips:
                raise ValueError("Missing required clips")
            continue
        bind = copy_accessor(skin['inverseBindMatrices'])
        if not out['skins']:
            out['skins'].append(dict(skin, inverseBindMatrices=bind))
        elif out['accessors'][bind] != out['accessors'][out['skins'][0]['inverseBindMatrices']]:
            raise ValueError(f"{outfit}: different inverse bind matrices")
        for slot in slots:
            n, = [n for n in model['nodes'] if n['name'].endswith('_'+slot)]
            mesh = model['meshes'][n['mesh']]
            mesh['name'] = n['name']
            root['children'].append(len(out['nodes']))
            out['nodes'].append(dict(n, mesh=len(out['meshes'])))
            out['meshes'].append(mesh)
            for p in mesh['primitives']:
                m = model['materials'][p['material']]
                p['material'] = len(out['materials'])
                out['materials'].append(dict(m, name=n['name']+'_'+m['name']))
                p['indices'] = copy_accessor(p['indices'])
                p['attributes'] = {k: copy_accessor(i) for k, i in p['attributes'].items()
                                   if k in ('POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0')}

    for key in ('skins', 'animations', 'materials', 'meshes'):
        if not out[key]:
            del out[key]
    write(name, out, buf)


export("characters/survivor.glb", {"Adventurer": ["Head", "Legs", "Feet"], "Beach": ["Body"]})
export("enemies/sentinel.glb", {"Punk": ["Head", "Body", "Legs", "Feet"]})
export("equipment/outfits.glb", {"Adventurer": ["Body"], "Casual_2": ["Body"],
                                "Swat": ["Body", "Head", "Feet", "Legs"]})
export("animations/humanoid.glb", {"Adventurer": []}, animations=True)

# Standardize prop origin at the centre of its grip material, long axis +Y.
for item, length in [('Knife', .54), ('Dagger', .78)]:
    model, binary = load(item)
    obj, = [n for n in model['nodes'] if 'mesh' in n]
    bounds = {model['materials'][p['material']]['name']:
              model['accessors'][p['attributes']['POSITION']]
              for p in model['meshes'][obj['mesh']]['primitives']}
    grip = bounds['DarkWood']
    center = (grip['min'][2]+grip['max'][2])/2
    scale = length / (max(a['max'][2] for a in bounds.values()) -
                      min(a['min'][2] for a in bounds.values()))
    obj['scale'] = [scale] * 3
    obj['translation'] = [0, -center*scale, 0]
    write("weapons/"+item.lower()+'.glb', model, binary)
