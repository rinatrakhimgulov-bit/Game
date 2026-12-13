// Original geometry, deterministic; usage: node generate.mjs (writes field_cleaver.glb beside this file).
import {writeFileSync} from 'node:fs';
function generate(){
 const mats=[
 {name:"FieldCleaverSteel",pbrMetallicRoughness:{baseColorFactor:[.76,.75,.70,1],metallicFactor:.87,roughnessFactor:.7}},
 {name:"FieldCleaverEdge",pbrMetallicRoughness:{baseColorFactor:[.68,.7,.71,1],metallicFactor:.94,roughnessFactor:.35}},
 {name:"FieldCleaverTang",pbrMetallicRoughness:{baseColorFactor:[.19,.16,.13,1],metallicFactor:.82,roughnessFactor:.73}},
 {name:"FieldCleaverLeather",pbrMetallicRoughness:{baseColorFactor:[.18,.103,.057,1],metallicFactor:0,roughnessFactor:.93}},
 {name:"FieldCleaverBinding",pbrMetallicRoughness:{baseColorFactor:[.24,.148,.084,1],metallicFactor:0,roughnessFactor:.88}},
 {name:"FieldCleaverRivet",pbrMetallicRoughness:{baseColorFactor:[.39,.36,.30,1],metallicFactor:.88,roughnessFactor:.59}}
 ];
 const parts=mats.map(()=>({p:[],n:[],uv:[],c:[],i:[]}));
 const sub=(a,b)=>a.map((v,i)=>v-b[i]);const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 function tri(m,a,b,c,out,uvs=null,shade=1){let n=cross(sub(b,a),sub(c,a));let len=Math.hypot(...n);if(len<1e-10)return;if(out&&dot(n,out)<0){[b,c]=[c,b];if(uvs)[uvs[1],uvs[2]]=[uvs[2],uvs[1]];n=n.map(v=>-v)}n=n.map(v=>v/len);
 let t=parts[m];for(let [i,p] of [a,b,c].entries()){t.i.push(t.p.length/3);t.p.push(...p);t.n.push(...n);t.uv.push(...(uvs?uvs[i]:[(p[2]+.045)/.12,(p[1]+.1)/.61]));let s=Math.max(.4,Math.min(1,shade*(.965+.035*Math.sin(p[1]*1370+p[2]*1930))));t.c.push(s,s,s)}}
 function quad(m,a,b,c,d,out,shade=1){tri(m,a,b,c,out,null,shade);tri(m,a,c,d,out,null,shade)}
 // Cross sections in X/Z. +Y follows the blade. Slight asymmetric tip and clipped spine.
 const sections=[[.078,-.020,.028,.0046],[.103,-.026,.041,.0045],[.13,-.028,.051,.0043],[.20,-.027,.058,.0040],[.27,-.026,.065,.0038],[.34,-.024,.071,.0036],[.398,-.021,.070,.0033],[.437,-.006,.061,.0026],[.468,.012,.047,.0018],[.491,.028,.033,.0006]];
 const ring=([y,z0,z1,t])=>[[0,y,z0],[t*.78,y,z0+.005],[t,y,z1-(z1-z0)*.24],[.00055,y,z1],[-.00055,y,z1],[-t,y,z1-(z1-z0)*.24],[-t*.78,y,z0+.005]];
 const rings=sections.map(ring);
 for(let i=0;i<rings.length-1;i++){for(let k=0;k<7;k++){let l=(k+1)%7,a=rings[i][k],b=rings[i][l],c=rings[i+1][l],d=rings[i+1][k],z=(sections[i][1]+sections[i][2])/2;let out=[(a[0]+b[0])/2,0,(a[2]+b[2])/2-z];let material=[2,3,4].includes(k)?1:0;quad(material,a,b,c,d,out,.98-.08*(material===0?Math.abs(Math.sin(i*1.7+k)):0));}}
 for(let end of [0,rings.length-1]){let r=rings[end];let mid=[0,sections[end][0],(sections[end][1]+sections[end][2])/2];for(let k=0;k<7;k++)tri(end?1:2,mid,r[k],r[(k+1)%7],[0,end?1:-1,0])}
 // Rounded, closed elliptical handle components with variable radii.
 function grip(m,rows,N=24){let r=rows.map(([y,rx,rz])=>Array.from({length:N},(_,i)=>[rx*Math.cos(i*2*Math.PI/N),y,rz*Math.sin(i*2*Math.PI/N)]));for(let j=0;j<r.length-1;j++)for(let i=0;i<N;i++){let k=(i+1)%N,a=r[j][i],b=r[j][k],c=r[j+1][k],d=r[j+1][i];let theta=(i+.5)*2*Math.PI/N;quad(m,a,b,c,d,[Math.cos(theta),0,Math.sin(theta)],.92+.08*Math.sin(i*2.7+j*3.1)**2)}for(let j of [0,r.length-1])for(let i=0;i<N;i++)tri(m,[0,rows[j][0],0],r[j][i],r[j][(i+1)%N],[0,j?1:-1,0]);}
 grip(2,[[-.093,.010,.014],[-.087,.015,.020],[-.073,.016,.020],[.070,.015,.019],[.081,.017,.024],[.085,.011,.018]]);
 grip(3,[[-.078,.014,.018],[-.069,.016,.021],[-.045,.0145,.019],[-.013,.014,.018],[.02,.014,.018],[.048,.015,.019],[.063,.016,.020],[.072,.014,.018]]);
 // Wound raised strip: 9 turns, tapered lip and three-dimensional overlaps.
 const steps=216, turns=9;
 const p=(u,v)=>{let a=u*turns*2*Math.PI;let y=-.069+u*.129+v*.011;let bulge=.0006+.0013*Math.sin(Math.PI*v);let taper=.001*Math.cos(u*2*Math.PI);return [( .0148+bulge+taper)*Math.cos(a),y,(.019+bulge+taper)*Math.sin(a)]};
 for(let i=0;i<steps;i++){let u=i/steps,w=(i+1)/steps,a=(u+w)*turns*Math.PI;quad(4,p(u,0),p(w,0),p(w,.45),p(u,.45),[Math.cos(a),0,Math.sin(a)],.84+.13*Math.sin(i*.72)**2);quad(4,p(u,.45),p(w,.45),p(w,1),p(u,1),[Math.cos(a),0,Math.sin(a)],.96);}
 // Small practical forged hand stop, not an oversized fantasy crossguard.
 grip(2,[[.066,.015,.021],[.070,.018,.031],[.078,.0185,.033],[.084,.014,.026],[.087,.010,.022]],32);
 // Riveted tang end pins on both sides, low profile.
 function pin(y,side){let x=side*.0155,R=.0037;let N=16;for(let i=0;i<N;i++){let a=i*2*Math.PI/N,b=(i+1)*2*Math.PI/N;let p=(x0,t)=>[x0,y+R*Math.cos(t),R*Math.sin(t)];tri(5,[x+side*.001, y,0],p(x+side*.001,a),p(x+side*.001,b),[side,0,0]);quad(5,p(x,a),p(x,b),p(x+side*.001,b),p(x+side*.001,a),[0,Math.cos((a+b)/2),Math.sin((a+b)/2)]);}}
 for(let y of [-.060,.057])for(let side of [-1,1])pin(y,side);
 const doc={asset:{version:"2.0",generator:"ISKAZHENIE field cleaver original geometry v1"},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:mats,accessors:[],bufferViews:[],buffers:[{byteLength:0}]};let chunks=[],off=0;
 function add(vals,type,comp,target){let width={SCALAR:1,VEC2:2,VEC3:3}[type],size=comp===5126?4:2;let buf=new Uint8Array(vals.length*size),dv=new DataView(buf.buffer);vals.forEach((v,i)=>comp===5126?dv.setFloat32(i*4,v,true):dv.setUint16(i*2,v,true));let padding=(4-buf.length%4)%4;let bv=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:off,byteLength:buf.length,target});chunks.push(buf,new Uint8Array(padding));off+=buf.length+padding;let acc={bufferView:bv,componentType:comp,count:vals.length/width,type};if(target===34962&&type==="VEC3"&&vals===currentPos){acc.min=[0,1,2].map(j=>vals.reduce((m,v,i)=>i%3===j?Math.min(m,v):m,Infinity));acc.max=[0,1,2].map(j=>vals.reduce((m,v,i)=>i%3===j?Math.max(m,v):m,-Infinity));}doc.accessors.push(acc);return doc.accessors.length-1}
 let currentPos=null;for(let i=0;i<parts.length;i++){let t=parts[i];if(!t.i.length)continue;currentPos=t.p;let attributes={POSITION:add(t.p,"VEC3",5126,34962),NORMAL:add(t.n,"VEC3",5126,34962),TEXCOORD_0:add(t.uv,"VEC2",5126,34962),COLOR_0:add(t.c,"VEC3",5126,34962)};let mesh=doc.meshes.length;doc.meshes.push({primitives:[{attributes,indices:add(t.i,"SCALAR",5123,34963),material:i}]});doc.nodes.push({name:["Blade","HonedEdge","Tang","Grip","Binding","Rivets"][i],mesh});doc.scenes[0].nodes.push(doc.nodes.length-1)}
 doc.buffers[0].byteLength=off;let js=JSON.stringify(doc),jl=(js.length+3)&~3;let out=new Uint8Array(28+jl+off),dv=new DataView(out.buffer);dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,out.length,true);dv.setUint32(12,jl,true);dv.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+jl);for(let i=0;i<js.length;i++)out[20+i]=js.charCodeAt(i);dv.setUint32(20+jl,off,true);dv.setUint32(24+jl,0x004e4942,true);let q=28+jl;for(let b of chunks){out.set(b,q);q+=b.length}return {bytes:out,triangles:parts.reduce((s,p)=>s+p.i.length/3,0),doc};
}
const model=generate();writeFileSync(new URL('./field_cleaver.glb',import.meta.url),model.bytes);console.log(model.triangles+' triangles');
