from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
assert 'ScavengerStrikeClipPhase(p,heavy)' in s,'visual attack is not aligned to hit'
assert '.302f*lead' in s,'longer guarded step missing'
assert 'if(heroAttacks)SoftenHeroSupport(p);' in s,'attack-only knee relief missing'
assert 'spine.SetPositionAndRotation(chestPos,chestRot);' in s,'grip and torso may drift'
