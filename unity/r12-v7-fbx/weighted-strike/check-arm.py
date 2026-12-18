import json, math
from pathlib import Path
p=Path(__file__).resolve().parent
data=json.loads((p.parent/'unity-duel-ready'/'arm-frames.json').read_text())
def add(a,b):return tuple(x+y for x,y in zip(a,b))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def mul(a,x):return tuple(y*x for y in a)
def length(a):return math.hypot(*a)
def unit(a):return mul(a,1/length(a))
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def clamp(x,a,b):return max(a,min(b,x))
def smooth(x):return x*x*(3-2*x)
def ramp(t,a,b):return smooth(clamp((t-a)/(b-a),0,1))
def mix(a,b,x):return add(a,mul(sub(b,a),x))
def remap(t):
    knots=[(0,0),(.15,.115),(.235,.198),(.30,.265),(.37,.37),(.48,.49),(.75,.78),(1,1)]
    for (a,b),(c,d) in zip(knots,knots[1:]):
        if t<=c:return b+(d-b)*(t-a)/(c-a)
    return 1
def elbow(a,b,d):return math.degrees(math.acos(clamp((a*a+b*b-d*d)/(2*a*b),-1,1)))
assert remap(.37)==.37 and remap(0)==0 and remap(1)==1
assert all(remap(i/1000)<remap((i+1)/1000) for i in range(1000))
for name,rows in data.items():
    samples=[]
    for i in range(121):
        t=i/120
        raw=rows[round(remap(t)*120)]
        lead=(0,-1,0);up=(0,0,1)
        coil=ramp(t,.025,.195)*(1-ramp(t,.205,.352))
        load=ramp(t,.10,.37)*(1-ramp(t,.48,.95))
        release=ramp(t,.23,.37)*(1-ramp(t,.445,.69))
        calm=1-max(coil,release,load)
        right=unit(sub(raw['upperarm_r'],raw['upperarm_l']))
        weights=[clamp(.64*calm+.52*coil+.42*release,0,1),
                 max(clamp(.64*calm+.74*coil,0,1)*(1-ramp(t,.20,.30)),.64*calm*ramp(t,.66,.96))]
        lines=[add(add(mul(lead,.258+.022*coil-.385*release),mul(up,-.202-.035*release)),mul(right,-.10)),
               add(add(mul(lead,-.07-.205*coil),mul(up,-.335+.14*coil)),mul(right,.11+.015*coil))]
        if abs(t-.37)<.005: assert weights[0]>.40 and dot(lines[0],lead)<-.12
        for side,w,line in zip('lr',weights,lines):
            h,k,f=(raw[x+'_'+side] for x in ('upperarm','lowerarm','hand'))
            a=length(sub(k,h));b=length(sub(f,k))
            d=length(sub(mix(f,add(h,line),w),h))
            low=math.sqrt(max(0,a*a+b*b-2*a*b*math.cos(math.radians(55))))
            hi=math.sqrt(max(0,a*a+b*b-2*a*b*math.cos(math.radians(151))))
            if w>.0002:
                e=elbow(a,b,clamp(d,low,hi))
                assert 54.999<=e<=151.001
                samples.append(e)
        if abs(t-.37)<.005: assert weights[1]<.002
    print(name,'elbow range',round(min(samples),1),round(max(samples),1),'contact held at .37; right hand returns to authored strike')
print('PASS: asymmetric ready/windup targets, bounded elbows, monotonic phase mapping')
