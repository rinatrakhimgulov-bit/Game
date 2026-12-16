// H4: original anatomical surface conform and semantic pose deltas.
// Inspired by the separation of identity, rig and expressions in MetaHuman.
// No MetaHuman assets, trained model, scan or facial animation data.
import {buildSkull} from './skull.js';
import {normalizeFace,loft} from './cranioface.js';
import {ellipsoidVolume} from './appendages.js';
import {unionVolumes,subtractVolumes} from './volume-csg.js';
import {auditSurface} from './volume-fusion.js';
export const FIT_RANGES={enabled:[0,1,0],thickness:[2,8,4],cheekPlane:[0,1,.55],noseForm:[.75,1.25,1],lipForm:[.75,1.25,1],eyeOpening:[.75,1.25,1]};
export const POSE_RANGES={browL:[-1,1,0],browR:[-1,1,0],cornerL:[-1,1,0],cornerR:[-1,1,0]};
export const FIT_LABELS={enabled:'Анатомический конформ H4',thickness:'Покров над костью, мм',cheekPlane:'Выраженность скул',noseForm:'Форма носа',lipForm:'Рельеф губ',eyeOpening:'Раскрытие глаз'};
export const POSE_LABELS={browL:'Левая бровь',browR:'Правая бровь',cornerL:'Левый угол рта',cornerR:'Правый угол рта'};
function normalize(input,ranges){if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid H4 profile');for(const k of Object.keys(input))if(!Object.hasOwn(ranges,k))throw Error('Unknown H4 control '+k);return Object.fromEntries(Object.entries(ranges).map(([k,[lo,hi,d]])=>{const v=input[k]??d;if(!Number.isFinite(v)||v<lo||v>hi||(k==='enabled'&&![0,1].includes(v)))throw Error('Invalid H4 control '+k);return [k,v];}));}
export const normalizeFit=(input={})=>normalize(input,FIT_RANGES);
export const normalizePose=(input={})=>normalize(input,POSE_RANGES);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const g=(x,y,cx,cy,rx,ry)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2));
// Find the exterior bone crossing on each selected transverse sampling line.
function boundary(v,seed,axis,sign,S){let p=seed.slice();for(let i=0;i<=100;i++){p[axis]=sign*S*(.15-.0015*i);if(v.distance(...p)<=0)return p[axis];}return null;}
export function buildFittedHead(r){
 const q=normalizeFace(r.face),f=normalizeFit(r.fit),p=r.parameters,S=r.scale,Y=p.height;
 const b=buildSkull({...r,skull:{...r.skull,jawOpen:0}}),pt=a=>[a[0]*S,a[1]*S*Y,a[2]*S];
 const W=p.craniumWidth,D=p.craniumDepth,J=p.jawWidth*q.jawAngle;
 const rows=[[-.020,.030,-.049,.021],[.005,.038,-.052,.035],[.023,.040*p.chin,-.057,.064*q.chinDepth],[.042,.052*J,-.069,.072*q.chinDepth],[.064,.057*J,-.080*D,.073*q.muzzle],[.087,.060*W,-.088*D,.071],[.110,.070*W*q.zygoma,-.094*D,.073],[.133,.067*W*q.temple,-.094*D,.068],[.153,.065*W*q.temple,-.092*D,.066*q.forehead],[.174,.065*W,-.092*D,.066*q.forehead],[.195,.060*W,-.082*D,.060*q.forehead],[.215,.046*W,-.070*D,.047],[.233,.030*W,-.047*D,.025],[.243,.016*W,-.032*D,.002],[.248,.001,-.017,-.015]];
 const guides=[];const margin=f.thickness*.001*S;
 for(const row of rows){const y=row[0];if(y<.022||y>.233)continue;const bone=y<.065?b.lower:b.upper,yy=y*S*Y,mid=(row[2]+row[3])*.5*S;
  const side=Math.max(...[-.035,0,.025].map(z=>boundary(bone,[0,yy,z*S],0,1,S)??0));
  const rear=boundary(bone,[0,yy,0],2,-1,S);
  const front=y>=.153||y<.065?boundary(bone,[0,yy,0],2,1,S):null;
  const old=row.slice();if(side>0)row[1]=Math.max(row[1],(side+margin)/S);if(rear!==null)row[2]=Math.min(row[2],(rear-margin)/S);if(front!==null)row[3]=Math.max(row[3],(front+margin)/S);
  guides.push({y,original:old.slice(1),fitted:row.slice(1),boneSide:side,boneRear:rear,boneFront:front});
 }
 const base=loft(rows.map(([y,w,back,front])=>[y*S*Y,w*S,back*S,front*S]),.32,'fitted_core');
 const nx=.035*p.eyeSpacing,ey=.139,ez=.050+(1-q.orbitalDepth)*.018,er=.012*p.eyeSize,mw=.028*p.mouthWidth;
 const mouthY=.063,mouthZ=.073*q.muzzle;
 // Continuous relief on the front plane. Avoid discrete spheres at brows,
 // cheeks and lips. Nose bridge, alae, philtrum and lip contours are continuous.
 function relief(x,y){const X=Math.abs(x),E=p.eyeSize,dx=X-nx;let z=0;
  z+=.0035*p.brow*q.browRidge*g(X,y,nx,.159,.027,.009);
  z-=.0028*g(X,y,nx,.139,.0175*E,.0125*E);
  z+=.0045*f.cheekPlane*q.zygoma*g(X,y,.044*W,.113,.025,.018);
  z-=.0055*f.cheekPlane*g(X,y,.050*W,.081,.017,.024);
  z+=.0105*p.noseProjection*q.bridge*f.noseForm*g(x,y,0,.124,.010*p.noseWidth,.025*p.noseLength);
  z+=.016*p.noseProjection*q.nasalTip*f.noseForm*g(x,y,0,.101,.013*p.noseWidth,.013);
  z+=.010*q.ala*f.noseForm*g(X,y,.011*p.noseWidth,.094,.008*p.noseWidth,.008);
  z-=.0028*g(x,y,0,.081,.005,.009);
  const u=clamp(X/mw,0,1),lipEnvelope=Math.exp(-((X/(mw*.82))**4));
  const seam=mouthY+.0016*u*u;
  const cupid=.0019*Math.exp(-(((X-.008)/.005)**2));
  z+=lipEnvelope*.0040*p.lipVolume*f.lipForm*Math.exp(-(((y-seam-.0032-cupid)/.0042)**2));
  z+=lipEnvelope*.0048*p.lipVolume*f.lipForm*Math.exp(-(((y-seam+.0053)/.0048)**2));
  z-=lipEnvelope*.0036*Math.exp(-(((y-seam)/.0019)**2));
  z-=.0025*g(x,y,0,.045,.022,.0055);
  return z;
 }
 const field={name:'face_conform',min:base.min.slice(),max:base.max.map((v,i)=>i===2?v+.045*S:v),distance(x,y,z){const gate=smooth((z/S+.005)/.045);return base.distance(x,y,z-relief(x/S,y/(S*Y))*S*gate);}};
 const ell=(name,c,v)=>ellipsoidVolume(pt(c),pt(v),name),positive=[field],cutters=[],eyes=[],anchors={...b.anchors};
 // The fitted envelope has actual almond-shaped eye openings, with separate globes.
 // Taper the aperture height toward the canthi, avoiding a spherical socket.
 for(const sign of [-1,1]){const side=sign<0?'L':'R',cx=sign*nx,w=er*1.03,h=er*.37*f.eyeOpening*q.lidOpening;
  positive.push(ell(side+'_eyelid_envelope',[cx,ey,ez-.001],[er*1.82,er*1.56,er*1.19]));
  const center=pt([cx,ey,ez+.020]),r=[w*S,h*S*Y,.022*S];
  cutters.push({name:side+'_almond',min:center.map((v,i)=>v-r[i]*1.3),max:center.map((v,i)=>v+r[i]*1.3),distance(x,y,z){const u=(x-center[0])/r[0],v=(y-center[1])/(r[1]),d=(z-center[2])/r[2];return (Math.sqrt(u*u+(Math.abs(v)+.20*Math.abs(u))**2+d*d)-1)*Math.min(...r);}});
  eyes.push({name:side+'_eye',volume:ell(side+'_eye',[cx,ey,ez],[er,er,er])});anchors[side+'_eye_center']=pt([cx,ey,ez]);
  const ear=[sign*.071*W*q.earProjection,.112,-.014];positive.push(ell(side+'_ear',ear,[.010*p.earSize,.028*p.earSize,.015*p.earSize]));cutters.push(ell(side+'_concha',[ear[0]+sign*.006,.113,-.007],[.005*p.earSize,.016*p.earSize,.009*p.earSize]));
  // Shallow nostril cutters, not holes through the nose.
  cutters.push(ell(side+'_nostril',[sign*.010*p.noseWidth,.092,.082],[.0036*p.noseWidth,.0032,.006]));
  anchors['mouth_'+side]=pt([sign*mw,mouthY+.0016,mouthZ]);anchors[side+'_brow']=pt([cx,.159,.065]);anchors[side+'_mouth_corner']=anchors['mouth_'+side];
 }
 anchors.neck_attachment=pt([0,0,-.015]);anchors.nose_tip=pt([0,.101,.093]);anchors.chin=pt([0,.023,.064]);
 return {recipe:r,skin:subtractVolumes(unionVolumes(positive,.0045*S,'fit_skin'),cutters,.00065*S,'head_skin'),eyes,anchors,units:'metres',fitReport:{samples:guides.length,adjusted:guides.filter(g=>g.original.some((v,i)=>Math.abs(v-g.fitted[i])>1e-8)).length,guides,fullContainment:false}};
}
// Semantic compact displacement fields on the *same* neutral vertex indices.
// These are preview poses, not a facial skeleton or skinning solution.
export function poseHead(mesh,r,anchors){const cfg=normalizePose(r.pose);if(Object.values(cfg).every(v=>v===0))return mesh;const S=r.scale,Y=r.parameters.height,positions=mesh.positions.slice(),ops=[];
 for(const side of ['L','R']){const sign=side==='L'?-1:1;ops.push({c:anchors[side+'_brow'],radius:[.027*S,.023*S*Y,.032*S],delta:[0,cfg['brow'+side]*.005*S*Y,0]},{c:anchors[side+'_mouth_corner'],radius:[.026*S,.025*S*Y,.034*S],delta:[sign*cfg['corner'+side]*.002*S,cfg['corner'+side]*.005*S*Y,0]});}
 for(let i=0;i<positions.length;i+=3){const p=mesh.positions.slice(i,i+3);for(const op of ops){let a=1;for(let k=0;k<3;k++)a-=((p[k]-op.c[k])/op.radius[k])**2;if(a<=0)continue;for(let k=0;k<3;k++)positions[i+k]+=op.delta[k]*a*a*a;}}
 const result={...mesh,positions},a=auditSurface(result);
 for(let i=0;i<mesh.indices.length;i+=3){const [j,k,l]=mesh.indices.slice(i,i+3).map(v=>v*3);const normal=p=>{const x=p[k]-p[j],y=p[k+1]-p[j+1],z=p[k+2]-p[j+2],u=p[l]-p[j],v=p[l+1]-p[j+1],w=p[l+2]-p[j+2];return [y*w-z*v,z*u-x*w,x*v-y*u];};const n=normal(mesh.positions),m=normal(positions),a=Math.hypot(...n),b=Math.hypot(...m);if(b/a<.2||n.reduce((s,v,i)=>s+v*m[i],0)/(a*b)<.15)throw Error('H4 pose face fold');}if(a.components!==1||a.boundary||a.nonManifold||a.orientationErrors||a.degenerate||a.volume<=0)throw Error('H4 pose invalid');return result;
}

// Export independent positive/negative controls as relative GLB morph targets.
export function faceMorphTargets(mesh,r,anchors){const targets={};for(const key of Object.keys(POSE_RANGES))for(const sign of [-1,1]){const m=poseHead(mesh,{...r,pose:{[key]:sign}},anchors);targets[key+(sign>0?'_up':'_down')]=m.positions.map((v,i)=>v-mesh.positions[i]);}return targets;}
