"""S4.1 native equipment production: real humans, real independent creature."""
import sys,json
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from studio import Mesh,Reference,HERE,load,write,rig_from_mesh
from studio_equipment import run,read_part
from creatures.build import compose

def point(source,part,anchor,offset):
    m=Mesh(source);rig=rig_from_mesh(m);_,a,_,_=m.part(part)
    p=a["POSITION"];c=rig.heads[rig.names.index(anchor)]
    return (p[np.argmin(np.linalg.norm(p-(c+offset),axis=1))]-c).tolist()

def main():
    out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
    records=[]
    def execute(label,job,required=False):
        result=run(job,out/label)
        slim={k:v for k,v in result.items() if k not in ("baseline","candidates","selected")}
        if "selected" in result:slim["selectedMetrics"]=result["selected"]["metrics"]
        records.append(dict(label=label,**slim))
        print("S4_RESULT",json.dumps(records[-1]),flush=True)
        if required:assert result["status"]=="staged_not_game_ready",label+" no valid equipment"
        if result["status"]=="staged_not_game_ready":assert (out/label/"equipment.glb").is_file()
        else:assert not (out/label/"equipment.glb").exists()
        return result
    for sex in ("male","female"):
        r=Reference(sex);anchor="spine_03"
        center=point(r.path,"Body",anchor,np.array([0,.09,.13]))
        common=dict(family="human",source=sex,clips=["Stand","High","Down"],samples=5)
        # Native body-shaped chest panel over actual shirt, within an explicitly
        # bounded clearance envelope. No claim that this is a finished armor.
        execute(sex+"_panel",dict(**common,operation="shell",name="ChestPanel",
            region=dict(anchor=anchor,center=center,radius=[.055,.065,.045]),
            thicknessMm=2.5,clearanceMm=22,maxExtraMm=24,against=["Shirt"]),True)
        execute(sex+"_shirt_fit",dict(**common,operation="fit",part="Shirt",name="Shirt",
            maxMoveMm=12,against=["Pants","Belt","Boots"]))
    d=out/"gravehound_source";d.mkdir()
    package,rig,groups,_=compose(load(HERE/"jobs/gravehound.json"),d,d)
    model=d/"enemies_gravehound.glb";motion=d/"animations_gravehound_motion.glb"
    anchor="chest";center=point(model,"Organic",anchor,np.array([0,.13,0]))
    common=dict(family="creature",source=str(model),motion=str(motion),clips=["Stand","High","Down"],samples=5)
    execute("gravehound_panel",dict(**common,operation="shell",name="DorsalPanel",
        region=dict(anchor=anchor,center=center,radius=[.075,.055,.09]),
        thicknessMm=2.5,clearanceMm=8,maxExtraMm=16),True)
    # Independence and safe rejection of an invalid recipe.
    try:
        run(dict(**common,operation="shell",name="Bad",region=dict(anchor="not_a_joint",center=[0,0,0],radius=[.1,.1,.1])),out/"invalid")
    except ValueError:pass
    else:raise AssertionError("Invalid anchor accepted")
    write(out/"summary.json",records)
    print("S4_ALL_PASS",len(records),"jobs, 3 required shell successes, 1 negative control",flush=True)
if __name__=="__main__":main()
