"""S2 production tests on native human and independent creature meshes."""
import json,sys,tempfile
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import studio
from studio import Mesh,rig_from_mesh,HERE
from studio_detail import run

def main():
    out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
    records=[]
    def exercise(label,recipe):
        d,hit,r=run(recipe,out/"cache")
        assert not hit and r["projectionMisses"]>=0 and r["conflicts"]==0
        assert r["highTriangles"]==r["gameTriangles"]*4**recipe["levels"]
        assert r["maxDetailAngle"]>1 and r["minNormalDot"]>.5
        assert (d/"master.blend").stat().st_size>10000
        assert np.any(np.asarray(Image.open(d/"normal.webp"))!=np.asarray(Image.open(d/"baseline.webp")))
        d2,hit,r2=run(recipe,out/"cache");assert hit and d==d2 and r==r2
        (out/(label+"_recipe.json")).write_text(json.dumps(recipe,indent=2))
        records.append(dict(label=label,report=r,output=str(d.relative_to(out))))
        print("S2_RESULT",json.dumps(records[-1]),flush=True)
    # Operate on real installed human Body, not a reconstruction.
    for sex in ("male","female"):
        base=Mesh(studio.source_path({"family":"human","source":sex}))
        rig=rig_from_mesh(base);_,a,t,_=base.part("Body")
        p=a["POSITION"]
        # Select a surface point near the chest, with known geometry.
        bone=next((x for x in ("spine03","spine02","chest","spine01") if x in rig.names),rig.names[2])
        c=rig.heads[rig.names.index(bone)];candidate=p[np.argmin(np.linalg.norm(p-(c+[0,0,.09]),axis=1))]
        recipe=dict(family="human",source=sex,part="Body",levels=1,size=256,atlas="preserve",
            brushes=[dict(type="ridge",center=(candidate-c).tolist(),anchor=bone,radius=[.11,.12,.08],axis=[1,0,0],depth=.0006,wavelength=.045)])
        exercise(sex,recipe)
    # Full separate, six-limb creature produced by S1, not a human-derived mesh.
    from studio import run as create
    bones=[dict(name="root",parent=None,head=[0,.6,0])]
    forms=[dict(bone="root",a=[0,.57,-.15],b=[0,.65,.15],radius=[.12,.10])]
    for side in (-1,1):
        for i,z in enumerate((-.13,0,.13)):
            name=("left" if side<0 else "right")+str(i)
            a=[side*.08,.61,z];b=[side*.25,.25,z]
            bones.append(dict(name=name,parent="root",head=a))
            forms.append(dict(bone=name,a=a,b=b,radius=[.055,.052],blend=.025))
    job=dict(operation="create",family="creature",bones=bones,forms=forms,triangles=9000,voxel=.008)
    d,_,r=create(job,out/"fixture")
    source=d/"module.glb"
    exercise("six_limb",dict(family="creature",source=str(source),part="Organic",levels=2,size=512,atlas="unique",
        brushes=[dict(type="ridge",center=[0,.71,0],radius=[.18,.09,.19],axis=[0,0,1],depth=.0015,wavelength=.035),
                 dict(type="nodules",center=[.09,.61,0],radius=[.10,.12,.17],axis=[0,0,1],depth=.0007,wavelength=.025)]))
    (out/"results.json").write_text(json.dumps(records,indent=2))
    print("S2_ALL_PASS",len(records),flush=True)
if __name__=="__main__":main()
