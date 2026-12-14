"""S3 reusable tool fixtures on real human bases and independent gravehound."""
import json,sys
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from studio import Mesh,Reference,HERE,load,write,rig_from_mesh
from studio_corrective import run
from creatures.build import compose
import subprocess

def choose(source,joint):
    m=Mesh(source);rig=rig_from_mesh(m);idx=rig.names.index(joint)
    node=m.doc["skins"][0]["joints"][idx] if m.doc.get("skins") else idx
    return node

def motion_axis(path,joint):
    m=Mesh(path);idx=next(i for i,n in enumerate(m.doc["nodes"]) if n["name"]==joint)
    v=[]
    for clip in m.doc["animations"]:
        for ch in clip["channels"]:
            if ch["target"]=={"node":idx,"path":"rotation"}:
                v.extend(m.get(clip["samplers"][ch["sampler"]]["output"]).tolist())
    r=Rotation.from_quat(np.array(v)).as_rotvec();angles=np.linalg.norm(r,axis=1)
    j=int(np.argmax(angles));return (r[j]/angles[j]).tolist(),float(np.clip(np.degrees(angles[j]),25,100))

def main():
    out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
    root=HERE.parent/"astra";catalog=load(root/"assets/catalog.json")
    results=[]
    def case(label,job,motion):
        d=out/label;d.mkdir(exist_ok=True)
        try:
            r=run(job,d)
        except ValueError as e:
            write(d/"rejected.json",{"recipe":job,"error":str(e)})
            print("S3_REJECTED",label,str(e)[:350],flush=True);return False
        command=["node","tools/check-correctives.mjs",str(d),str(motion)]
        raw=subprocess.check_output(command,cwd=root,text=True)
        print(raw,flush=True)
        measured=json.loads(next(l[len("S3_RUNTIME "):] for l in raw.splitlines() if l.startswith("S3_RUNTIME ")))
        results.append({"label":label,"report":r,"runtime":measured})
        return True
    for sex in ("male","female"):
        motion=root/catalog["heroes"][sex]["motion"]
        joint="lowerarm_r"
        if joint not in Reference(sex).names:joint="calf_r"
        axis,angle=motion_axis(motion,joint)
        job=dict(family="human",source=sex,part="Body",joint=joint,axis=axis,angle=angle,radius=.13,maxMoveMm=12)
        assert case(sex,job,motion),"Human joint corrective failed"
    d=out/"gravehound_source";d.mkdir()
    job=load(HERE/"jobs/gravehound.json")
    package,rig,groups,_=compose(job,d,d)
    model=d/"enemies_gravehound.glb";motion=d/"animations_gravehound_motion.glb"
    joint="forearm_r";axis,angle=motion_axis(motion,joint)
    task=dict(family="creature",source=str(model),part="Organic",joint=joint,axis=axis,angle=angle,radius=.16,maxMoveMm=12)
    assert case("gravehound",task,motion),"Creature joint corrective failed"
    write(out/"summary.json",results)
    print("S3_ALL_PASS",len(results),flush=True)
if __name__=="__main__":main()
