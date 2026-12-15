"""Read exact installed GLBs; evaluate linear skinning at authored key times.
No Blender or runtime claim: direct independent glTF evaluation.
"""
from pathlib import Path
import sys,json,hashlib
import numpy as np
from scipy.spatial.transform import Rotation,Slerp
ROOT=Path(__file__).resolve().parent/'Game-M9'
sys.path.insert(0,str(ROOT/'astra/tools'))
from patterns import Reference,Mesh

def sample(ref):
 m=Mesh(ROOT/'astra/assets/animations'/f'{ref.id}.glb')
 nodes=m.doc['nodes']; names=[n['name'] for n in nodes]; assert names==ref.names
 base=np.array([n.get('translation',[0,0,0]) for n in nodes]); out={}
 for clip in m.doc['animations']:
  tracks=[]
  for ch in clip['channels']:
   sm=clip['samplers'][ch['sampler']]; assert sm.get('interpolation','LINEAR')=='LINEAR'
   t=m.get(sm['input']).ravel(); v=m.get(sm['output']);tracks.append((ch['target']['node'],ch['target']['path'],t,v))
  times=np.unique(np.concatenate([t for _,_,t,v in tracks])); arr=[]
  for time in times:
   local=np.tile(np.eye(4),(len(names),1,1));local[:,:3,3]=base
   for j,kind,t,v in tracks:
    if kind=='rotation':
     local[j,:3,:3]=Rotation.from_quat(v[0]).as_matrix() if len(t)==1 else Slerp(t,Rotation.from_quat(v))(np.clip(time,t[0],t[-1])).as_matrix()
    elif kind=='translation':local[j,:3,3]=[np.interp(time,t,v[:,i]) for i in range(3)]
    else: raise ValueError(kind)
   world=local.copy()
   for j,parent in enumerate(ref.parents):
    if parent>=0:world[j]=world[parent]@local[j]
   ib=ref.get(ref.doc['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
   arr.append((float(time/times[-1]) if times[-1] else 0.,(world@ib)[:,:3]))
  out[clip['name']]=arr
 return out

def audit(sex):
 ref=Reference(sex); _,a,faces,_=ref.part('Body');p=a['POSITION'].astype(float); t=faces.astype(int)
 _,ix,back=np.unique(p,axis=0,return_index=True,return_inverse=True);back=back.ravel(); tw=back[t]; pv=p[ix]
 # Face area by authored region; aggregate worst and quantiles across keys.
 region=np.empty(len(t),object)
 for name,covers,start,count in ref.ranges:region[start//3:(start+count)//3]=name
 area=lambda x:np.linalg.norm(np.cross(x[tw[:,1]]-x[tw[:,0]],x[tw[:,2]]-x[tw[:,0]]),axis=1)
 a0=area(pv);assert (a0>1e-12).all()
 w=a['WEIGHTS_0'].astype(float); ids=a['JOINTS_0']; frames=sample(ref);stats={n:[] for n in sorted(set(region))}; max_gap=0.; records=[]
 for clip,rs in frames.items():
  for phase,mat in rs:
   M=np.einsum('ni,nijk->njk',w,mat[ids]);q=np.einsum('nij,nj->ni',M[:,:,:3],p)+M[:,:,3]
   max_gap=max(max_gap,float(np.linalg.norm(q[ix[back]]-q,axis=1).max()))
   ratio=area(q[ix])/a0
   for name in stats:
    vals=ratio[region==name];stats[name].append(vals)
   records.append({'clip':clip,'phase':phase,'minArea':float(ratio.min()),'maxArea':float(ratio.max()),'compressedFaces':int((ratio<.25).sum()),'stretchedFaces':int((ratio>3).sum())})
 result={'sex':sex,'modelSha256':ref.signature,'motionSha256':hashlib.sha256((ROOT/'astra/assets/animations'/f'{sex}.glb').read_bytes()).hexdigest(),'joints':len(ref.names),'triangles':len(t),'weldedVertices':len(ix),'clips':len(frames),'keyPoses':len(records),'maxSeamGapMm':max_gap*1000,'regionArea':{n:{'min':float(np.concatenate(a).min()),'p01':float(np.quantile(np.concatenate(a),.01)),'p99':float(np.quantile(np.concatenate(a),.99)),'max':float(np.concatenate(a).max())} for n,a in stats.items()},'worstCompression':min(records,key=lambda a:a['minArea']),'worstStretch':max(records,key=lambda a:a['maxArea']),'samples':records}
 return result
if __name__=='__main__':
 result=[audit(s) for s in ('male','female')];(Path(__file__).parent/'body_audit.json').write_text(json.dumps(result,indent=2));print(json.dumps([{k:v for k,v in x.items() if k!='samples'} for x in result],indent=2))
