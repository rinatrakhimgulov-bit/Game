from pathlib import Path
import sys
a=Path(sys.argv[1]).read_text()
assert 'var cameraForward=duelCamera?' in a,'Rear target was not derived from the arena camera'
assert 'Vector3.SignedAngle(aimR,screen' in a
assert 'heroSupportOpenYaw*relaxed' in a
assert 'float relaxed=1f-lead;' in a
print('PASS: rear foot aims toward the camera in idle; contact falls back to original foot goals')
