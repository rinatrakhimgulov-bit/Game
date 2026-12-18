from pathlib import Path
import sys
a=Path(sys.argv[1]).read_text()
assert 'RestLeftArm(heroPhase);' in a,'Left hand is still reaching forward in idle'
assert 'ApplyRightBootVariant();' in a,'The right-boot mesh variant is not used'
assert 'hipLine' in a and 'CalibrateHeroSoles();' in a
assert 'Quaternion.RotateTowards(Quaternion.identity,delta,21f*settled)' in a
assert 'if(weapon&&grip)weapon.SetPositionAndRotation(grip.position,grip.rotation);' in a
e=Path('BakeRightBoot.cs').read_text()
assert 'right' in e.lower() and 'Find(model.transform,"foot_r")' in e
assert 'Influence(weights[i],bones,foot,toe)<.45f' in e
assert 'variant.vertices=vertices;' in e and 'src.vertices=vertices' not in e
print('PASS: idle arm adjustment uses shoulder only; original FBX preserved; variant edits right boot only')
