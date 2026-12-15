"""Small glTF 2.0 writer for the deterministic Astra asset build."""

import json
from pathlib import Path
import struct
import numpy as np
from avatar import normalize

ROOT = Path(__file__).resolve().parents[1] / "assets"


class File:
    def __init__(self, body=None, animation=False):
        self.binary = bytearray()
        self.body = body
        self.doc = {
            "asset": {"version": "2.0", "generator": "ISKAZHENIE / Astra"},
            "scene": 0,
            "scenes": [{"nodes": []}],
            "nodes": [],
            "accessors": [],
            "bufferViews": [],
        }
        if body:
            for i, (name, parent) in enumerate(zip(body.names, body.parents)):
                t = body.heads[i].copy()
                if parent >= 0:
                    t -= body.heads[parent]
                    self.doc["nodes"][parent].setdefault("children", []).append(i)
                # When exporting from a reference GLB, retain its exact authored
                # translations. Reconstructing from float32 IBMs may drift a ULP.
                local = body.locals[i] if hasattr(body, "locals") else t.round(7).tolist()
                self.doc["nodes"].append({"name": name, "translation": local})
            self.doc["scenes"][0]["nodes"].append(0)
            if not animation:
                ibm = np.tile(np.eye(4), (len(body.names), 1, 1))
                ibm[:, 3, :3] = -body.heads
                self.doc["skins"] = [
                    {
                        "joints": list(range(len(body.names))),
                        "skeleton": 0,
                        "inverseBindMatrices": self.access(ibm.reshape(-1, 16)),
                    }
                ]

    def access(self, a, kind="f", bounds=False):
        a = np.array(a, dtype="<" + kind).reshape(len(a), -1)
        assert np.isfinite(a).all()
        idx = len(self.doc["accessors"])
        self.doc["bufferViews"].append(dict(buffer=0, byteOffset=len(self.binary), byteLength=a.nbytes))
        self.binary += a.tobytes()
        self.binary += bytes(-len(self.binary) % 4)
        width = a.shape[1]
        acc = dict(
            bufferView=idx,
            componentType={"f": 5126, "H": 5123, "B": 5121}[kind],
            count=len(a),
            type={1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4", 16: "MAT4"}[width],
        )
        if bounds:
            acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        self.doc["accessors"].append(acc)
        return idx

    def mesh(self, name, mat, p, tri, source=None, uv=None, weights=None, colors=None, **surface):
        p = np.asarray(p)
        tri = np.asarray(tri)
        if source is None:
            source = np.arange(len(p))
        used, order = np.unique(tri.ravel(), return_inverse=True)
        assert len(used) < 65536
        a, b, c = p[source[tri]].transpose(1, 0, 2)
        normals = np.zeros_like(p, dtype=float)
        face_cross = np.cross(b - a, c - a)
        mode = surface.get("normal_mode", "area")
        if mode == "area":
            np.add.at(normals, source[tri].ravel(), np.repeat(face_cross, 3, axis=0))
        elif mode == "area_angle":
            # Area times corner angle weighting, on original vertices before UV splitting.
            # Reconstructed from the public Geometry Script algorithm description.
            for i, (x, y, z) in enumerate(((a, b, c), (b, c, a), (c, a, b))):
                u, v = y - x, z - x
                angle = np.arctan2(np.linalg.norm(np.cross(u, v), axis=1), np.einsum("ij,ij->i", u, v))
                np.add.at(normals, source[tri[:, i]], face_cross * angle[:, None])
        else:
            raise ValueError("Unknown normal weighting mode")
        normals[np.linalg.norm(normals, axis=1) < 1e-10] = [0, 1, 0]
        ids = source[used]
        attr = {
            "POSITION": self.access(p[ids], bounds=True),
            "NORMAL": self.access(normalize(normals[ids])),
        }
        if uv is not None:
            attr["TEXCOORD_0"] = self.access(uv[used] * [1, -1] + [0, 1])
        if colors is not None:
            attr["COLOR_0"] = self.access(np.asarray(colors)[ids])
        if weights is not None:
            w = np.maximum(0, np.asarray(weights)[ids])
            joints = np.argsort(-w, axis=1)[:, :4]
            w = np.take_along_axis(w, joints, axis=1)
            joints[w == 0] = 0
            assert np.min(w.sum(axis=1)) > 0, name
            attr.update(
                JOINTS_0=self.access(joints, "B"), WEIGHTS_0=self.access(w / w.sum(1, keepdims=True))
            )
        materials = self.doc.setdefault("materials", [])
        material = {
            "name": mat,
            "pbrMetallicRoughness": dict(
                metallicFactor=surface.get("metal", 0), roughnessFactor=surface.get("rough", 0.8)
            ),
        }
        if surface.get("cutout"):
            material.update(alphaMode="MASK", alphaCutoff=0.31, doubleSided=True)
        if surface.get("emissive"):
            material["emissiveFactor"] = surface["emissive"]
        materials.append(material)
        meshes = self.doc.setdefault("meshes", [])
        meshes.append(
            {
                "primitives": [
                    dict(
                        attributes=attr,
                        material=len(materials) - 1,
                        indices=self.access(order.ravel(), "H"),
                    )
                ]
            }
        )
        node = {"name": name, "mesh": len(meshes) - 1}
        if weights is not None:
            node["skin"] = 0
        self.doc["scenes"][0]["nodes"].append(len(self.doc["nodes"]))
        self.doc["nodes"].append(node)

    def save(self, path):
        self.doc["buffers"] = [dict(byteLength=len(self.binary))]
        data = json.dumps(self.doc, separators=(",", ":"), allow_nan=False).encode()
        data += b" " * (-len(data) % 4)
        (ROOT / path).write_bytes(
            struct.pack("<4sIII4s", b"glTF", 2, 28 + len(data) + len(self.binary), len(data), b"JSON")
            + data
            + struct.pack("<I4s", len(self.binary), b"BIN\0")
            + self.binary
        )
