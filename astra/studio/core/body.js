import {handDetails,handSpan,frame,skeleton,sides,shift,mix,length} from './frame.js';
import {ellipsoidVolume,taperedCapsule,generateAppendage} from '../appendages.js';
import {generateHead} from '../head.js';
import {fuseLocalVolumes} from '../volume-fusion.js';
import {attachExtremities,createAssemblyDetails} from '../assembly.js';
import {balance} from './balance.js';
import {applySculpt} from './sculpt.js';
import {styleFor,sectionNorm,shapedLimb,stylizedFace} from './style.js';
export * as stylized from './style.js';
export {normalizeSculpt,applySculpt} from './sculpt.js';
export * from './frame.js';

// Local transverse axes and an off-centre belly. Negative bias fills the origin.
// The field is an implicit function, not an exact signed distance.
function belly(name,a,b,r,s,bias,planes=0){
  const c=mix(a,b,.5),len=length(a,b),D=b.map((x,i)=>(x-a[i])/len);
  const h=Math.hypot(D[0],D[1]);
  const U=h>1e-6?[D[1]/h,-D[0]/h,0]:[1,0,0];
  const V=[-D[2]*U[1],D[2]*U[0],D[0]*U[1]-D[1]*U[0]];
  const k=Math.min(r,s),half=len*.5+k*.24,pad=Math.max(r,s)*1.6;
  return {name,min:a.map((x,i)=>Math.min(x,b[i])-pad),max:a.map((x,i)=>Math.max(x,b[i])+pad),
    distance(x,y,z){
      x-=c[0];y-=c[1];z-=c[2];
      const u=(x*U[0]+y*U[1])/r,v=(x*V[0]+y*V[1]+z*V[2])/s,t=(x*D[0]+y*D[1]+z*D[2])/half;
      const scale=1+bias*Math.max(-1,Math.min(1,t));
      return k*(sectionNorm(u,v,t,scale,planes)-1);
    }};
}

