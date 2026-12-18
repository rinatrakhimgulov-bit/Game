import re,sys
from pathlib import Path
src=Path(sys.argv[1]).read_text()
a=src.split('        void ApplyReadyArms',1)[1].split('        static void SetArmWrist',1)[0]
w=src.split('        static void SetArmWrist',1)[1].split('        void CalibrateHeroFocusAndFeet',1)[0]
assert 'if(heroAttacks)ApplyReadyArms(heroPhase);' in src,'Arm IK ran during idle'
assert not any('calm' in line for line in a.splitlines() if re.search(r'float [lr]=|r=Mathf.Max',line)),'Idle reintroduced during recovery'
assert 'wrist.rotation' not in w and 'wrist.localRotation' not in w,'Arm solver changes local wrist keys'
assert 'if(weapon&&grip)weapon.SetPositionAndRotation(grip.position,grip.rotation);' in src
assert 'if(p<.37f)return Mathf.Lerp(.265f,.37f' in src
print('PASS: idle arm solver bypass, no world-space wrist override, unchanged grip attachment/contact retime')
