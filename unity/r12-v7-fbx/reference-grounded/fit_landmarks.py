from kin import *
from scipy.optimize import least_squares
from pathlib import Path
import numpy as np
# Measured from the supplied image: weapon side hip/knee/ankle and far leg.
# Use ratios relative to the right ankle and visible height, not pixels.
H=1.60
photo={'hip_r':(304,452),'knee_r':(266,554),'ankle_r':(220,686),
       'hip_l':(393,451),'knee_l':(454,548),'ankle_l':(454,678)}
target={}
for k,(x,z) in photo.items():
    target[k]=((x-220)/602*H,(686-z)/602*H)
cam=(-1,0,0); direct=(0,-1,0)
def solve(x,axis=direct):
    front,back,height,fore,toward,roll,shiftR,poleR_in,poleL_in,hipYaw=x
    def angleaxis(axis,deg):
        a=math.radians(deg)*.5
        return (math.cos(a),*mul(unit(axis),math.sin(a)))
    across=unit(planar(horiz(sub(base['foot_l'],base['foot_r'])),axis))
    side=cross((0,0,1),axis)
    root=add(add(mul(axis,fore),mul(side,toward)),(0,0,height))
    q=qm(angleaxis(cross(unit(horiz(sub(base['thigh_l'],base['thigh_r']))),(0,0,-1)),roll),angleaxis((0,0,1),-hipYaw))
    result={}; metrics={}
    for s in 'lr':
        h,k,f=leg(base,s); center=base['pelvis']; A=length(sub(k,h)); B=length(sub(f,k))
        h,k,f=(add(center,qrot(q,sub(j,center))) for j in (h,k,f))
        h,k,f=(add(j,root) for j in (h,k,f))
        ankle=add(base['foot_'+s],mul(axis,front if s=='l' else back))
        ankle=add(ankle,mul(across,.025 if s=='l' else -shiftR))
        rawToe=unit(horiz(sub(base['ball_'+s],base['foot_'+s])))
        toeGoal=axis if s=='l' else cam
        yawFoot=math.degrees(math.atan2(cross(rawToe,toeGoal)[2],dot(rawToe,toeGoal)))
        yawFoot=clamp(yawFoot,-30,30) if s=='l' else clamp(yawFoot,-44,44)
        special=poleR_in if s=='r' else poleL_in
        kp=qrot(yaw_q(yawFoot*.68+special),poles[s])
        kc=goal(h,ankle,A,B,kp)
        if kc is None:
            un=unit(sub(ankle,h)); ankle=add(h,mul(un,A+B-.0002))
            kc=goal(h,ankle,A,B,kp)
        first=quat(sub(k,h),sub(kc,h)); second=quat(qrot(first,sub(f,k)),sub(ankle,kc))
        twist=qangle(qm(qm(second,first),qm(q,base['foot_'+s+'Q'])),qm(yaw_q(yawFoot),base['foot_'+s+'Q']))
        result['hip_'+s]=h;result['knee_'+s]=kc;result['ankle_'+s]=ankle
        metrics[s]=(kin(h,kc,ankle),twist)
    return result,metrics
def compare(x,diag=False):
    loss=[]
    for axis in (direct,forward):
        res,met=solve(x,axis)
        root=res['ankle_r']
        d={k:(dot(sub(v,root),axis),sub(v,root)[2]) for k,v in res.items()}
        for k,xy in d.items():
            w={'hip_r':2.2,'knee_r':2.6,'ankle_l':2.4,'knee_l':1.25}.get(k,.9)
            loss += [(a-b)*w for a,b in zip(xy,target[k])]
        for s,(angle,twist) in met.items():
            goalAngle=164 if s=='r' else 144
            loss += [(angle-goalAngle)*(.024 if s=="r" else .013),max(0,twist-34)*.020]
            loss += [max(0,angle-167.5)*.033]
        if diag: print(d,met)
    return loss+[.3*(x[0]-.065),.5*(x[1]-.12),.3*(x[2]-.005),.15*(x[4]+.03),.0015*x[7],.0015*x[8]]
v=[.05,.105,-.017,.041,-.028,6,.006,0,0,43]
low=[.025,.075,-.075,-.02,-.075,-2,-.015,-33,-26,42.999]
hi=[.16,.19,.032,.090,.037,13,.035,30,30,43.001]
f=least_squares(compare,v,bounds=(low,hi),max_nfev=1700)
print('fitted',list(np.round(f.x,5)),f.cost,'start',sum(r*r for r in compare(v))/2)
compare(f.x,True)