export function buildLayers(f){
  const {p,H,cfg,m,anchors:a}=f,base=[],muscles=[],anatomy=[];
  const style=styleFor(cfg),def=style.definition,land=style.landmarks;
  const oval=(n,c,x,y,z)=>base.push(ellipsoidVolume(c,[x*H,y*H,z*H],n));
  const beam=(n,a,b,x,y)=>base.push(taperedCapsule(a,b,x*H,y*H,n));
  const bulk=Math.sqrt(p.mass),rib=p.shoulder*.373*cfg.posture.ribWidth*bulk;
  const depth=p.chestDepth*.5*bulk,hip=p.pelvis*.48*bulk,waist=p.waist*.49*bulk;
  const {pelvis:P,waist:W,chest:C,cervical:T,neck:N}=a;
  const core=1-.12*def;
  const limbCore=(n,a,b,x,y,z)=>base.push(style.taper?shapedLimb(n,a,b,x*H,y*H,style.taper,z):taperedCapsule(a,b,x*H,y*H,n));
  const offset=(q,y,z)=>shift(q,0,y*H,z*H);
  base.push(belly('pelvic_bowl',offset(P,-.045,0),mix(P,W,.69),hip*H,.058*bulk*H,.12,style.planes*.65));
  base.push(belly('abdomen',P,C,waist*H,.051*bulk*H*core,-.04,style.planes*.35));
  base.push(belly('thorax',mix(W,C,.08),mix(T,N,.38),rib*H*core,H*depth*core,.1,style.planes*.6));
  beam('cervical',T,offset(N,.021,.002),.034*p.neck,.026*p.neck);
  if(m.hump)oval('hump',offset(mix(C,T,.68),0,-.045*m.hump),.058,.083,depth+.015*m.hump);
  if(m.growths)for(let i=0;i<5;i++){
    const q=mix(C,T,i*.22),g=m.growths*(1-i*.11);
    beam('dorsal_'+i,offset(q,0,-depth*.55),offset(q,.048*g,-depth-.044*m.hump-.055*g),.011,.003);
  }
  for(const [side,sign] of sides){
    const tag=side+'_',at=(q,x=0,y=0,z=0)=>shift(q,x*H*sign,y*H,z*H);
    const sh=a[tag+'shoulder'],el=a[tag+'elbow'],wr=a[tag+'wrist'];
    const hp=a[tag+'hip'],kn=a[tag+'knee'],an=a[tag+'ankle'];
    const arm=p.armBulk*(1+m.asymmetry*sign),leg=p.legBulk;
    const limb=(u,v,k)=>(t,x=0,z=0)=>at(mix(u,v,t),x*k,0,z*k);
    const upper=limb(sh,el,arm),fore=limb(el,wr,arm),thigh=limb(hp,kn,leg),shin=limb(kn,an,leg);
    beam(tag+'collar',mix(C,T,.69),sh,.045*bulk,.029*arm);
    limbCore(tag+'upper',sh,el,.027*arm*core,.019*arm,.22);
    limbCore(tag+'lower',el,wr,.023*arm*core,.014*arm,.12);
    oval(tag+'olecranon',fore(0,0,-.008),.021*arm,.022*arm,.018*arm);
    oval(tag+'wrist',wr,.017*p.hand*(1-.24*land),.015*p.hand*(1-.25*land),.013*p.hand);
    limbCore(tag+'thigh',hp,kn,.041*leg*core,.026*leg,.18);
    limbCore(tag+'shin',kn,an,.025*leg*core,.016*leg,.20);
    oval(tag+'patella',shin(.01,0,.022),.018*leg,.021*leg,.012*leg);
    oval(tag+'malleolus',an,.021*p.foot*(1-.14*land),.021*p.foot*(1-.14*land),.018*p.foot);
    if(land){
      // Small continuous ridges over actual bony/attachment landmarks.
      const ridge=(n,u,v,x,z)=>{const s=belly(tag+n,u,v,x*H,z*H,0,style.planes*.4);s.blend=.005*H;base.push(s);};
      ridge('clavicle_relief',at(a[tag+'clavicle'],.004,0,.002),at(sh,-.012,-.003,.018),.007*land,.008*land);
      ridge('tibia_relief',shin(.09,0,.022),shin(.83,0,.014),.007*leg*land,.007*leg*land);
      ridge('forearm_relief',fore(.15,.012,.014),fore(.83,.006,.010),.006*arm*land,.006*arm*land);
    }
    if(cfg.stage==='volume')continue;
    function add(group,origin,insertion,x,z,bias=0,local=bulk){
      const size=cfg.muscles[group]*local;
      if(!size)return;
      const width=cfg.breadth[group];
      bias+=cfg.bias[group];
      const radii=[H*x*size*width,H*z*size/width],name=tag+group+'_'+muscles.length;
      const shape=belly(name,origin,insertion,...radii,bias,style.planes);
      shape.blend=Math.min(.007*H*(1-.42*def),...radii); shape.group=group;
      muscles.push({name,side,group,origin,insertion,radii,bias});anatomy.push(shape);
    }
    const blade=a[tag+'scapula'];
    add('trapezius',at(N,.009,.006,-.02),at(sh,-.006,.002,-.009),.018,.02,-.2);
    add('trapezius',at(blade,-.002,.027,.014),at(mix(W,C,.43),.009,0,-depth*.65),.027,.018,-.22);
    add('neck',at(N,.018,.02,0),at(a.sternum,.009,.008,-.009),.009,.009,0,p.neck);
    add('latissimus',at(sh,-.014,-.029,-.021),at(W,.025,-.03,-.028),.032,.023,-.34);
    const stern=at(C,.006,.003,depth*1.03);
    add('pectoral',stern,at(sh,-.008,-.022,.032),.041,.026,-.32);
    add('pectoral',at(a.sternum,.007,.003,.008),at(sh,-.01,-.011,.027),.018,.015,-.26);
    for(let i=0;i<4;i++){
      const q=mix(C,P,.169+.17*i),z=(depth*(.83-i*.23)+.052*bulk*(.175+i*.23));
      add('rectus',at(q,.015,.017,z),at(q,.014,-.017,z),.014,.0105,0);
    }
    add('oblique',at(C,rib*.78,-.014,depth*.29),at(P,hip*.53,.041,.039),.019,.023,.12);
    for(let i=0;i<3;i++)add('serratus',at(C,rib*.92,.031-i*.018,.015),at(C,rib*.57,-.009-i*.018,depth*.85),.009,.009);
    add('deltoid',at(sh,-.013,.026,-.002),upper(.34,.023),.031,.037,-.26,arm);
    add('biceps',upper(.11,0,.011),upper(.93,-.003,.018),.021,.022,.16,arm);
    add('triceps',upper(.03,-.004,-.014),upper(.94,0,-.016),.025,.022,-.14,arm);
    add('forearm',upper(.87,.014,.003),fore(.83,.009,.004),.015,.022,-.36,arm);
    add('forearm',fore(.02,-.012,.003),fore(.8,-.006,.009),.015,.02,-.32,arm);
    add('gluteus',at(P,hip*.42,.056,-.031),thigh(.23,.002,-.031),.041,.034,.11,leg);
    add('quadriceps',thigh(.03,0,.024),thigh(.95,0,.025),.024,.028,-.12,leg);
    add('quadriceps',thigh(.09,.024,.002),thigh(.92,.018,.014),.025,.031,-.12,leg);
    add('quadriceps',thigh(.39,-.017,.015),thigh(.99,-.021,.015),.019,.024,.28,leg);
    add('hamstrings',thigh(.08,0,-.024),thigh(.97,.008,-.017),.033,.022,-.1,leg);
    add('calf',shin(.055,-.008,-.014),shin(.73,-.006,-.017),.022,.027,-.34,leg);
    add('calf',shin(.05,.011,-.011),shin(.62,.008,-.016),.02,.024,-.22,leg);
    add('calf',shin(.08,.013,.008),shin(.89,.008,.01),.016,.016,-.32,leg);
  }
  return {volumes:[...base,...anatomy],muscles,anatomy};
}

