from pathlib import Path
import sys
a=Path(sys.argv[1]).read_text()
assert 'CalibrateHeroSoles();' in a,'No calibration against the actual boot geometry'
assert 'renderer.BakeMesh(snapshot,false);' in a
assert 'groundLevel-Mathf.Min(heel,toe)' in a
assert 'ReadSole(vertices,footL,toeL' not in a # placement is selected by the real left/right Transform
assert 'rightTarget+Vector3.up*(heroSoleLiftR*relaxed)' in a
assert 'leftTarget+Vector3.up*(heroSoleLiftL*relaxed)' in a
assert 'heroSupportOpenYaw*relaxed' in a
assert 'rightBase=neutralR-outwardFoot*(.035f*relaxed)' in a
print('PASS: each actual boot is calibrated separately; reference offsets fade out before hit')
