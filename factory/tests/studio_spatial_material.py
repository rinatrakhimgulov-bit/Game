"""S5.2 controls and native model fixtures (creature model supplied explicitly)."""
import argparse,sys,json
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from compile_asset import Reference,ASTRA,Mesh,write
from studio_spatial_material import run,compile_layers,evaluate,opacity,bake,tangent_frame

def controls():
    n=np.array([[0.,0.,1.],[0.,0.,1.]])
    t,b=tangent_frame(n,np.array([1.,0.,0.]),np.array([0.,-1.,0.]))
    np.testing.assert_array_equal(t,[[1,0,0],[1,0,0]]);np.testing.assert_array_equal(b,[[0,-1,0],[0,-1,0]])
    spec={'seed':42,'base':{'profile':'steel'},'layers':[{'profile':'rust','mask':{'kind':'ellipsoid','joint':'test','radiiMm':[50,50,50]}}]}
    bind=np.eye(4);bind[:3,3]=[1,2,3];ls=compile_layers(spec,{'test':bind});q=np.array([[1.,2.,3.],[1.1,2.,3.]])
    np.testing.assert_array_equal(opacity(q,ls[1]),[1,0]);c,r,m,h,_=evaluate(q,ls);np.testing.assert_array_equal(m,[0,1]);np.testing.assert_allclose(h,evaluate(q,ls,True))
    np.testing.assert_array_equal(evaluate(q,ls)[0],c)
    try:compile_layers(spec,{})
    except ValueError:pass
    else:raise AssertionError('Unknown anchor accepted')
    a={'POSITION':np.array([[0,0,0],[1,0,0],[0,1,0],[0,0,.1],[1,0,.1],[0,1,.1]]),'NORMAL':np.tile([0,0,1.],(6,1)), 'TEXCOORD_0':np.tile([[0,0],[1,0],[0,1]],(2,1))}
    try:bake(a,np.array([[0,1,2],[3,4,5]]),ls,256)
    except ValueError as e:assert 'Overlapping UV' in str(e),e
    else:raise AssertionError('Overlap accepted')
    _,a,t,_=Reference('male').part('Shirt')
    try:bake(a,t,ls,256)
    except ValueError as e:assert 'Overlapping UV' in str(e),e
    else:raise AssertionError('Repeated garment UV accepted')

def overlay(profile,joint,radii,offset,opacity=1,**kw):
    return dict(profile=profile,mask=dict(kind='ellipsoid',joint=joint,radiiMm=radii,offsetMm=offset,opacity=opacity),**kw)

def recipes(creature,size):
    for sex in ('male','female'):
        yield dict(id='spatial_'+sex,size=size,seed=421,base=dict(profile='skin',color='#b58a78',scaleMm=15,reliefMm=.09), layers=[overlay('dirt','hand_r',[160,180,180],[0,-35,60],.75,color='#594a3e',scaleMm=22),overlay('scar','lowerarm_l',[18,125,65],[0,-35,0],.9,color='#b97569',heightOffsetMm=.14,scaleMm=9),overlay('skin','head',[160,190,170],[0,30,30],.7,color='#ca9b87',scaleMm=11)], target=dict(source=str(Reference(sex).path),part='Body'))
    yield dict(id='spatial_scavenger',size=size,seed=425,base=dict(profile='skin',color='#866451',scaleMm=16,reliefMm=.14), layers=[overlay('chitin','chest',[230,260,220],[0,0,-25],.88,color='#493732',scaleMm=26,reliefMm=.3),overlay('scar','forearm_r',[140,230,200],[0,-60,0],.85,color='#813f35',scaleMm=11,heightOffsetMm=.18),overlay('skin','head',[160,180,180],[0,30,20],.85,color='#a99a84',scaleMm=14)],target=dict(source=str(creature.resolve()),part='Organic'))

def main():
    p=argparse.ArgumentParser();p.add_argument('out',type=Path);p.add_argument('--creature',type=Path,required=True);p.add_argument('--size',type=int,default=1024);args=p.parse_args()
    controls();print('S5_2_CONTROLS_PASS',flush=True)
    args.out.mkdir(parents=True,exist_ok=True);rows=[]
    for r in recipes(args.creature,args.size):
        x=run(r,args.out/r['id']);rows.append(x);print('S5_2_CASE',json.dumps(x),flush=True)
        assert x['stats']['overlappingSamples']==0 and x['stats']['degenerateUVFaces']==0
        assert all(m['maxOpacity']>.1 for m in x['stats']['masks'])
    write(args.out/'summary.json',rows);print('S5_2_PASS',len(rows),flush=True)
if __name__=='__main__':main()