// Bound the working set to one generation per extremity. Only local meshes
// are retained, never the transformed geometry sent to the viewer.
export function createGenerator(){
  const cache=new Map();
  function use(id,key,build){
    if(cache.get(id)?.key!==key)cache.set(id,{key,value:build()});
    return cache.get(id).value;
  }
  return function generate(input){
    const f=frame(input),{cfg,anchors,bones,guides,p,H,m}=f;
    const meta={recipe:cfg,bones,guides,anchors,units:'metres'};
    if(cfg.stage==='skeleton')return {...meta,segments:skeleton(f),muscles:[],warnings:[]};
    const {volumes,muscles}=buildLayers(f);
    const style=styleFor(cfg);
    const body=fuseLocalVolumes(volumes,{resolution:cfg.resolution,blend:H*.015*(1-.24*style.definition)});
    body.name='body_core';
    const d=createAssemblyDetails(),height=anchors.neck[1]+H*p.headRatio;
    d.head.parameters.jawWidth=d.head.parameters.chin=1+m.jaw;
    d.head.parameters=stylizedFace(d.head.parameters,style,cfg.stage==='mutant');
    if(cfg.face?.enabled&&['anatomy','mutant'].includes(cfg.stage))d.head.face=cfg.face;
    if(cfg.fit?.enabled&&['anatomy','mutant'].includes(cfg.stage))d.head.fit=cfg.fit;
    d.hand=handDetails(m);
    const options={handSpan,claw:m.claws,hands:{},feet:{},
      head:use('head',JSON.stringify([d.head.parameters,style.faceStyle,d.head.face,d.head.fit]),()=>generateHead(d.head,style.faceStyle))};
    for(const [side] of sides){
      options.hands[side]=use(side+'h',[m.claws,m.fingers].join(),()=>generateAppendage({...d.hand,side},m.claws));
      options.feet[side]=use(side+'f',0,()=>generateAppendage({...d.foot,side:side==='L'?'R':'L'}));
    }
    let model=attachExtremities({...p,height,hand:p.hand*H/height,foot:p.foot*H/height},{resolution:cfg.resolution},d,anchors,[body],options);
    if(cfg.stage==='anatomy'||cfg.stage==='mutant')model=applySculpt(model,cfg.sculpt??[],bones);
    const support=balance(model.segments),warnings=[];
    for(const v of model.audits)if(v.components!==1||v.boundary||v.degenerate||v.orientationErrors||v.nonManifold||v.volume<=0)warnings.push('Проверить поверхность '+v.name);
    if(p.pelvis*.588 < .084*p.legBulk)warnings.push('Проверьте внутренний контур бёдер');
    if(support.margin<0)warnings.push('Проекция центра вне площади опоры');
    if(model.bounds.min[1]<-.001)warnings.push('Пересечение пола');
    for(const [side] of sides){
      const k=side+'_';
      const hand=anchors[k+'index_3'];
      if(Math.abs(hand[0])<H*(p.pelvis*.294+.069*p.legBulk)&&Math.abs(hand[2])<.063*H)
        warnings.push('Проверьте зазор пальцев и бедра '+side);
      if(Math.abs(anchors[k+'elbow'][0])<H*(p.waist*.5+.026*p.armBulk))warnings.push('Проверьте зазор руки и талии '+side);
    }
    return {...meta,...model,muscles,support,warnings};
  };
}
export const generate=createGenerator();
