import {buildAppendageVolumes,createDigitRecipe} from '../appendages.js';
import {handTransform} from '../assembly.js';
import {createRecipe, normalizeRecipe, PARAMS} from '../recipe.js';
import {sweep} from '../anatomy.js';
import {normalizeSculpt} from './sculpt.js';
import {styleRanges} from './style.js';
import {FACE_RANGES,normalizeFace} from '../cranioface.js';
import {normalizeFit} from '../head-fit.js';

export const stages=['skeleton','volume','anatomy','mutant'];
export const posture={
  upperArm:[.48,.57,.53], femur:[.46,.55,.49], clavicleLift:[-.018,.018,0],
  thoracicBend:[-.018,.038,.009], lean:[-.045,.065,0], kneeForward:[.005,.046,.017],
  elbowFlex:[0,.48,.16], ribWidth:[.86,1.14,1], pelvicTilt:[-.025,.025,0]
};
export const muscleNames=['pectoral','deltoid','trapezius','latissimus','rectus','oblique','gluteus',
  'quadriceps','hamstrings','calf','forearm','biceps','triceps','serratus','neck'];
const muscles=Object.fromEntries(muscleNames.map(k=>[k,[0,1.35,1]]));
const bias=Object.fromEntries(muscleNames.map(k=>[k,[-.27,.27,0]]));
const breadth=Object.fromEntries(muscleNames.map(k=>[k,[.72,1.35,1]]));
export const mutations={arms:[0,.42,.23],legs:[0,.24,.055],spine:[0,.16,.09],fingers:[0,.25,.2],
  claws:[0,1,.75],jaw:[0,.3,.23],growths:[0,1,.7],hump:[0,1,.73],asymmetry:[-.24,.24,.12]};
