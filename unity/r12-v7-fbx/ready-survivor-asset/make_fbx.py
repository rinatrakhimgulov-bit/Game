from pathlib import Path
import struct,zlib,sys,dataclasses,hashlib
import numpy as np
p=Path(__file__).resolve().parent
src=p.parent/'unity-fbx/Assets/Iskazhenie/Models/Survivor.fbx'
out=p/'Survivor_RightBoot.fbx'
original=src.read_bytes()
header=original[:27]
assert header.startswith(b'Kaydara FBX Binary')
ver=struct.unpack_from('<I',header,23)[0]
if ver<7500: fmt='<IIIB'
else: fmt='<QQQB'
hs=struct.calcsize(fmt)
null=bytes(hs)
@dataclasses.dataclass
class Node:
    name:bytes
    count:int
    props:bytes
    children:list
    terminal:bytes
def read(data,at):
    end,count,pLen,nLen=struct.unpack_from(fmt,data,at)
    if not end:
        assert data[at:at+hs]==null
        return None,at+hs
    assert at+hs+nLen+pLen<=end<=len(data),(at,end)
    begin=at+hs
    name=data[begin:begin+nLen]
    props=data[begin+nLen:begin+nLen+pLen]
    slot=begin+nLen+pLen
    children=[]
    terminal=b''
    while slot<end:
        child,slot=read(data,slot)
        if child is None:
            terminal=null;break
        children.append(child)
    assert slot==end,(name,slot,end)
    return Node(name,count,props,children,terminal),end
def read_root(data):
    at=27; nodes=[]
    while True:
        n,at=read(data,at)
        if n is None:return nodes,data[at:]
        nodes.append(n)
def select(nodes):
    pool=[]
    def walk(n,par=None):
        if n.name==b'Vertices' and par==b'Geometry':pool.append(n)
        for c in n.children:walk(c,n.name)
    for n in nodes:walk(n)
    return pool
def fbx_array(n):
    assert n.count==1 and n.props[:1] in (b'd',b'f')
    nElem,encoded,bytesN=struct.unpack_from('<III',n.props,1)
    dtype=np.dtype('<f8' if n.props[:1]==b'd' else '<f4')
    data=n.props[13:]
    assert len(data)==bytesN
    if encoded:
        assert encoded==1
        data=zlib.decompress(data)
    arr=np.frombuffer(data,dtype=dtype)
    assert arr.size==nElem and nElem%3==0
    return arr.reshape((-1,3)),dtype
def write(node,buffer):
    at=len(buffer)
    buffer.extend(null)
    buffer.extend(node.name)
    buffer.extend(node.props)
    for c in node.children:write(c,buffer)
    buffer.extend(node.terminal)
    struct.pack_into(fmt,buffer,at,len(buffer),node.count,len(node.props),len(node.name))
def flatten(nodes,path=()):
    for n in nodes:
        yield (path+(n.name,),n.props,n.count,n.terminal)
        yield from flatten(n.children,path+(n.name,))
before,footer=read_root(original)
data=np.load(p/'boot-control-points.npz')
old,new=data['old'],data['new']
matches=[]
for n in select(before):
    a,dtype=fbx_array(n)
    if len(a)==len(old):matches.append((n,a,dtype))
assert len(matches)==1,[(len(fbx_array(n)[0]),n.name) for n in select(before)]
node,raw,dtype=matches[0]
design=np.column_stack((raw,np.ones(len(raw))))
M=np.linalg.lstsq(design,old,rcond=None)[0]
err=np.max(np.linalg.norm(design@M-old,axis=1))
assert err<2e-5,err
delta=new-old
changed=np.linalg.norm(delta,axis=1)>1e-8
assert 1000<changed.sum()<10000
# Use the original FBX's exact coordinates for every untouched point.
result=raw.copy()
result[changed]+=delta[changed]@np.linalg.inv(M[:3,:])
result=result.astype(dtype)
assert np.all(result[~changed]==raw[~changed])
assert float(np.max(np.linalg.norm((result-raw)@M[:3,:],axis=1)))<.040
posdata=zlib.compress(result.tobytes(order='C'),9)
node.props=node.props[:1]+struct.pack('<III',result.size,1,len(posdata))+posdata
output=bytearray(header)
for n in before:write(n,output)
output.extend(null)
assert len(footer)>=161 and footer[16:20]==bytes(4) and struct.unpack_from('<I',footer,len(footer)-140)[0]==ver
output.extend(footer[:20])
output.extend(bytes((-len(output))%16 or 16))
output.extend(footer[-140:])
after,tail=read_root(output)
orig_tree=list(flatten(read_root(original)[0]))
new_tree=list(flatten(after))
assert len(orig_tree)==len(new_tree)
diff=[(a,b) for a,b in zip(orig_tree,new_tree) if a!=b]
assert len(diff)==1 and diff[0][0][0][-2:]==(b'Geometry',b'Vertices'),[a[0] for a,b in diff]
out.write_bytes(output)
print('FBX',ver, 'control points',len(raw),'right boot edited',int(changed.sum()),
      'exact mapping max error',err,'unchanged nodes',len(orig_tree)-1,'asset bytes',len(output),'sha',hashlib.sha256(output).hexdigest())
