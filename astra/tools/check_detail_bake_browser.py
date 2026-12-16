"""Use the built U1 menus and round-trip the actual browser download."""
import io
import json
import os
import re
import shutil
import struct
import sys
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright


@contextmanager
def serve(root):
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f'http://127.0.0.1:{server.server_port}'
    finally:
        server.shutdown()
        server.server_close()


def read_glb(path):
    data = path.read_bytes()
    assert struct.unpack_from('<III', data) == (0x46546c67, 2, len(data)), path
    size, tag = struct.unpack_from('<II', data, 12)
    assert tag == 0x4e4f534a, path
    bin_size, bin_tag = struct.unpack_from('<II', data, 20 + size)
    assert bin_tag == 0x004e4942 and 28 + size + bin_size == len(data), path
    return json.loads(data[20:20 + size]), data[28 + size:]


def verify_detail(path, node, anchor):
    doc, binary = read_glb(path)
    names = {n.get('name'): n for n in doc['nodes']}
    assert anchor in names and node in names, names.keys()
    primitive, = doc['meshes'][names[node]['mesh']]['primitives']
    assert doc['accessors'][primitive['indices']]['count'] == 512 * 3
    assert {'POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0'} <= primitive['attributes'].keys()
    texinfo = doc['materials'][primitive['material']]['normalTexture']
    img = doc['images'][doc['textures'][texinfo['index']]['source']]
    view = doc['bufferViews'][img['bufferView']]
    offset = view.get('byteOffset', 0)
    with Image.open(io.BytesIO(binary[offset:offset + view['byteLength']])) as png:
        assert png.size == (256, 256)
        rgb = png.convert('RGB')
    assert len(set(rgb.getdata())) > 32, 'Map must contain varying normals'
    return doc, names, rgb


def array(path, attr, mesh_name):
    doc, binary = read_glb(path)
    node = next(n for n in doc['nodes'] if n.get('name') == mesh_name)
    primitive, = doc['meshes'][node['mesh']]['primitives']
    accessor = doc['accessors'][primitive['indices'] if attr == 'indices' else primitive['attributes'][attr]]
    view = doc['bufferViews'][accessor['bufferView']]
    dims = {'VEC3': 3, 'SCALAR': 1}[accessor['type']]
    fmt = '<' + dims * {5123: 'H', 5125: 'I', 5126: 'f'}[accessor['componentType']]
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    stride = view.get('byteStride', struct.calcsize(fmt))
    return [struct.unpack_from(fmt, binary, start + i * stride) for i in range(accessor['count'])]


def wait_status(page, element, message):
    page.wait_for_function(
        "([id, prefix]) => document.getElementById(id)?.textContent.includes(prefix)",
        arg=[element, message],
    )


def download(page, selector, path):
    with page.expect_download() as downloaded:
        page.locator(selector).click()
    downloaded.value.save_as(path)


