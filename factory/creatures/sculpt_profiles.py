"""Reusable reference-driven skull sculpt; opt-in, no runtime dependency."""
from .anatomy import SIDES

REMOVED = ("Visage", "Brow", "Orbit", "Eyes", "JawRidge", "Mandible", "Gums",
           "Teeth", "Mouth", "Carapace", "Scutes", "Spurs", "Fissure", "Vertebrae")

def withered_skull(parts):
    r = parts.rig
    b = r.j["head"]
    add = parts.curve
    # Strip the default armoured face and plates only for this profile.
    for name in REMOVED:
        parts.groups.pop(name, None)
        parts.mats.pop(name, None)
    for s, _ in SIDES:
        def at(x, y, z):
            return b + [s*x, y, z]
        # Orbital arch and cheek bones are separate curved closed surfaces.
        add("SkullArch", "bone", "head",
            [at(.012,.065,.090), at(.037,.079,.095), at(.070,.064,.076), at(.080,.035,.043)],
            [.013,.019,.016,.009], ridge=.06)
        add("SkullCheek", "bone", "head",
            [at(.080,.018,.023), at(.071,-.011,.078), at(.050,-.036,.094), at(.027,-.044,.086)],
            [.021,.020,.013,.008])
        add("Orbit", "cavity", "head",
            [at(.025,.037,.089), at(.047,.036,.105), at(.068,.032,.087)],
            [.012,.022,.010], flat=.72, sides=12)
        add("Eyes", "glow", "head",
            [at(.041,.037,.112), at(.049,.036,.115), at(.057,.035,.111)],
            [.002,.004,.002], sides=9)
        add("NasalCavity", "cavity", "head",
            [at(.006,.006,.116), at(.014,-.011,.117), at(.013,-.024,.112)],
            [.006,.009,.005])
        add("Mandible", "bone", "jaw",
            [at(.061,-.041,.007), at(.058,-.099,.034), at(.037,-.119,.081), at(0,-.121,.097)],
            [.020,.020,.017,.015], ridge=.05)
        for i in range(5):
            f=i/4
            x=.012+.039*f
            z=.111-.051*f*f
            for top in (True,False):
                y=-.043 if top else -.108
                dy=(-1 if top else 1)*(.017+.005*(i%2))
                add("Teeth", "bone", "head" if top else "jaw",
                    [at(x,y,z),at(x,y+dy*.6,z+.003),at(x,y+dy,z+.001)],
                    [.007,.006,.002],sides=7)
    add("Mouth", "cavity", "jaw",
        [b+[0,-.081,.037], b+[0,-.084,.092]], [.038,.028],flat=.65)

def carved_skull(parts):
    """Use a continuous carved skull, retaining only the articulated jaw and teeth."""
    withered_skull(parts)
    for name in ("SkullArch", "SkullCheek", "Orbit", "Eyes", "NasalCavity"):
        parts.groups.pop(name, None)
        parts.mats.pop(name, None)

def shade_recesses(colors, p, rig):
    """Bake subdued inner-socket coloration into the continuous skin vertices."""
    import numpy as np
    local = p - rig.j["head"]
    tint = np.ones(len(p))
    for cx, cy, cz, rx, ry, rz in (
        (-.046,.036,.107,.041,.035,.075),
        (.046,.036,.107,.041,.035,.075),
        (0,-.013,.115,.023,.032,.055),
        (-.068,-.017,.088,.024,.025,.045),
        (.068,-.017,.088,.024,.025,.045),
    ):
        q = (local - [cx,cy,cz]) / [rx,ry,rz]
        d = np.linalg.norm(q, axis=1)
        tint = np.minimum(tint, .26+.74*np.clip((d-.55)/.75,0,1))
    return colors * tint[:,None]
