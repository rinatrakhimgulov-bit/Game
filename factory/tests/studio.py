"""Executable S1 smoke and contract tests; produces real test modules.

Not an artistic character test. The six-limb body is a geometry fixture.
"""
import json,sys,time,copy
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from studio import run,rig_from_mesh,weights,Mesh,Reference,describe
from compile_asset import digest,write
def expect_error(fn):
    try:fn()
    except (ValueError,KeyError,AssertionError):return
    raise AssertionError("Invalid job accepted")
def six_limb():
    bones=[{"name":"Root","head":[0,.6,0]}];forms=[{"bone":"Root","a":[0,.6,-.27],"b":[0,.6,.27],"radius":[.16,.19],"blend":.035}]
    for side in (-1,1):
        for i,z in enumerate((-.24,0,.24)):
            n=f"leg_{'l' if side<0 else 'r'}{i}"
            a=[side*.10,.6,z];b=[side*.27,.42,z];c=[side*.34,.17,z]
            bones.extend([{"name":n,"parent":"Root","head":a},{"name":n+"_tip","parent":n,"head":b}])
            forms.extend([{"bone":n,"a":a,"b":b,"radius":[.075,.07],"blend":.026},
                          {"bone":n+"_tip","a":b,"b":c,"radius":[.055,.052],"blend":.018}])
    return {"operation":"create","family":"creature","name":"Organic","bones":bones,"forms":forms,"triangles":9000,"voxel":.008,
            "cuts":[{"center":[0,.72,.24],"radius":[.035,.035,.075],"blend":.004}],"color":[.31,.24,.21]}
def main():
    out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
    jobs=out/"recipes";jobs.mkdir(exist_ok=True)
    result=[]
    def test(label,job):
        write(jobs/(label+".json"),job)
        start=time.perf_counter();d,hit,r=run(job,out/"cache");cold=time.perf_counter()-start
        assert not hit
        start=time.perf_counter();dd,hit,rr=run(job,out/"cache");warm=time.perf_counter()-start
        assert hit and dd==d and r==rr
        record=dict(label=label,coldSeconds=cold,warmSeconds=warm,cacheHit=hit,output=d.name,report=r)
        result.append(record);print("S1_RESULT",json.dumps(record,ensure_ascii=False),flush=True)
        return d,r
    for sex in ("male","female"):
        ref=Reference(sex);head=ref.j["head"]
        info=describe({"family":"human","source":sex});assert len(info["bones"])==55 and any(p["name"]=="Body" for p in info["parts"])
        job={"operation":"edit","family":"human","source":sex,"part":"Body",
             "sculpt":[{"op":"push","center":(head+np.array([.032,.04,.055])).tolist(),"radius":[.05,.07,.07],"delta":[.0015,0,.001]}]}
        d,r=test(sex,job);assert r["bones"]==55 and r["triangles"]==26756
        # Rig, original coverage map and UV corners are preserved. No new rig.
        mesh=Mesh(d/"module.glb");node,_,_,_=mesh.part("Body")
        assert node["extras"]["regions"]==ref.ranges
    job=six_limb();d,r=test("six_limb_native",job)
    assert r["bones"]==13 and r["topology"]["components"]==1
    _,attr,_,_=Mesh(d/"module.glb").part("Organic")
    pp=attr["POSITION"];point=pp[np.argmin(np.linalg.norm(pp-[0,.76,0],axis=1))]
    edit={"operation":"edit","family":"creature","source":str(d/"module.glb"),"part":"Organic",
          "sculpt":[{"op":"push","anchor":"Root","center":(point-[0,.6,0]).tolist(),"radius":[.07,.08,.07],"delta":[0,.004,0]}]}
    _,edited=test("six_limb_edit",edit);assert edited["sculpt"]["maxMoveMm"]>3.9
    if "--blender" in sys.argv:
        b=copy.deepcopy(job);b["remesh"]={"voxel":.008,"triangles":6000}
        test("six_limb_blender",b)
    expect_error(lambda:run(dict(job,family="human"),out/"cache"))
    expect_error(lambda:run(dict(job,bones=job["bones"]+[job["bones"][0]]),out/"cache"))
    expect_error(lambda:run(dict(edit,source=str(Reference("male").path)),out/"cache"))
    expect_error(lambda:run(dict(edit,sculpt=[{"op":"push","center":[0,.6,0],"radius":[.2,.2,.2],"delta":[5,0,0]}]),out/"cache"))
    # Corrupted cache must never be treated as reusable.
    data=(d/"module.glb").read_bytes()
    try:
        (d/"module.glb").write_bytes(data+b"x")
        expect_error(lambda:run(job,out/"cache"))
    finally:(d/"module.glb").write_bytes(data)
    # Real existing Creature Factory recipe: integrate sculpt before materials, preserve rig and motion.
    from creatures.build import compose
    from compile_asset import load,HERE
    native=load(HERE/"jobs/gravehound.json")
    baseline=out/"native_baseline";candidate=out/"native_sculpt"
    baseline.mkdir();candidate.mkdir()
    p0,rig,g0,_=compose(native,baseline,baseline)
    _,a0,t0,_=Mesh(baseline/"modules/Organic.glb").part("Organic")
    point=a0["POSITION"][np.argmin(np.linalg.norm(a0["POSITION"]-(rig.j["chest"]+[0,.14,0]),axis=1))]
    updated=copy.deepcopy(native)
    updated["studioSculpt"]=[{"op":"push","anchor":"chest","center":(point-rig.j["chest"]).tolist(),"radius":[.09,.09,.09],"delta":[0,.004,0]}]
    p1,rr,g1,_=compose(updated,candidate,candidate)
    report=load(candidate/"studio_sculpt_report.json")
    assert report["maxMoveMm"]>3.9 and rr.names==rig.names and rr.parents==rig.parents
    np.testing.assert_array_equal(rr.heads,rig.heads)
    _,a1,t1,_=Mesh(candidate/"modules/Organic.glb").part("Organic")
    assert len(t0)==len(t1) and not np.array_equal(a0["POSITION"],a1["POSITION"])
    assert digest(baseline/"animations_gravehound_motion.glb")==digest(candidate/"animations_gravehound_motion.glb")
    assert p0["patch"]==p1["patch"] and g0==g1
    write(candidate/"package.json",p1);write(candidate/"recipe.json",updated)
    import subprocess
    subprocess.run([sys.executable,str(HERE.parent/"astra/tools/import_asset.py"),str(candidate/"package.json"),"--verify"],check=True)
    native_result={"model":"gravehound","bones":len(rig.names),"triangles":len(t1),"sameMotion":True,"sculpt":report}
    print("S1_NATIVE_PIPELINE",json.dumps(native_result),flush=True)
    write(out/"summary.json",{"status":"tested_tools_not_art_approval","fixtures":result,"nativePipeline":native_result,"negativeCases":5})
    print("S1_ALL_PASS",len(result),"fixtures, 5 negative controls",flush=True)
if __name__=="__main__":main()
