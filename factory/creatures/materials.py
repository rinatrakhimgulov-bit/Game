"""Tileable tissue maps generated in asset space, no runtime shader dependency."""

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from compile_asset import ensure, external

PALETTE = {
    "skin": "#9d7168",
    "muscle": "#963e31",
    "bone": "#d6b898",
    "cavity": "#200e14",
    "glow": "#ff480e",
    "chitin": "#51403e",
    "cloth": "#70614d",
}


def color(cfg, name):
    rgb = bytes.fromhex(cfg.get(name, PALETTE[name])[1:])
    a = np.array(list(rgb)) / 255
    return np.where(a < 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def tissue(job, out, credits):
    cfg = job["materials"]
    random = np.random.default_rng(job["seed"])
    size = 512
    y, x = np.indices((size, size)) * 2 * np.pi / size

    def noise(sigma):
        v = gaussian_filter(random.normal(size=(size, size)), sigma, mode="wrap")
        return v / v.std()

    broad, medium, fine, pores = [noise(k) for k in (22, 7, 2, 0.56)]
    u = x + 0.048 * broad + 0.013 * medium
    v = y + 0.063 * broad + 0.009 * medium
    fibre = np.sin(49 * u + np.sin(12 * v)) * 0.45 + np.sin(92 * u + v * 7) * 0.21
    if cfg.get("finish") == "scales":
        fibre = np.tanh(2 * (np.cos(21 * u) + np.cos(25 * v + 1.6 * np.cos(11 * u))))
    scar = np.exp(-(((medium + 0.52 * broad + 0.055 * fine) / 0.115) ** 2)) * cfg.get("scar", 0.5)
    pits = np.clip(-pores - 1, 0, 1.8)
    shade = np.clip(
        0.73 + 0.11 * broad + 0.07 * medium + 0.047 * fine + 0.062 * fibre - 0.115 * pits, 0.32, 1
    )
    diffuse = shade[:, :, None] * (1 - scar[:, :, None] * [0.21, 0.66, 0.68])
    h = fibre * 1.35 + 0.55 * fine + 0.12 * pores - 0.95 * scar - 0.22 * pits
    delta = lambda i: (np.roll(h, 1, i) - np.roll(h, -1, i)) * 0.42
    normals = np.stack([delta(1), -delta(0), np.ones_like(h)], axis=2)
    normals = 0.5 + 0.5 * normals / np.linalg.norm(normals, axis=2, keepdims=True)
    rough = np.clip(0.91 + 0.07 * broad + 0.08 * fine - 0.32 * scar, 0.41, 1.0)
    maps = {}
    for name, pixels in [("map", diffuse), ("normalMap", normals), ("roughnessMap", rough)]:
        key = cfg.get("maps", {}).get(name)
        if key:
            with Image.open(external(key, credits)) as img:
                ensure(
                    img.format in ["WEBP", "JPEG", "PNG"] and max(img.size) <= 4096, "Unsupported texture"
                )
                image = img.convert("RGB")
                image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        else:
            image = Image.fromarray(np.uint8(pixels * 255)).convert("RGB")
        leaf = job["id"] + "_" + name.lower() + ".webp"
        image.save(out / ("textures_" + leaf), "WEBP", quality=92, method=5)
        maps[name] = "assets/textures/" + leaf
    return maps


def paint(p, t, job, mat):
    from surface import normals

    n = normals(p, t)
    x, y, z = p.T
    value = (
        0.71 + 0.17 * n[:, 1] + 0.09 * np.sin(25 * y + 12 * x - 23 * z) + 0.045 * np.sin(41 * x + 34 * z)
    )
    if mat == "skin":
        # Meridional striation and a mottled vascular tint baked into the mesh.
        marbling = np.sin(19 * x + 6 * np.sin(8 * z) - 21 * y)
        value = value * (0.94 + 0.08 * marbling)
        tint = np.clip(0.18 - 0.28 * marbling, 0, 0.4)
        return np.clip(value[:, None] * (1 - tint[:, None] * [0.1, 0.85, 0.77]), 0.03, 1)
    return np.clip(np.repeat(value[:, None], 3, 1), 0.05, 1)

def cloth_maps(job,out):
    """Matte woven fabric, distinct from the existing organic maps."""
    size=512
    rng=np.random.default_rng(job["seed"]+330)
    y,x=np.indices((size,size))*2*np.pi/size
    n=gaussian_filter(rng.normal(size=(size,size)),9,mode="wrap")
    n=n/max(n.std(),1e-8)
    warp=np.cos(64*x)
    weft=np.cos(64*y)
    weave=.5*warp+.5*weft
    shade=np.clip(.69+.085*n+.045*weave,.32,.94)
    h=.15*weave+.035*n
    dx=(np.roll(h,1,1)-np.roll(h,-1,1))*.45
    dy=(np.roll(h,1,0)-np.roll(h,-1,0))*.45
    normal=np.stack([dx,-dy,np.ones_like(h)],axis=2)
    normal=.5+.5*normal/np.linalg.norm(normal,axis=2,keepdims=True)
    rough=np.clip(.94+.025*n,.82,1)
    maps={}
    for name,pixels in (("map",shade),("normalMap",normal),("roughnessMap",rough)):
        leaf=job["id"]+"_cloth_"+name.lower()+".webp"
        Image.fromarray(np.uint8(pixels*255)).convert("RGB").save(out/("textures_"+leaf),"WEBP",quality=90,method=5)
        maps[name]="assets/textures/"+leaf
    return maps
