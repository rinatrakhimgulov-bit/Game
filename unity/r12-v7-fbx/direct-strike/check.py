from pathlib import Path
import math,sys
s=Path(sys.argv[1]).read_text()
assert 'HeroCoil(' not in s,'Legacy windup is still active'
assert 'PoseHeroDirect(heroClip,p);' in s
assert 'p<impact?impact:HeroClipPhase(p)' in s,'Authored windup keys are still played'
assert 'Vector3.Lerp(heroPoseIdlePositions[i],bone.localPosition,mix)' in s
assert 'var spread=forward*.10f+outwardFoot*.025f;' in s
assert 'float lift=.031f*StepLift(outward)+.037f*StepLift(back);' in s
assert 'var relaxedYawL=' in s and 'relaxed &&' not in s
assert 'desiredL=leftLeads?forward:' in s and 'desiredR=!leftLeads?forward:' in s
assert 'if(heroAttacks)ApplyReadyArms(heroPhase);' in s
assert 'if(weapon&&grip)weapon.SetPositionAndRotation(grip.position,grip.rotation);' in s
def ramp(v,a,b):
    t=min(1,max(0,(v-a)/(b-a)));return t*t*(3-2*t)
for p,expected in [(0,1),(.37,0),(1,1)]:
    o=ramp(p,.055,.325);back=ramp(p,.63,.955);lead=o*(1-back)
    assert abs((1-lead)-expected)<1e-10
    assert (lead*.32 + .10*(1-lead))>=.10
print('PASS: no anticipation keys; stable spread/short step; original contact and grip retained')
