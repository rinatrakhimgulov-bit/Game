"""Reference-driven cloth panels for biped creatures. Skinned, not a cloth solver."""
import numpy as np

def panel(fn, rows, cols, wrap=False):
    """Triangulate a parameterized sheet with consistent winding."""
    p = np.array([fn(i/rows, j/cols) for i in range(rows+1)
                  for j in range(cols if wrap else cols+1)], dtype=float)
    n = cols if wrap else cols+1
    t = []
    for i in range(rows):
        for j in range(cols):
            k = (j+1)%n
            a,b,c,d = i*n+j, i*n+k, (i+1)*n+j, (i+1)*n+k
            t.extend(((a,c,b),(b,c,d)))
    return p,np.array(t,dtype=int)

def fit_scavenger(parts):
    r = parts.rig
    head, neck, chest, hips = [r.j[k] for k in ("head","neck","chest","pelvis")]
    # Hood: open around face; shell folds run from rim toward crown.
    def hood(u,v):
        phi = .87 + u*(np.pi-.94)
        th = 2*np.pi*v
        ripple = .006*np.sin(7*th+2*u)*np.sin(phi)
        return head + np.array([(0.151+ripple)*np.sin(phi)*np.cos(th),
                                .035+(0.193+ripple)*np.sin(phi)*np.sin(th),
                                .008+.224*np.cos(phi)+.007*np.sin(3*th)*(1-u)])
    p,t = panel(hood,24,44,True)
    # Close only the back, leaving the face opening exposed.
    cap = len(p)
    p = np.vstack((p,head+[0,.035,-.216]))
    end = 24*44
    t = np.vstack((t, [[end+j,cap,end+(j+1)%44] for j in range(44)]))
    parts.add("ScavengerHood","cloth",p,t,"head")

    # Open shoulder mantle. The shoulder hem varies by angle and has small folds.
    def mantle(u,v):
        th = .46 + (2*np.pi-.92)*v
        fold = .009*np.sin(15*th+u*2)*u
        x = (.11+.20*u+fold)*np.sin(th)
        z = (.13+.080*u+fold)*np.cos(th)
        y = .173-.175*u - u**3*(.035+.026*np.sin(11*th)+.012*np.cos(23*th))
        return chest+[x,y,z+.018]
    p,t = panel(mantle,15,42)
    # Blend neckline toward neck; shoulder fabric is anchored to chest.
    w = np.zeros((len(p),len(r.names)))
    blend = np.repeat(np.linspace(.55,0,16)**1.4,43)
    w[:,r.names.index("neck")] = blend
    w[:,r.names.index("chest")] = 1-blend
    parts.add("ScavengerMantle","cloth",p,t,w)

    # Overlapping angular lappets on the waist, separately triangulated.
    # No physical cloth simulation: skin weights follow pelvis and upper legs.
    lengths = [.48,.36,.43,.33,.51,.39,.45,.34,.47]
    for i,length in enumerate(lengths):
        angle = 2*np.pi*i/len(lengths)
        def lappet(u,v):
            th = angle + (v-.5)*(.76-.16*u)
            hem = .055*np.sin(v*13+i) + .039*np.cos(v*23+i*2)
            fold = (.009+.008*u)*np.sin(v*13+i+u*2)
            return hips + [(.197+.080*u+fold)*np.sin(th),
                           .13-u*(length+hem*u**4),
                           (.167+.105*u+fold)*np.cos(th)+.025*u]
        p,t = panel(lappet,16,10)
        w = np.zeros((len(p),len(r.names)))
        follow = np.repeat(np.linspace(0,.52,17)**1.25,11)
        side = "thigh_l" if np.sin(angle)>=0 else "thigh_r"
        w[:,r.names.index(side)] = follow
        w[:,r.names.index("pelvis")] = 1-follow
        parts.add("ScavengerLappets","cloth",p,t,w)
    # Continuous cinch at the waist, independent of the fabric panels.
    theta = np.linspace(0,2*np.pi,33)
    belt = hips + np.column_stack((.204*np.sin(theta),.125+.009*np.sin(theta*3),.175*np.cos(theta)))
    # Closed ring implemented as a thin ribbon rather than coincident sweep endpoints.
    def belt_panel(u,v):
        th=2*np.pi*v
        return hips+[.205*np.sin(th),.105+.052*u+.008*np.sin(3*th),.179*np.cos(th)]
    p,t = panel(belt_panel,3,44,True)
    parts.add("ScavengerBelt","cloth",p,t,"pelvis")
