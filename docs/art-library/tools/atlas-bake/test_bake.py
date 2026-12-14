import json,struct,hashlib,sys
from pathlib import Path
import numpy as np
from PIL import Image
from atlas_bake import bake,position_map

def load_body(path):
    b=Path(path).read_bytes(); length=struct.unpack_from('<I',b,12)[0]; j=json.loads(b[20:20+length]); binary=b[28+length:]
    node=next(n for n in j['nodes'] if n['name']=='body_skin'); m=j['meshes'][node['mesh']]['primitives'][0]
    def read(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]); count={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
        assert v.get('byteStride',dt.itemsize*count)==dt.itemsize*count
        return np.frombuffer(binary,dtype=dt,count=a['count']*count,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,count)
    return read(m['attributes']['POSITION']),read(m['indices']).reshape(-1,3),read(m['attributes']['TEXCOORD_0'])

if __name__=='__main__':
    p=np.array([[0,0,0],[1,0,0],[1,1,0],[0,1,0]],float); t=np.array([[0,1,2],[0,2,3]]); uv=p[:,:2]
    a,r,stats=bake(p,t,uv,64); assert stats['coverage']==1 and not stats['conflicts']; assert np.array_equal(a,bake(p,t,uv,64)[0])
    _,_,conflict=position_map(np.vstack([p,p+[0,0,1]]),np.vstack([t,t+4]),np.vstack([uv,uv]),64); assert conflict.all()
    p,t,uv=load_body(sys.argv[1]); out=Path(__file__).parent
    print('body',len(p),len(t),'uv',uv.min(0),uv.max(0),flush=True)
    for size in (1024,2048):
        pos,valid,conflict=position_map(p,t,uv,size); print('raster',size,int(valid.sum()),int(conflict.sum()),flush=True); del pos,valid
        if conflict.any(): continue
        a,r,stats=bake(p,t,uv,size); a2,r2,_=bake(p,t,uv,size); assert np.array_equal(a,a2) and np.array_equal(r,r2)
        Image.fromarray(a).save(out/f'albedo_{size}.webp',quality=92); Image.fromarray(r).save(out/f'roughness_{size}.webp',quality=92)
        stats['triangles']=len(t);stats['deterministic']=True;stats['sha256']=hashlib.sha256(a.tobytes()+r.tobytes()).hexdigest()
        (out/f'report_{size}.json').write_text(json.dumps(stats,indent=2)); print(stats,flush=True)
