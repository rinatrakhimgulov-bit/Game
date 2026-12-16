// NEO Stylized Sculpt: geometry profile, independent of materials and rig.
// Zero values preserve the original Anatomy Core geometry.
export const styleRanges={planes:[0,1,0],definition:[0,1,0],taper:[0,1,0],landmarks:[0,1,0],faceStyle:[0,1,0]};
export const styleLabels={planes:'Плоскости формы',definition:'Разделение мышц',taper:'Контур конечностей',landmarks:'Костные ориентиры',faceStyle:'Угловатость лица'};
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const neutralStyle=Object.fromEntries(Object.keys(styleRanges).map(k=>[k,0]));
export function styleFor(cfg){return ['anatomy','mutant'].includes(cfg.stage)?cfg.style:neutralStyle;}
// Soft superelliptical cross-section, with an axial taper. Exponent 2 is the
// original ellipse. Higher values broaden the central planes, not the joints.
export function sectionNorm(u,v,t,scale,planes){
 if(!planes)return Math.sqrt((u*u+v*v)/(scale*scale)+t*t);
 const power=2+1.6*planes;
 const transverse=(Math.abs(u)**power+Math.abs(v)**power)**(1/power)/scale;
 return Math.sqrt(transverse*transverse+t*t);
}
// Continuous tapered elliptical limb core in the existing metric rest frame.
// Preserve endpoint radii; no changes to bones, attachment transforms or UVs.
export function shapedLimb(name,a,b,r0,r1,amount,depth){
 const D=b.map((v,i)=>v-a[i]),L=Math.hypot(...D),d=D.map(v=>v/L);
 const h=Math.hypot(d[0],d[1]),u=h>1e-8?[d[1]/h,-d[0]/h,0]:[1,0,0];
 const v=[-d[2]*u[1],d[2]*u[0],d[0]*u[1]-d[1]*u[0]];
 const pad=Math.max(r0,r1)*1.6;
 return {name,min:a.map((x,i)=>Math.min(x,b[i])-pad),max:a.map((x,i)=>Math.max(x,b[i])+pad),distance(x,y,z){
  x-=a[0];y-=a[1];z-=a[2];
  const axial=x*d[0]+y*d[1]+z*d[2],t=clamp(axial/L,0,1);
  const radius=mix(r0,r1,t)*(1+amount*.14*Math.sin(Math.PI*t)-amount*.12*Math.sin(Math.PI*t)**4*t);
  const shape=amount*Math.sin(Math.PI*t),rx=radius*(1-.12*shape),rz=radius*(1+depth*shape);
  const cross=Math.hypot((x*u[0]+y*u[1]+z*u[2])/rx,(x*v[0]+y*v[1]+z*v[2])/rz,(axial-t*L)/radius);
  return (cross-1)*Math.min(rx,rz,radius);
 }};
}
// Independent face controls; this preset is an artistic bias on the old A4
// geometry, not a reconstruction of a reference photograph.
export function stylizedFace(params,style,mutant){
 const k=style.faceStyle;
 if(!k)return params;
 const target=mutant?{craniumWidth:.90,craniumDepth:1.04,cheek:1.19,brow:1.28,eyeSize:.88,noseWidth:.82,noseProjection:.77,lipVolume:.72,mouthWidth:1.22,chin:.85,earSize:.88}:
 {craniumWidth:.96,cheek:1.12,brow:1.18,eyeSize:.96,noseWidth:.94,noseProjection:1.08,lipVolume:.90,mouthWidth:1.04,chin:1.08};
 return {...params,...Object.fromEntries(Object.entries(target).map(([key,value])=>[key,mix(params[key],value,k)]))};
}
