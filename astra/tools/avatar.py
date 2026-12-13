"""Offline MakeHuman / MPFB fit. See ASSET_GUIDE.md for sources and versions."""

import gzip
import json
from pathlib import Path
import numpy as np


def unpack(directory, name, data=None):
    info = json.loads((directory / (name + ".json")).read_text())
    payload = gzip.decompress((directory / ((data or name) + ".bin.gz")).read_bytes())
    for key, (offset, count, kind, *encoding) in info["layout"].items():
        dtype = np.dtype("<" + kind)
        if encoding:
            values = np.frombuffer(payload, "u1", count * 2, offset)
            values = values.reshape(2, -1).T.copy().view(dtype).ravel()
            if encoding == ["xyz"]:
                values = values.reshape(3, -1).T.ravel()
        else:
            values = np.frombuffer(payload, dtype, count, offset)
        info[key] = values
    return info


def normalize(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-10)


class Body:
    def __init__(self, path, actor):
        self.path = path
        self.id = actor
        self.foe = actor == "sentinel"
        sex = "male" if self.foe else actor
        self.base = unpack(path, "base")
        self.rig = unpack(path, "rig", "skin")
        macro = unpack(path, "macros")
        x = self.base["positions"].reshape(-1, 3).astype(float)
        muscle = {"male": 0.72, "female": 0.52, "sentinel": 1}[actor]
        for target, v in [
            ("caucasian-" + sex + "-young", 1),
            ("universal-" + sex + "-young-maxmuscle-averageweight", muscle),
            ("universal-" + sex + "-young-averagemuscle-averageweight", 1 - muscle),
        ]:
            indices = np.cumsum(macro[target + ":g"], dtype=int) - 1
            x[indices] += macro[target + ":d"].reshape(-1, 3) * (v * macro["quant"])
        self.names = [b["name"] for b in self.rig["bones"]]

        def head(b):
            h = b["head"]
            return x[h["mean"] if "mean" in h else self.rig["cubes"][h["cube"]]].mean(0)

        joints = np.array([head(b) for b in self.rig["bones"]])
        body = x[self.base["source"]]
        if self.foe:
            # Broaden the shoulder girdle, distort the spine and lengthen forearms.
            k = np.clip((x[:, 1] - joints[10, 1]) / 3.6, 0, 1)
            x[:, 0] *= 1 + 0.22 * k
            x[:, 2] *= 1 + 0.32 * k
            x[:, 1] -= 0.72 * np.clip((abs(x[:, 0]) - 3.4) / 3, 0, 1)
            x[:, 2] += 0.95 * np.clip((x[:, 1] - joints[12, 1]) / 2.3, 0, 1)
            joints = np.array([head(b) for b in self.rig["bones"]])
        self.x = x
        self.scale = {"male": 1.815, "female": 1.745, "sentinel": 1.95}[actor] / np.ptp(body[:, 1])
        self.floor = self.item("shoes02")[1][:, 1].min()
        self.heads = self.meters(joints)
        self.heads[0] = 0
        self.j = dict(zip(self.names, self.heads))
        self.parents = [b["parent"] for b in self.rig["bones"]]
        self.skin = np.zeros((len(x), len(joints)))
        np.add.at(
            self.skin,
            (np.arange(len(x))[:, None], self.rig["joints"].reshape(-1, 4)),
            self.rig["weights"].reshape(-1, 4),
        )

    def meters(self, x):
        return (x - [0, self.floor, 0]) * self.scale

    def item(self, name):
        info = unpack(self.path, "items/" + name)
        refs = info["refs"].reshape(-1, 3)
        w = info["weights"].reshape(-1, 3, 1)
        scale = np.ones(3)
        for k, axis in enumerate("xyz"):
            if info["scale"].get(axis):
                i, j, d = info["scale"][axis]
                scale[k] = abs(self.x[i, k] - self.x[j, k]) / d
        p = (self.x[refs] * w).sum(axis=1) + scale * info["offsets"].reshape(-1, 3)
        return info, p, refs, w

    def mesh(self, name=None):
        if name:
            data, p, refs, w = self.item(name)
            skin = (self.skin[refs] * w).sum(axis=1)
        else:
            data, p, skin = self.base, self.x, self.skin
        return (
            self.meters(p),
            data["indices"].reshape(-1, 3),
            data["source"],
            data["uv"].reshape(-1, 2),
            skin,
        )
