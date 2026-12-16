// A3 reusable appendage authoring. Local metric frames: hand +Y distal, +Z palm;
// foot +Z distal, +Y dorsal. Side mirrors X. No imported character geometry.
import {fuseVolumes,auditSurface} from './volume-fusion.js';
export const DIGIT_PARAMS=Object.freeze({
 length:[.75,1.3,1],width:[.8,1.25,1],thickness:[.8,1.2,1],
 digitLength:[.75,1.25,1],digitThickness:[.82,1.12,1],
 spread:[0,1,.35],curl:[0,1,.08],thumb:[0,1,.5]
});
export const DIGIT_LABELS={length:'Длина',width:'Ширина',thickness:'Толщина',digitLength:'Длина пальцев',digitThickness:'Толщина пальцев',spread:'Разведение пальцев',curl:'Сгибание пальцев',thumb:'Отведение большого пальца'};
export function createDigitRecipe(kind='hand',side='R'){
 return normalizeDigitRecipe({schema:'astra.studio.appendage',version:1,kind,side,scale:1,resolution:112,parameters:Object.fromEntries(Object.entries(DIGIT_PARAMS).map(([k,v])=>[k,v[2]]))});
}
export function normalizeDigitRecipe(r){
 if(r?.schema!=='astra.studio.appendage'||r.version!==1||!['hand','foot'].includes(r.kind)||!['L','R'].includes(r.side)||![84,112,144].includes(r.resolution)||!Number.isFinite(r.scale)||r.scale<.6||r.scale>1.5)throw Error('Invalid appendage recipe');
 const parameters=Object.fromEntries(Object.entries(DIGIT_PARAMS).map(([k,[lo,hi]])=>{const v=r.parameters?.[k];if(!Number.isFinite(v)||v<lo||v>hi)throw Error('Invalid parameter '+k);return [k,v];}));
 return {schema:r.schema,version:1,kind:r.kind,side:r.side,scale:r.scale,resolution:r.resolution,parameters};
}
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function taperedCapsule(a,b,r0,r1,name){
 if(![...a,...b,r0,r1].every(Number.isFinite)||r0<=0||r1<=0)throw Error('Invalid capsule');
 const d=sub(b,a),dd=dot(d,d);if(dd<1e-12)throw Error('Zero length capsule');
 const r=Math.max(r0,r1);
 return {name,min:a.map((x,i)=>Math.min(x,b[i])-r),max:a.map((x,i)=>Math.max(x,b[i])+r),distance(x,y,z){
  const p=[x,y,z],t=clamp(dot(sub(p,a),d)/dd,0,1),c=lerp(a,b,t);
  return Math.hypot(...sub(p,c))-(r0+(r1-r0)*t);
 }};
}
export function ellipsoidVolume(c,r,name){
 if(![...c,...r].every(Number.isFinite)||r.some(x=>x<=0))throw Error('Invalid ellipsoid');
 return {name,min:c.map((v,i)=>v-r[i]),max:c.map((v,i)=>v+r[i]),distance(x,y,z){return (Math.hypot((x-c[0])/r[0],(y-c[1])/r[1],(z-c[2])/r[2])-1)*Math.min(...r);}};
}
export function buildAppendageVolumes(input){
 const r=normalizeDigitRecipe(input),p=r.parameters,S=r.scale,sign=r.side==='R'?1:-1,volumes=[],anchors={},digits=[];
 const point=v=>[v[0]*S*sign,v[1]*S,v[2]*S];
 const ell=(name,c,r)=>volumes.push(ellipsoidVolume(point(c),r.map(v=>v*S),name));
 const capsule=(name,a,b,r0,r1)=>volumes.push(taperedCapsule(point(a),point(b),r0*S,r1*S,name));
 const anchor=(name,v)=>anchors[name]=point(v);
 const chain=(name,start,lengths,directions,radii)=>{
  let a=start;const points=[point(a)];anchor(name+'_base',a);
  for(let i=0;i<lengths.length;i++){
   const d=directions[i],norm=Math.hypot(...d),b=a.map((v,k)=>v+lengths[i]*d[k]/norm);
   capsule(name+'_'+i,a,b,radii[i],radii[i+1]);anchor(name+'_joint_'+(i+1),b);points.push(point(b));a=b;
  }
  digits.push({name,points});
 };
 if(r.kind==='hand'){
  const W=.042*p.width,L=.092*p.length,T=.014*p.thickness;
  ell('palm',[0,L*.50,0],[W,L*.57,T]);
  ell('wrist',[0,0,0],[W*.59,L*.20,T*.83]);
  anchor('attachment',[0,0,0]);
  const names=['index','middle','ring','little'],lengths=[.073,.081,.075,.059],x=[.70,.23,-.24,-.70],rad=[.0084,.0087,.0081,.0068];
  for(let i=0;i<4;i++){
   const l=lengths[i]*p.digitLength*p.length,rr=rad[i]*p.digitThickness;
   const start=[x[i]*W,L*(.90-.07*Math.abs(x[i])),0];
   const sx=x[i]*p.spread*.20,angles=[.12,.60,1.10].map(v=>v*p.curl);
   chain(names[i],start,[l*.45,l*.32,l*.23],angles.map(a=>[sx,Math.cos(a),Math.sin(a)]),[rr,rr*.91,rr*.77,rr*.63]);
  }
  const l=.059*p.digitLength*p.length,rr=.0102*p.digitThickness;
  chain('thumb',[W*.58,L*.34,T*.12],[l*.52,l*.48],[[.65+p.thumb*.68,.95-p.thumb*.28,.14+p.curl*.20],[.42+p.thumb*.38,.86,.18+p.curl*.65]],[rr,rr*.86,rr*.66]);
 }else{
  const W=.046*p.width,L=.184*p.length,T=.030*p.thickness;
  ell('heel',[0,T*.76,L*.13],[W*.66,T*.76,L*.22]);
  ell('midfoot',[0,T*.65,L*.45],[W*.79,T*.58,L*.40]);
  ell('forefoot',[0,T*.50,L*.82],[W,T*.50,L*.25]);
  ell('ankle',[0,T*1.35,L*.10],[W*.59,T*1.12,L*.20]);
  anchor('attachment',[0,T*1.8,L*.10]);
  const names=['hallux','second','third','fourth','little'],xs=[.69,.29,-.09,-.46,-.78],lengths=[.050,.052,.044,.036,.028],radii=[.0106,.0083,.0075,.0067,.0058];
  for(let i=0;i<5;i++){
   const len=lengths[i]*p.length*p.digitLength,rr=radii[i]*p.digitThickness;
   const sx=xs[i]*p.spread*.22+(i===0?p.thumb*.13:0),start=[W*xs[i],T*.43,L*(.95-.075*Math.abs(xs[i]))];
   const fractions=i===0?[.58,.42]:[.48,.30,.22],angles=fractions.map((_,j)=>p.curl*(.15+.34*j));
   chain(names[i],start,fractions.map(v=>v*len),angles.map(a=>[sx,-Math.sin(a)*.5,Math.cos(a)]),fractions.map((_,j)=>rr*(1-j*.12)).concat(rr*.67));
  }
 }
 return {recipe:r,volumes,anchors,digits,units:'metres'};
}
export function generateAppendage(input,claw=0){
 const v=buildAppendageVolumes(input);
 if(!Number.isFinite(claw)||claw<0||claw>1)throw Error('Invalid claw');
 if(claw>0)for(const {points,name} of v.digits){
  const tip=points.at(-1),prev=points.at(-2),len=Math.hypot(...sub(tip,prev));
  const mid=tip.map((x,i)=>x+(x-prev[i])*.019*claw/len);
  const end=mid.map((x,i)=>x+[0,.011,.018][i]*claw);
  v.volumes.push(taperedCapsule(tip,mid,.005,.0038,name+'_claw'),taperedCapsule(mid,end,.0038,.0016,name+'_point'));
  v.anchors[name+'_tip']=end;
 }
 const mesh=fuseVolumes(v.volumes,{resolution:v.recipe.resolution,blend:.0015*v.recipe.scale});
 mesh.name=v.recipe.side+'_'+v.recipe.kind;
 const audit=auditSurface(mesh);
 return {segments:[mesh],anchors:v.anchors,digits:v.digits,recipe:v.recipe,units:'metres',topology:'implicit-fused-appendage',rigged:false,audit};
}
