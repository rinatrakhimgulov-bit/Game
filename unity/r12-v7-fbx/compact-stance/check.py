from pathlib import Path
import sys
a=Path(sys.argv[1]).read_text()
assert 'var spread=forward*.061f+outwardFoot*.025f;' in a,'Idle stance not narrowed'
assert '-.19f*heroSupportOpenYaw*neutral' in a,'Chest was not opened further'
assert '33f+24f*openAtRest' in a,'Head needs enough range to compensate torso turn'
assert 'CalibrateHeroSoles();' in a and 'rightBase=neutralR-outwardFoot*(.035f*relaxed)' in a
assert 'if(heroAttacks)PoseHeroDirect(heroClip,p);' in a
print('PASS: narrow only idle lead-foot target; preserve support calibration, contact and look target')
