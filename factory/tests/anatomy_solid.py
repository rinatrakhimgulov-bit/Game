"""Run A6 on actual A5 procedural meshes; verify native result and preserved eyes."""
import json,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"factory"))
from anatomy_solid import run_recipe
import subprocess
with tempfile.TemporaryDirectory() as temp:
    d=Path(temp);r=d/"recipe.json";o=d/"a6.json"
    code="import {createRecipe} from './studio/recipe.js'; const r=createRecipe(); r.surface={resolution:56,mode:'assembled'}; console.log(JSON.stringify(r));"
    r.write_text(subprocess.check_output(["node","--input-type=module","-e",code],cwd=ROOT/"astra",text=True))
    result=run_recipe(r,o);a=result["report"]
    assert a["components"]==1 and a["boundary"]==a["nonManifold"]==a["orientationErrors"]==0
    assert a["removedInternalVolumeM3"]>0
    assert [m["name"] for m in result["segments"]]==["skin","L_eye","R_eye"]
    subprocess.run(["node","--input-type=module","-e","import fs from 'node:fs'; import {readFusedAnatomy} from './studio/anatomy-solid.js'; const a=readFusedAnatomy(JSON.parse(fs.readFileSync(process.argv[1]))); if(!a.model.welded)throw Error('adapter failed');",str(o)],cwd=ROOT/"astra",check=True)
    print("A6_ACTUAL_ASSEMBLY_PASS",json.dumps(a))
