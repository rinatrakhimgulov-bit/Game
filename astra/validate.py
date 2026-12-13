"""Check the exact modular GLB contract used by Astra's current loader."""
import json
from pathlib import Path
import struct

assets = Path(__file__).resolve().parent / 'assets'


def load(path):
    data = (assets / path).read_bytes()
    if struct.unpack_from('<4sII', data) != (b'glTF', 2, len(data)):
        raise ValueError(f'{path}: invalid GLB 2.0')
    end = 20 + struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:end])
    if any('uri' in obj for kind in ('buffers', 'images') for obj in doc.get(kind, [])):
        raise ValueError(f'{path}: external dependencies')
    return doc, data[end+8:]


def rig(path, parts):
    doc, data = load(path)
    skin, = doc['skins']
    joints = skin['joints']
    nodes = doc['nodes']
    root, = [node for node in nodes if node['name'] == 'CharacterArmature']
    slots = {nodes[i]['name'] for i in root['children'] if 'mesh' in nodes[i]}
    if len(joints) != 62 or not parts <= slots or nodes[joints[0]]['name'] != 'Root':
        raise ValueError(f'{path}: joint count, root or regions differ, missing {parts - slots}')
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            if not {'POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0'} <= primitive['attributes'].keys():
                raise ValueError(f"{path}: missing attributes in {mesh['name']}")
    acc = doc['accessors'][skin['inverseBindMatrices']]
    view = doc['bufferViews'][acc['bufferView']]
    start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    return nodes[:62], joints, data[start:start+62*64]


reference = rig('characters/survivor.glb', {'Adventurer_Head', 'Beach_Body', 'Adventurer_Legs', 'Adventurer_Feet'})
regions = {'Head', 'Body', 'Legs', 'Feet'}
for path, parts in [
    ('enemies/sentinel.glb', {'Punk_'+s for s in regions}),
    ('equipment/outfits.glb', {'Swat_'+s for s in regions} | {'Adventurer_Body', 'Casual2_Body'}),
]:
    if rig(path, parts) != reference:
        raise ValueError(f'{path}: incompatible rest pose, joint order or inverse bind matrices')
motion, _ = load('animations/humanoid.glb')
required = {'Idle_Sword', 'Idle', 'Sword_Slash', 'Punch_Right', 'Punch_Left',
            'Death', 'HitRecieve', 'Interact', 'Wave'}
if motion['nodes'][:62] != reference[0] or not required <= {a['name'] for a in motion['animations']}:
    raise ValueError('Missing motion or incompatible target skeleton')
for name in ('knife', 'dagger'):
    prop, _ = load(f'weapons/{name}.glb')
    if 'skins' in prop or not prop.get('meshes'):
        raise ValueError(f'{name}: expected rigid prop')
print('Astra: compatible rigs, parts, motions and props')