export const ranges={anatomy:PARAMS,posture,muscles,mutations,bias,breadth,style:styleRanges};
export function recipe(input={}){
  if(!input || Array.isArray(input)||typeof input!=='object'||
    (input.schema!==undefined&&input.schema!=='neo.anatomy.v1'))throw Error('Нужен проект neo.anatomy.v1');
  for(const key of Object.keys(input))if(!['schema','stage','resolution','sculpt','face','fit',...Object.keys(ranges)].includes(key))throw Error('Неизвестный параметр '+key);
  const out={schema:'neo.anatomy.v1',stage:input.stage??'anatomy',resolution:input.resolution??116};
  if(!stages.includes(out.stage)||![88,116,156,196].includes(out.resolution))throw Error('Недопустимый этап или разрешение');
  for(const [group,fields] of Object.entries(ranges)){
    const row=Object.hasOwn(input,group)?input[group]:{};
    if(!row||Array.isArray(row)||typeof row!=='object')throw Error(group);
    for(const k of Object.keys(row))if(!Object.hasOwn(fields,k))throw Error(group+'.'+k);
    out[group]={};
    for(const [k,[lo,hi,def]] of Object.entries(fields)){
      const v=Object.hasOwn(row,k)?row[k]:def;
      if(!Number.isFinite(v)||v<lo||v>hi)throw Error(group+'.'+k+' вне диапазона');
      out[group][k]=v;
    }
  }
  out.anatomy=normalizeRecipe({...createRecipe(),anatomy:out.anatomy}).anatomy;
  if(input.sculpt!==undefined)out.sculpt=normalizeSculpt(input.sculpt);
  if(input.face!==undefined)out.face=normalizeFace(input.face);
  if(input.fit!==undefined)out.fit=normalizeFit(input.fit);
  return out;
}
export const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export const shift=(a,x=0,y=0,z=0)=>[a[0]+x,a[1]+y,a[2]+z];
export const sides=[['L',-1],['R',1]];
export const length=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
export function handDetails(m,side='R'){
  const r=createDigitRecipe('hand',side);
  r.resolution=84;
  r.parameters.digitLength=1+m.fingers;
  r.parameters.curl=.1+.34*m.claws;
  return r;
}
export const handSpan=.167;
export function frame(input){
  const cfg=recipe(input),p=cfg.anatomy,s=cfg.posture,H=p.height;
  const m=cfg.stage==='mutant'?cfg.mutations:Object.fromEntries(Object.keys(mutations).map(k=>[k,0]));
  const anchors={},bones=[],guides=[];
  function joint(name,parent,q){
    if(anchors[name]||(parent&&!anchors[parent])||!q.every(Number.isFinite))throw Error('Invalid joint '+name);
    anchors[name]=q;bones.push({name,parent,point:q});return q;
  }
  const leg=H*p.legRatio*(1+m.legs),ankle=H*.045*p.foot;
  const torso=H*(1-p.headRatio-p.legRatio),bend=m.spine+s.lean;
  const pelvis=joint('pelvis',null,[0,leg,-H*(.007+s.pelvicTilt)]);
  const spine=(t,z)=>[0,leg+torso*t-H*m.spine*t*t*.39,pelvis[2]+H*(z+bend*t*t)];
  joint('waist','pelvis',spine(.29,.012+s.pelvicTilt*.55));
  const chest=joint('chest','waist',spine(.62,-s.thoracicBend));
  const cervical=joint('cervical','chest',spine(.87,-s.thoracicBend*.4));
  const neck=joint('neck','cervical',spine(1,.011));
  joint('head','neck',shift(neck,0,H*p.headRatio*.37,.009*H));
  joint('jaw','head',shift(neck,0,.03*H,.033*H));
  const sternum=shift(mix(chest,cervical,.7),0,-.006*H,H*p.chestDepth*.41);
  anchors.sternum=sternum;
  for(const [side,sign] of sides){
    const tag=side+'_',bias=sign*m.asymmetry;
    const hip=joint(tag+'hip','pelvis',shift(pelvis,sign*H*p.pelvis*.294,0,H*.007));
    const footX=sign*H*p.stance*.5;
    const knee=joint(tag+'knee',tag+'hip',[(hip[0]+footX)*.5,leg-(leg-ankle)*s.femur,H*s.kneeForward]);
    const an=joint(tag+'ankle',tag+'knee',[footX,ankle,0]);
    joint(tag+'ball',tag+'ankle',shift(an,0,-.026*H*p.foot,.087*H*p.foot));
    const clavicle=joint(tag+'clavicle','cervical',shift(sternum,sign*.011*H,.011*H,0));
    const sh=joint(tag+'shoulder',tag+'clavicle',shift(cervical,sign*p.shoulder*.413*H,
      H*(s.clavicleLift-.012+bias*.104),H*(.007+m.spine*.15)));
    anchors[tag+'scapula']=shift(mix(chest,sh,.54),0,-.011*H,-p.chestDepth*H*.386);
    const arm=H*p.armRatio*(1+m.arms+bias*.56),u=arm*s.upperArm,l=arm-u;
    const spread=p.armSpread,down=Math.sqrt(1-spread**2);
    const elbow=joint(tag+'elbow',tag+'shoulder',shift(sh,sign*u*spread,-u*down*Math.cos(.09),-u*down*Math.sin(.09)));
    const wrist=joint(tag+'wrist',tag+'elbow',shift(elbow,sign*l*spread,-l*down*Math.cos(s.elbowFlex),l*down*Math.sin(s.elbowFlex)));
    joint(tag+'palm',tag+'wrist',mix(elbow,wrist,1+.044*H*p.hand/l));
    const hand=buildAppendageVolumes(handDetails(m,side));
    const project=handTransform(wrist,elbow,H*.103*p.hand/handSpan,hand.anchors.attachment);
    for(const {name,points} of hand.digits){
      let parent=tag+'palm';
      for(const [i,q] of points.entries()){
        const key=tag+name+'_'+i;
        joint(key,parent,project(q));parent=key;
      }
    }
    guides.push({side,arm,upper:length(sh,elbow),lower:length(elbow,wrist),thigh:length(hip,knee),shin:length(knee,an),
      collar:length(clavicle,sh)});
  }
  return {cfg,p,m,H,anchors,bones,guides,joint};
}

