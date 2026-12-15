// Procedural mesh generator, independent of the existing game character library.
// Each named segment is a closed surface; the assembly is NOT a fused watertight skin.
import {normalizeRecipe} from './recipe.js';
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/Math.hypot(...a));
const lerp=(a,b,t)=>add(a,mul(sub(b,a),t));
export function sweep(name,start,end,profile,sides=32){
 if(!Number.isInteger(sides)||sides<8||sides>64||!Array.isArray(profile)||profile.length<2||Math.hypot(...sub(end,start))<.00001)throw Error('Некорректный профиль');
 const axis=unit(sub(end,start)),ref=Math.abs(axis[0])<.9?[1,0,0]:[0,0,1],ex=unit(sub(ref,mul(axis,dot(ref,axis)))),ez=cross(ex,axis);
 const positions=[],indices=[],uv=[];
 let last=-1;
 for(const [t,rx,rz,offset=0] of profile){
  if(![t,rx,rz,offset].every(Number.isFinite)||t<0||t>1||t<=last||rx<=0||rz<=0)throw Error('Некорректное сечение');
  last=t;const c=add(lerp(start,end,t),mul(ez,offset));
  for(let i=0;i<sides;i++){const a=i/sides*Math.PI*2;positions.push(...add(c,add(mul(ex,rx*Math.cos(a)),mul(ez,rz*Math.sin(a)))));uv.push(i/sides,t);}
 }
 for(let j=0;j<profile.length-1;j++)for(let i=0;i<sides;i++){const a=j*sides+i,b=j*sides+(i+1)%sides,c=a+sides,d=b+sides;indices.push(a,c,b,b,c,d);}
 const lastRing=(profile.length-1)*sides;
 for(const [row,forward] of [[0,true],[profile.length-1,false]]){
  const [t,,,offset=0]=profile[row],center=positions.length/3;positions.push(...add(lerp(start,end,t),mul(ez,offset)));uv.push(.5,t);
  const k=forward?0:lastRing;
  for(let i=0;i<sides;i++){const a=k+i,b=k+(i+1)%sides;indices.push(center,...(forward?[a,b]:[b,a]));}
 }
 return {name,positions,indices,uv};
}
export function generateAnatomy(recipe,sides=32){
 const p=normalizeRecipe(recipe).anatomy,H=p.height,M=p.mass;
 const hip=H*p.legRatio,headH=H*p.headRatio,headBase=H-headH,shoulder=headBase-H*.064;
 const shoulderX=H*p.shoulder*.5,hipX=H*p.pelvis*.27,ankleY=H*.045*p.foot;
 const waistY=hip+(shoulder-hip)*.28,chestY=hip+(shoulder-hip)*.75;
 const segments=[],anchors={};
 const mesh=(name,a,b,rows)=>segments.push(sweep(name,a,b,rows,sides));
 // Torso is a parameterized profile rather than a scaled prefab.
 mesh('torso',[0,hip-H*.035,0],[0,shoulder+H*.025,0],[
 [0,H*p.pelvis*.40*M,H*.061*M,-H*.008],[.16,H*p.pelvis*.52*M,H*.071*M,-H*.008],
 [.35,H*p.waist*.50*M,H*.057*M],[.55,H*p.waist*.57*M,H*p.chestDepth*.39*M],
 [.76,H*p.shoulder*.43*M,H*p.chestDepth*.50*M,H*.006],[.90,H*p.shoulder*.47*M,H*p.chestDepth*.46*M],
 [1,H*p.shoulder*.30*M,H*.052*M]]);
 const neckR=H*.032*p.neck;
 mesh('neck',[0,shoulder,0],[0,headBase+headH*.17,0],[[0,neckR*1.35,neckR*1.13],[.45,neckR,neckR*.9],[1,neckR*.9,neckR*.85]]);
 mesh('head',[0,headBase,0],[0,H,0],[[0,headH*.16,headH*.14,headH*.08],[.14,headH*.26,headH*.24,headH*.06],[.35,headH*.31,headH*.31,headH*.015],[.60,headH*.36,headH*.37,-headH*.035],[.82,headH*.30,headH*.30,-headH*.035],[.96,headH*.14,headH*.14,-headH*.025],[1,headH*.025,headH*.025,-headH*.025]]);
 anchors.pelvis=[0,hip,0];anchors.waist=[0,waistY,0];anchors.chest=[0,chestY,0];anchors.neck=[0,headBase,0];
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R',A=H*p.armRatio,spread=p.armSpread,upper=A*.53,lower=A*.47;
  const sh=[sign*shoulderX,shoulder,0],el=[sign*(shoulderX+upper*spread),shoulder-upper*Math.sqrt(1-spread**2),0],wr=[sign*(Math.abs(el[0])+lower*spread),el[1]-lower*Math.sqrt(1-spread**2),H*.006];
  const ar=H*.036*p.armBulk,fr=H*.027*p.armBulk;
  mesh(side+'_upper_arm',add(el,[0,-H*.012,0]),sh,[[0,ar*.66,ar*.70],[.25,ar*.89,ar*.91],[.62,ar,ar*.91],[.86,ar*1.08,ar],[1,ar*.63,ar*.63]]);
  mesh(side+'_forearm',wr,add(el,[0,H*.012,0]),[[0,fr*.61,fr*.64],[.27,fr*.78,fr*.72],[.66,fr*1.05,fr*.94],[1,fr*.87,fr*.87]]);
  const handL=H*.103*p.hand,handW=H*.027*p.hand;
  const fingertips=add(wr,[sign*handL*spread,-handL*Math.sqrt(1-spread**2),0]);
  mesh(side+'_hand',fingertips,add(wr,[0,H*.009,0]),[[0,handW*.40,handW*.29],[.22,handW*.63,handW*.36],[.48,handW,handW*.43],[.72,handW*.95,handW*.50],[1,handW*.52,handW*.43]]);
  const hp=[sign*hipX,hip,0],kn=[sign*(H*p.stance*.5+hipX)*.5,ankleY+(hip-ankleY)*.50,H*.018],an=[sign*H*p.stance*.5,ankleY,0];
  const tr=H*.055*p.legBulk,sr=H*.033*p.legBulk;
  mesh(side+'_thigh',add(kn,[0,-H*.016,0]),add(hp,[0,H*.035,0]),[[0,tr*.58,tr*.65],[.25,tr*.78,tr*.78],[.55,tr,tr*.97],[.82,tr*1.05,tr*1.04],[1,tr*.82,tr*.83]]);
  mesh(side+'_shin',an,add(kn,[0,H*.016,0]),[[0,sr*.57,sr*.58],[.25,sr*.73,sr*.72],[.58,sr*1.06,sr*1.12,-H*.007],[.83,sr*.91,sr*.88],[1,sr*.9,sr*.85]]);
  const fw=H*.032*p.foot,fl=H*.135*p.foot;
  mesh(side+'_foot',[an[0],H*.027,-fl*.25],[an[0],H*.027,fl*.75],[[0,fw*.58,H*.023],[.18,fw*.86,H*.027],[.48,fw,H*.023],[.79,fw*1.07,H*.017],[1,fw*.62,H*.010]]);
  Object.assign(anchors,{[side+'_shoulder']:sh,[side+'_elbow']:el,[side+'_wrist']:wr,[side+'_hip']:hp,[side+'_knee']:kn,[side+'_ankle']:an});
 }
 return {segments,anchors,units:'metres',topology:'closed-segments',rigged:false};
}
export function toOBJ(model){
 let o='# Astra Studio procedural anatomy; closed independent segments\n',offset=1;
 for(const s of model.segments){o+='o '+s.name+'\n';for(let i=0;i<s.positions.length;i+=3)o+='v '+s.positions.slice(i,i+3).map(v=>v.toFixed(7)).join(' ')+'\n';for(let i=0;i<s.indices.length;i+=3)o+='f '+s.indices.slice(i,i+3).map(v=>v+offset).join(' ')+'\n';offset+=s.positions.length/3;}return o;
}
