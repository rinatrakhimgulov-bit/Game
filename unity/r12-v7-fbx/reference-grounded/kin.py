import json,math,os,sys
from pathlib import Path
p=Path(__file__).resolve().parent
data=json.loads((p.parent/'unity-duel-upright/hero-frames.json').read_text())
def add(a,b):return tuple(x+y for x,y in zip(a,b))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def mul(a,x):return tuple(y*x for y in a)
def length(a):return math.hypot(*a)
def unit(a):return mul(a,1/length(a))
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def planar(v,n):return sub(v,mul(n,dot(v,n)))
def horiz(v):return v[:2]+(0.0,)
def angle(a,b):return math.degrees(math.acos(max(-1,min(1,dot(unit(a),unit(b))))))
def quat(a,b):
 x,y=unit(a),unit(b);c=cross(x,y);d=1+dot(x,y)
 if d<1e-8:
  axes=[(1,0,0),(0,1,0),(0,0,1)]
  u=unit(cross(x,min(axes,key=lambda a:abs(dot(x,a)))))
  return (0,*u)
 return unit((d,*c))
def qm(a,b):
 w,*v=a;x,*y=b
 return (w*x-dot(v,y),*add(add(mul(y,w),mul(v,x)),cross(v,y)))
def qrot(q,x):
 w,*v=q
 return qm(qm(q,(0,*x)),(w,*mul(v,-1)))[1:]
def qangle(a,b):return math.degrees(2*math.acos(min(1,abs(dot(unit(a),unit(b))))))
def clamp(x,a,b):return max(a,min(b,x))
def kin(hip,knee,ankle):
 return angle(sub(hip,knee),sub(ankle,knee))
def smooth(x):return x*x*(3-2*x)
def u(t,a,b):return min(1,max(0,(t-a)/(b-a)))
def bump(x):return 16*x*x*(1-x)*(1-x)
def goal(hip,f,a,b,rawpole):
 d=sub(f,hip);n=length(d)
 if not abs(a-b)+.00005<n<a+b-.00005:return
 n0=unit(d);v=planar(rawpole,n0)
 if length(v)<1e-5:return
 along=(a*a-b*b+n*n)/(2*n)
 return add(add(hip,mul(n0,along)),mul(unit(v),math.sqrt(max(0,a*a-along*along))))
base=data['CenterSlash'][0]
def leg(frame,s):return tuple(frame[k+s] for k in ('thigh_','calf_','foot_'))
poles={};k0={}
for s in 'lr':
 h,k,f=leg(base,s);poles[s]=unit(planar(sub(k,h),unit(sub(f,h))));k0[s]=kin(h,k,f)
forward=unit(horiz(add(sub(base['ball_l'],base['foot_l']),sub(base['ball_r'],base['foot_r']))))
first=max('lr',key=lambda s:dot(base['foot_'+s],forward))
def toe_yaw(s):
    rear='r' if first=='l' else 'l'
    toe=unit(horiz(sub(base['ball_'+s],base['foot_'+s])))
    front=add(base['foot_'+first],mul(forward,-.055))
    support=add(base['foot_'+rear],mul(forward,.09))
    target=forward if s==first else unit(horiz(sub(front,support)))
    full=math.degrees(math.atan2(cross(toe,target)[2],dot(toe,target)))
    cap=26 if s==first else 19
    return max(-cap,min(cap,full))
def yaw_q(deg):
    a=math.radians(deg)*.5
    return (math.cos(a),0,0,math.sin(a))
yaws={s:toe_yaw(s) for s in 'lr'}
print('goal toe yaw',yaws)
print('rest flex',k0,'lead',first)
