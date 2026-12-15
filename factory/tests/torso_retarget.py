"""M10.1 actual MPFB assets: comparative deformation checks (no game installation)."""
import os,sys,json
from pathlib import Path
import numpy as np
HERE=Path(__file__).resolve().parents[1];sys.path.insert(0,str(HERE))
from compile_asset import Reference,Mesh
from creatures.anatomy import Rig
from creatures.torso_retarget import assess,export

def main():
    out=Path(os.environ['TORSO_OUT']).resolve();out.mkdir(parents=True,exist_ok=True)
    j=json.loads((HERE/'jobs/scavenger_grounded.json').read_text());r=Rig(j)
    results=[]
    for sex in ('male','female'):
        ref=Reference(sex);base=None
        for method,binding,fraction in [('linear','axial',0.),('linear','diffused',0.),('rbf_translation','diffused',0.),('rbf_rotated','diffused',0.),('rbf_face','diffused',0.),('rbf_face','diffused',.55),('rbf_face','diffused',.85)]:
            mesh,rep=assess(ref,r,j['animation'],method,binding,fraction)
            if base is None:base=mesh
            np.testing.assert_array_equal(mesh[1],base[1]);np.testing.assert_array_equal(mesh[3],base[3]);np.testing.assert_allclose(mesh[2].sum(1),1.)
            assert rep['maxSeamGapMm']<1e-6 and rep['topology']['components']==1 and rep['topology']['nonManifold']==0
            assert np.count_nonzero(mesh[2],axis=1).max()<=4
            if fraction==0 and (method,binding) in [('linear','axial'),('rbf_face','diffused')]:
                path=out/f'{sex}_{method}_{binding}.glb';export(ref,r,mesh,path,method);assert len(Mesh(path).part('ReferenceTorso')[2])==rep['triangles']
            results.append(rep)
            print(sex,method,binding,fraction,'bind',rep['bindAreaRatio'],'edge',rep['animatedEdgeRatio'],'area',rep['animatedMinAreaRatio'],'shift',rep['maxDownHeadShiftMm'],'accepted',rep['accepted'],flush=True)
    (out/'report.json').write_text(json.dumps(results,indent=2)+'\n')
    print('Compared',len(results),'candidates; numerical gate passes',sum(x['accepted'] for x in results))
if __name__=='__main__':main()
