"""Adapter contract tests; fixture is synthetic, never a generated character."""
from pathlib import Path
import tempfile
import unittest
import io
import json
import struct
import sys
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from external_glb import stage,write_glb,read_glb

def fixture(path,**material):
    binary=struct.pack("<9f3H6f",0,0,0,1,0,0,0,1,0,0,1,2,0,0,1,0,0,1)
    # Pad the index buffer before the UV floats for glTF alignment.
    binary=binary[:42]+b"\0\0"+binary[42:]
    buf=io.BytesIO()
    Image.new("RGB",(2,2),(31,128,64)).save(buf,format="PNG")
    png=buf.getvalue()
    offset=len(binary)
    binary+=png
    doc={"asset":{"version":"2.0"},"buffers":[{"byteLength":len(binary)}],
         "bufferViews":[{"buffer":0,"byteOffset":0,"byteLength":36},
                        {"buffer":0,"byteOffset":36,"byteLength":6},
                        {"buffer":0,"byteOffset":44,"byteLength":24},
                        {"buffer":0,"byteOffset":offset,"byteLength":len(png)}],
         "accessors":[{"bufferView":0,"componentType":5126,"count":3,"type":"VEC3","min":[0,0,0],"max":[1,1,0]},
                      {"bufferView":1,"componentType":5123,"count":3,"type":"SCALAR"},
                      {"bufferView":2,"componentType":5126,"count":3,"type":"VEC2"}],
         "images":[{"bufferView":3,"mimeType":"image/png"}],"textures":[{"source":0}],
         "materials":[{"pbrMetallicRoughness":{"baseColorTexture":{"index":0},"metallicRoughnessTexture":{"index":0}},**material}],
         "meshes":[{"primitives":[{"attributes":{"POSITION":0,"TEXCOORD_0":2},"indices":1,"material":0}]}],
         "nodes":[{"name":"Body","mesh":0}],"scenes":[{"nodes":[0]}],"scene":0}
    write_glb(path,doc,binary)
    return doc

class ExternalTest(unittest.TestCase):
    def test_extract_exact_pbr_and_preserve_buffer(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); source=root/"raw.glb"
            fixture(source,normalTexture={"index":0})
            original=source.read_bytes()
            r=stage(source,root/"out","test_actor","fixture","test only","synthetic")
            self.assertEqual(r["status"],"staged_not_game_ready")
            self.assertEqual(r["triangles"],1)
            self.assertEqual(r["skins"],0)
            self.assertTrue(any("Static mesh" in s for s in r["warnings"]))
            self.assertEqual(source.read_bytes(),original)
            _,doc,data=read_glb(root/"out"/r["model"])
            self.assertEqual(data,read_glb(source)[2])
            self.assertNotIn("images",doc)
            self.assertNotIn("textures",doc)
            self.assertEqual(doc["materials"][0]["name"],"test_actor_mat_0")
            for slot,expected in [("roughnessMap",128),("metalnessMap",64)]:
                with Image.open(root/"out"/Path(r["surfaces"]["test_actor_mat_0"][slot]).name) as im:
                    self.assertEqual(im.getpixel((0,0)),expected)
            self.assertEqual(len(r["textures"]),4)
    def test_reject_unsupported_occlusion_without_output(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); source=root/"raw.glb"
            fixture(source,occlusionTexture={"index":0})
            with self.assertRaisesRegex(ValueError,"Occlusion"):
                stage(source,root/"out","test_actor","fixture","test","synthetic")
            self.assertFalse((root/"out").exists())
    def test_provenance_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); source=root/"raw.glb"; fixture(source)
            with self.assertRaisesRegex(ValueError,"provenance"):
                stage(source,root/"out","test_actor","fixture","","synthetic")
            (root/"out").mkdir()
            with self.assertRaisesRegex(ValueError,"new output"):
                stage(source,root/"out","test_actor","fixture","test","synthetic")
    def test_webp_extension(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); source=root/"raw.glb"; fixture(source)
            _,doc,bin=read_glb(source)
            buf=io.BytesIO(); Image.new("RGB",(2,2),(17,104,220)).save(buf,format="WEBP",lossless=True)
            data=buf.getvalue(); v=doc["bufferViews"][3]
            bin=bin[:v["byteOffset"]]+data; v["byteLength"]=len(data)
            doc["buffers"][0]["byteLength"]=len(bin)
            doc["images"][0]["mimeType"]="image/webp"
            doc["textures"][0]={"extensions":{"EXT_texture_webp":{"source":0}}}
            doc["extensionsUsed"]=["EXT_texture_webp"];doc["extensionsRequired"]=["EXT_texture_webp"]
            write_glb(source,doc,bin)
            r=stage(source,root/"out","test_actor","fixture","test","synthetic")
            with Image.open(root/"out"/Path(r["surfaces"]["test_actor_mat_0"]["metalnessMap"]).name) as im:
                self.assertEqual(im.getpixel((0,0)),220)
            self.assertNotIn("extensionsRequired",read_glb(root/"out"/r["model"])[1])
    def test_invalid_header(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); source=root/"bad.glb"; source.write_bytes(b"not glb")
            with self.assertRaisesRegex(ValueError,"header"):
                stage(source,root/"out","test_actor","fixture","test","synthetic")

if __name__=="__main__":
    unittest.main()