// The landmarks driving the sockets, rib arcs and femoral necks are the same
// points used by the volumetric model. Cross sections remain in metres.
export function skeleton(f){
  const {anchors:a,H,p}=f,segments=[];
  const shaft=(name,start,end,r,shape=[[0,1.3],[.08,1.45],[.24,.93],[.68,.78],[.91,1.31],[1,1.15]])=>{
    segments.push(sweep(name,start,end,shape.map(([t,x,z=x])=>[t,r*x,r*z]),12));
  };
  const arc=(name,pts,r)=>pts.slice(1).forEach((b,i)=>shaft(name+i,mix(pts[i],b,-.045),mix(pts[i],b,1.045),r,[[0,1],[1,.93]]));
  const points=[a.pelvis,a.waist,a.chest,a.cervical,a.neck];
  for(let i=0;i<4;i++)for(let j=0;j<5;j++){
    const c=mix(points[i],points[i+1],j/5),d=mix(points[i],points[i+1],(j+.94)/5);
    shaft('spine_'+i+'_'+j,shift(c,0,0,-.023*H),shift(d,0,0,-.023*H),H*(.016-.001*i),[[0,1],[.5,.87],[1,1]]);
  }
  shaft('sternum',shift(a.sternum,0,-.105*H,0),a.sternum,H*.012);
  shaft('mandible',shift(a.neck,0,.011*H,.018*H),a.jaw,.017*H,[[0,.54,.42],[.34,1,.58],[.9,1,.53],[1,.55,.3]]);
  shaft('occipital',shift(a.neck,0,-.013*H,-.023*H),a.head,.012*H);
  shaft('skull',a.neck,shift(a.neck,0,H*p.headRatio,0),H*p.headRatio,[[0,.13,.14],[.2,.23,.26],[.43,.29,.35],[.68,.34,.39],[.86,.28,.31],[1,.06,.08]]);
  for(const [side,sign] of sides){
    const k=side+'_',at=(q,x,y,z)=>shift(q,H*x*sign,H*y,H*z);
    const hp=a[k+'hip'],kn=a[k+'knee'],an=a[k+'ankle'],sh=a[k+'shoulder'],el=a[k+'elbow'],wr=a[k+'wrist'];
    shaft(k+'ilium',hp,at(hp,p.pelvis*.074,.072,-.02),H*p.pelvis*.205,[[0,.4,.5],[.45,.59,.9],[.85,.94,1.2],[1,.57,.85]]);
    arc(k+'pelvic_ring',[hp,at(a.pelvis,.028,-.033,.016),at(a.pelvis,0,-.015,.034),at(hp,0,0,.01)],H*.009);
    shaft(k+'sacrum',a.pelvis,at(hp,0,.03,-.016),H*.019);
    for(let i=0;i<10;i++){
      const u=i/9,c=mix(a.cervical,a.waist,.09+.73*u),width=p.shoulder*(.222+.135*Math.sin(u*2.9))*f.cfg.posture.ribWidth;
      const path=Array.from({length:10},(_,j)=>{
        const t=Math.PI*j/9*(i>7?.69:.96);
        return at(c,.008+width*Math.sin(t),-.019*j/9,-p.chestDepth*.404*Math.cos(t));
      });
      path[0]=shift(c,0,0,-.023*H);
      if(i<7)path.push(at(a.sternum,0,-.015*i,0));
      arc(k+'rib'+i+'_',path,.0032*H);
    }
    arc(k+'clavicle',[a[k+'clavicle'],at(mix(a[k+'clavicle'],sh,.6),0,.007,.004),sh],.006*H);
    const blade=a[k+'scapula'];
    shaft(k+'scapula',at(blade,-.01,-.046,0),at(blade,.007,.026,0),H*.032,[[0,.12,.08],[.68,.92,.16],[1,.82,.16]]);
    shaft(k+'acromion',blade,sh,.007*H);
    shaft(k+'socket',at(sh,0,-.015,0),at(sh,0,.014,0),.014*H,[[0,.28],[.28,.92],[.54,1],[.8,.81],[1,.22]]);
    shaft(k+'humerus',sh,el,.0105*H);
    for(const n of [-1,1]){
      shaft(k+(n>0?'radius':'ulna'),at(el,n*.009,0,0),at(wr,n*.01,0,0),H*.006);
      shaft(k+(n>0?'fibula':'tibia'),at(kn,n*.009,0,0),at(an,n*.009,0,0),H*(n>0?.006:.012));
    }
    const tro=at(hp,.016,-.025,-.006);
    shaft(k+'femoral_neck',hp,tro,.013*H);shaft(k+'femur',tro,kn,H*.015);
    shaft(k+'patella',at(kn,0,-.014,.016),at(kn,0,.011,.017),H*.013,[[0,.28,.25],[.5,1,.53],[.85,.89,.41],[1,.32,.28]]);
    shaft(k+'ankle_joint',at(an,0,-.031*p.foot,0),an,.012*H*p.foot);
    const ball=a[k+'ball'];
    shaft(k+'heel',at(an,0,-.030*p.foot,-.016*p.foot),ball,.0102*H*p.foot);
    shaft(k+'carpal',at(wr,-.012,0,0),at(wr,.012,0,0),.008*H);
    for(const name of ['thumb','index','middle','ring','little']){
      let start=wr;
      for(let j=0;j<(name==='thumb'?3:4);j++){
        const end=a[k+name+'_'+j];
        shaft(k+name+j,start,end,H*(.0038-j*.00052));
        start=end;
      }
    }
    for(let i=-2;i<=2;i++){
      shaft(k+'metatarsal'+i,an,at(ball,i*.01*p.foot,-.011*p.foot,.03*p.foot),H*.004*p.foot);
    }
  }
  return segments;
}
