from pathlib import Path
import json,sys
report=json.loads(Path(__file__).with_name('UpperBody_Baseline.json').read_text())
b=report['R3_pose']; a=report[sys.argv[1]]; c=report['clip_first_frame']
assert a['r']['upper_radius_p90_mm']<b['r']['upper_radius_p90_mm']*.94, 'right biceps not reduced'
assert 151<a['l']['elbow_deg']<165,'left arm still pinched or locked straight'
for axis in [0,2]:
    key='head_local_span_max_min_mm'
    assert abs(a[key][axis]-c[key][axis])<abs(b[key][axis]-c[key][axis])*.7,'head still compressed'
print('PASS: measured upper-arm taper, relaxed elbow, less group deformation at head')