def main():
    out, inputs, pipeline = map(lambda x: Path(x).resolve(), sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    root = Path(sys.argv[4]).resolve() if len(sys.argv) > 4 else Path(__file__).resolve().parents[1] / 'dist-engine'
    with serve(str(root)) as url, sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.getenv('NEO_TEST_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome'),
            args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        )
        page = browser.new_page(viewport={'width': 1180, 'height': 850}, accept_downloads=True)
        page.set_default_timeout(45000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url + '/engine.html')
        page.locator('a[href="studio/detail-bake.html"]').click()
        # Bake the neutral component through the same controls a user sees.
        page.locator('#bake-low').set_input_files(inputs / 'target.glb')
        page.locator('#bake-high').set_input_files(inputs / 'source.glb')
        page.locator('#bake-cage').fill('0.029')
        page.locator('#bake-run').click()
        wait_status(page, 'status', 'Готово.')
        assert '100.0%' in page.locator('#bake-stats').inner_text()
        assert '512' in page.locator('#bake-stats').inner_text()
        for state in ('before', 'after'):
            page.locator('#bake-' + state).click()
            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            page.locator('#view').screenshot(path=out / (state + '.png'))
        with Image.open(out / 'before.png') as before, Image.open(out / 'after.png') as after:
            assert ImageChops.difference(before.convert('RGB'), after.convert('RGB')).getbbox(), 'No visible change'
        baked = out / 'neo-baked-detail.glb'
        # Export even while the preview is Before: the output still needs the baked texture.
        page.locator('#bake-before').click()
        download(page, '#bake-glb', baked)
        _, _, original_map = verify_detail(baked, 'target', 'NEO_ATTACH')
        assert array(inputs / 'target.glb', 'indices', 'target') == array(baked, 'indices', 'target')
        source_positions = array(inputs / 'target.glb', 'POSITION', 'target')
        baked_positions = array(baked, 'POSITION', 'target')
        assert len(source_positions) == len(baked_positions)
        assert all(abs(a - b) < 1e-6 for src, dst in zip(source_positions, baked_positions) for a, b in zip(src, dst))

        # Assemble using the file just downloaded, with a pre-existing validation rig and animated face.
        page.locator('a[href="head.html#character-assembly"]').click()
        page.wait_for_function('window.astraHead && astraHead.model.segments.length===3')
        page.locator('details#character-assembly').evaluate("e => e.open=true")
        recipe = out / 'roundtrip-recipe.json'
        recipe.write_text(json.dumps({'schema': 'neo.character-assembly/1', 'rig': 'rig.glb', 'parts': [
            {'id': 'pad', 'socket': 'socket_armor', 'anchor': 'NEO_ATTACH', 'file': baked.name},
            {'id': 'face', 'socket': 'socket_head', 'anchor': 'NEO_ATTACH', 'file': 'human-head.glb'},
        ]}))
        page.locator('#neo-assembly-restore').set_input_files([
            recipe, pipeline / 'assembled/rig.glb', baked, pipeline / 'heads/human-head.glb',
        ])
        wait_status(page, 'neo-assembly-status', 'Рецепт загружен')
        page.locator('#neo-assembly-build').click()
        wait_status(page, 'neo-assembly-status', 'Готово:')
        final = out / 'neo-assembled-baked.glb'
        download(page, '#neo-assembly-save', final)
        doc, names, final_map = verify_detail(final, 'pad__target', 'pad__NEO_ATTACH')
        assert not ImageChops.difference(original_map, final_map).getbbox(), 'Embedded map changed during assembly'
        assert len(doc['skins']) == 1
        assert {'body_sway', 'face__jaw_open_close'} <= {a['name'] for a in doc['animations']}
        mount = doc['nodes'].index(names['pad__mount'])
        assert mount in names['socket_armor']['children']
        # Repeat through the in-engine transfer, without manually opening the baked file.
        page.goto(url + '/engine.html')
        page.locator('a[href="studio/detail-bake.html"]').click()
        page.locator('#bake-low').set_input_files(inputs / 'target.glb')
        page.locator('#bake-high').set_input_files(inputs / 'source.glb')
        page.locator('#bake-cage').fill('0.029')
        page.locator('#bake-run').click()
        wait_status(page, 'status', 'Готово.')
        page.locator('#bake-transfer').click()
        page.wait_for_url(re.compile(r'/studio/head\.html(?:[?#]|$)'))
        wait_status(page, 'neo-assembly-status', 'Деталь из запекания загружена')
        page.locator('#neo-rig').set_input_files(pipeline / 'assembled/rig.glb')
        wait_status(page, 'neo-assembly-status', 'Основа:')
        slot = page.locator('#neo-parts select')
        assert slot.count() == 1, 'Transfer must replace the initial empty row, not add a blank row'
        slot.select_option('socket_armor')
        page.locator('#neo-assembly-build').click()
        wait_status(page, 'neo-assembly-status', 'Готово:')
        transferred = out / 'neo-direct-transfer.glb'
        download(page, '#neo-assembly-save', transferred)
        _, _, direct_map = verify_detail(transferred, 'part1__target', 'part1__NEO_ATTACH')
        assert not ImageChops.difference(original_map, direct_map).getbbox()
        page.reload()
        page.wait_for_function('window.astraHead && astraHead.model.segments.length===3')
        assert not page.locator('#neo-parts small').first.inner_text(), 'Transfer must be consumed once'
        assert not errors, errors
        browser.close()
        (out / 'result.json').write_text(json.dumps({
            'triangles': 512, 'coverage_percent': 100, 'normal_map_size': 256,
            'embedded_map_pixel_exact': True, 'socket': 'socket_armor',
            'animations': ['body_sway', 'face__jaw_open_close'],
        }, indent=2))
        print('NEO_DETAIL_ASSEMBLY_BROWSER_PASS: 512 triangles, pixel-exact normal map, animated rig and face')


if __name__ == '__main__':
    main()
