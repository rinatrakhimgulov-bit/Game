from pathlib import Path
import sys
a=Path(sys.argv[1]).read_text()
assert 'float relaxWeight=' in a,'No dynamic pelvis fit to planted feet'
assert 'ApparentKneeAngle(legL.position,l),153f,weight' in a
assert 'ApparentKneeAngle(legR.position,r),175.5f,weight' in a
assert 'heroRestFlexR,out kr,168f+9.5f*relaxWeight' in a
assert 'if(weapon&&grip)weapon.SetPositionAndRotation(grip.position,grip.rotation);' in a
assert 'CalibrateHeroSoles();' in a
print('PASS: idle knee targets, both real sole corrections, no change to strike sample')
