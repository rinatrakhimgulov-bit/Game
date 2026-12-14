"""Integration I1: guard the active Astra runtime and exercise new offline modules."""
from pathlib import Path
import subprocess,sys,json
ROOT=Path(__file__).resolve().parents[2]
BASE="4bfc3a443e34072433af73902dd87262fb818ed9"
def run(*a):
    subprocess.run(a,cwd=ROOT,check=True)
def main():
    run("git","diff","--exit-code",BASE,"HEAD","--","astra")
    # The known, not-yet-approved models remain opt-in in the factory.
    # This gate never modifies the game catalog, approval policy or saves.
    catalog=json.loads((ROOT/"astra/assets/catalog.json").read_text())
    assert "scavenger" not in catalog["enemies"]
    for script in ("contracts.py","creatures.py","external_glb.py",
                   "module_fusion.py","articulated_hand.py","grip_diagnostics.py",
                   "grip_fit.py","reference_head.py","head_neck.py"):
        run(sys.executable,str(ROOT/"factory/tests"/script),"-v")
    print("I1: existing game sources/assets byte-identical; factory regression passed")
if __name__=="__main__":main()
