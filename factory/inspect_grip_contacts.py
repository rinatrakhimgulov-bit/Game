"""Independent exact exterior contact distance audit for staged S4.2 candidates.
Distances to real triangle surfaces, unsigned for open prop meshes. Does not
replace the existing penetration and intersection gates or certify force closure.
"""
import argparse
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from vtkmodules.vtkFiltersCore import vtkImplicitPolyDataDistance
import studio_grip_components as g

def run(recipe,report,out):
    j=g.load(recipe);r=g.load(report);s=g.source_path(j);rig=g.rig_from_mesh(g.Mesh(s))
    motion=g.ASTRA/g.CATALOG['heroes'][j['source']]['motion'] if j['family']=='human' else Path(j['motion'])
    for key,path in [('sourceSha256',s),('motionSha256',motion),('propSha256',Path(j['prop']))]:
        g.check(g.digest(path)==r[key],'Source mismatch '+key)
    t,pads,frames,controls,mag,palm,df,aj,roots,sp=g.prepare(j,s,rig,motion)
    obj=g.Mesh(j['prop']);parts={}
    for n in [j['grip'],*j.get('contactEnvelopeParts',[x for x in ('Binding','Tang','Rivets') if any(y.get('name')==x and 'mesh' in y for y in obj.doc['nodes'])])]:
        pp,tt=g.part(obj,n);f=vtkImplicitPolyDataDistance();f.SetInput(g.poly(pp,tt));parts[n]=f
    results=[]
    for i,candidate in enumerate(r['candidates']):
        x=np.array(candidate['parameters']);c=np.array(j['socket']['position'])+x[:3]*j['maxShiftMm']/1000
        rot=Rotation.from_rotvec(x[3:6]*np.radians(j['maxAngleDeg']))*Rotation.from_quat(j['socket']['rotation']);rows=[]
        for meta,posed in frames:
            q=rot.inv().apply(posed(x[6:])-c);groups={**pads,'palm':palm};d={}
            for n,ids in groups.items():
                d[n]={k:float(np.min(np.abs(g.distance(f,q[ids])))*1000) for k,f in parts.items()}
            rows.append(dict(**meta,distancesMm=d))
        worst={k:float(max(min(x['distancesMm'][k].values()) for x in rows)) for k in rows[0]['distancesMm']}
        results.append(dict(candidate=i,method=candidate.get('method','independent_joint_ik'),worstNearestSurfaceMm=worst,allPadsWithin2Mm=all(v<=2 for k,v in worst.items() if k!='palm'),palmWithin3Mm=worst['palm']<=3,rows=rows))
    g.write(Path(out),dict(status='diagnostic_only',candidates=results))
if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('recipe',type=Path);a.add_argument('report',type=Path);a.add_argument('out',type=Path);p=a.parse_args();run(p.recipe,p.report,p.out)
