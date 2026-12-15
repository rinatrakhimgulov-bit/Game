// Compact, differentiable fields in metres. Apply to the same rest point on
// every layer, including UV duplicates. No skin or animation data is rewritten.
import * as T from 'three';
const originals=new WeakMap();
function source(g){
  if(!originals.has(g)) originals.set(g,{
    p:g.attributes.position.array.slice(),n:g.attributes.normal.array.slice(),
    t:g.attributes.tangent?.array.slice()
  });
  return originals.get(g);
}

export const dimensions={
  human:{brow:'Надбровье',nose:'Профиль носа',cheek:'Скулы',chin:'Подбородок',jaw:'Ширина челюсти',
    shoulders:'Плечи',chest:'Грудная клетка',waist:'Талия',biceps:'Плечевая мышца',thighs:'Бёдра',
    temple:'Височная область',noseBridge:'Переносица',noseTip:'Кончик носа',cheekHollow:'Подскуловая область',
    muzzle:'Область рта',jawAngle:'Угол челюсти',trapezius:'Трапециевидная мышца',deltoid:'Дельтовидная мышца',
    triceps:'Трицепс',oblique:'Косые мышцы живота',quadriceps:'Передняя поверхность бедра'},
  beast:{skull:'Свод черепа',brow:'Глазницы',jaw:'Нижняя челюсть',snout:'Профиль морды',
    shoulders:'Плечевой пояс',asym:'Асимметрия',hump:'Горб',ribs:'Рёбра',waist:'Живот',
    elbows:'Локтевые отростки',talons:'Когти',calves:'Икры',
    temple:'Височная область',zygoma:'Скуловая дуга',jawAngle:'Угол челюсти',
    neckSinew:'Боковая поверхность шеи',deltoid:'Дельтовидная мышца',triceps:'Трицепс',
    forearmRidge:'Гребень предплечья',quadriceps:'Передняя поверхность бедра'}
};

export function fields(skin,creature,shape,stamps){
  const bones=skin.bones.map(b=>b.name), fields=[];
  const point=joint=>{
    const i=bones.indexOf(joint);
    if(i<0) throw Error('Нет привязки '+joint);
    return new T.Vector3().setFromMatrixPosition(skin.boneInverses[i].clone().invert()).toArray();
  };
  function add(name,joint,offset,radius,delta,mirror=false){
    if(!shape[name]) return;
    const c=point(joint).map((v,i)=>v+offset[i]*.001);
    const d=delta.map(v=>.001*v*shape[name]);
    const r=radius.map(v=>v*.001);
    fields.push({c,r,d});
    if(mirror)fields.push({c:[-c[0],c[1],c[2]],r,d:[-d[0],d[1],d[2]]});
  }
  if(creature){
    add('skull','head',[0,65,6],[174,192,185],[0,44,-7]);
    add('brow','head',[43,44,91],[65,48,93],[6,-8,17],true);
    add('brow','head',[48,2,95],[47,42,70],[0,0,-12],true);
    add('jaw','jaw',[42,-36,10],[89,95,118],[13,-16,11],true);
    add('snout','jaw',[0,3,44],[136,133,132],[0,0,38]);
    add('shoulders','upperarm_l',[27,3,0],[238,297,267],[66,31,9],true);
    add('asym','upperarm_r',[-21,-9,0],[230,277,242],[-46,54,23]);
    add('hump','chest',[0,73,-101],[326,331,265],[0,72,-85]);
    add('ribs','chest',[134,-91,92],[225,266,240],[26,1,39],true);
    add('waist','waist',[79,-7,8],[182,254,201],[25,0,12],true);
    add('elbows','forearm_l',[19,38,-30],[138,221,158],[26,12,-49],true);
    add('talons','hand_l',[3,-214,102],[212,241,247],[12,-70,67],true);
    add('calves','calf_l',[17,-141,-90],[170,205,206],[33,11,-18],true);
    // S6.1: localized, conservative secondary volumes. Offsets in rest-space mm.
    add('temple','head',[65,48,18],[65,75,95],[11,1,-2],true);
    add('zygoma','head',[65,-9,73],[57,53,62],[9,0,9],true);
    add('jawAngle','jaw',[59,-28,-5],[68,80,82],[10,-5,-4],true);
    add('neckSinew','head',[48,-90,-22],[77,139,112],[11,0,5],true);
    add('deltoid','upperarm_l',[43,-31,30],[139,151,134],[22,4,8],true);
    add('triceps','upperarm_l',[45,-132,-52],[141,183,149],[13,1,-16],true);
    add('forearmRidge','forearm_l',[19,-99,-31],[98,185,118],[12,0,-13],true);
    add('quadriceps','calf_l',[6,150,38],[153,209,155],[9,0,13],true);
  }else{
    add('brow','eye_l',[4,18,8],[53,25,48],[0,-3,6],true);
    add('nose','eye_l',[-30,-33,34],[26,57,38],[0,-3,9]);
    add('cheek','eye_l',[19,-31,-1],[40,40,47],[7,2,4],true);
    add('jaw','eye_l',[21,-81,-31],[57,63,86],[12,-2,1],true);
    add('chin','eye_l',[-30,-101,5],[67,52,55],[0,-9,8]);
    add('shoulders','upperarm_l',[27,0,0],[184,171,192],[40,12,4],true);
    add('chest','upperarm_l',[-101,-97,113],[162,186,152],[7,8,27],true);
    add('waist','pelvis',[135,126,21],[172,230,202],[26,0,10],true);
    add('biceps','upperarm_l',[99,-119,38],[133,166,135],[14,2,22],true);
    add('thighs','thigh_l',[48,-154,32],[174,245,210],[26,0,21],true);
    // S6.1 human landmarks. Keep eye positions and joint axes fixed.
    add('temple','eye_l',[37,20,-28],[43,54,63],[6,0,-1],true);
    add('noseBridge','eye_l',[-30,-14,31],[22,33,38],[0,1,4]);
    add('noseTip','eye_l',[-30,-43,43],[25,32,37],[0,-1,5]);
    add('cheekHollow','eye_l',[21,-55,0],[44,40,52],[-5,0,-3],true);
    add('muzzle','eye_l',[-30,-69,24],[44,38,46],[0,0,5]);
    add('jawAngle','eye_l',[27,-81,-39],[47,50,59],[6,-2,-2],true);
    add('trapezius','upperarm_l',[-58,32,-27],[112,99,134],[2,11,-3],true);
    add('deltoid','upperarm_l',[36,-29,12],[112,119,124],[12,3,7],true);
    add('triceps','upperarm_l',[84,-103,-28],[119,147,111],[8,0,-9],true);
    add('oblique','pelvis',[99,173,54],[114,139,135],[11,0,7],true);
    add('quadriceps','thigh_l',[25,-156,69],[124,192,132],[6,0,13],true);
  }
  for(const stamp of stamps)fields.push(stamp);
  return fields;
}

export function sculpt(meshes,fields){
  // First compute the entire candidate. Reject folds before touching any live buffer.
  const next=[];
  let minDet=1,maxShift=0;
  for(const mesh of meshes){
    if(!mesh.isSkinnedMesh)continue;
    const g=mesh.geometry,{p,n,t}=source(g),pos=p.slice(),normal=n.slice(),tangent=t?.slice();
    for(let i=0;i<p.length&&fields.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2];
      let a=1,b=0,c=0,d=0,e=1,f=0,h=0,j=0,k=1,dx=0,dy=0,dz=0;
      for(const field of fields){
        const {r,c:center,d:v}=field;
        const u=(x-center[0])/r[0],w=(y-center[1])/r[1],t=(z-center[2])/r[2];
        const q=1-u*u-w*w-t*t;
        if(q<=0)continue;
        const m=q*q*q,gx=-6*q*q*u/r[0],gy=-6*q*q*w/r[1],gz=-6*q*q*t/r[2];
        dx+=m*v[0];dy+=m*v[1];dz+=m*v[2];
        a+=v[0]*gx;b+=v[0]*gy;c+=v[0]*gz;
        d+=v[1]*gx;e+=v[1]*gy;f+=v[1]*gz;
        h+=v[2]*gx;j+=v[2]*gy;k+=v[2]*gz;
      }
      const det=a*(e*k-f*j)-b*(d*k-f*h)+c*(d*j-e*h);
      if(!(det>.16))throw Error('Складка сетки. Уменьшите деформацию или увеличьте радиус.');
      minDet=Math.min(minDet,det);maxShift=Math.max(maxShift,dx*dx+dy*dy+dz*dz);
      pos[i]+=dx;pos[i+1]+=dy;pos[i+2]+=dz;
      // Cofactor matrix = det(J) J^-T, followed by normalization.
      const nx=n[i],ny=n[i+1],nz=n[i+2];
      const A=(e*k-f*j)*nx+(f*h-d*k)*ny+(d*j-e*h)*nz;
      const B=(c*j-b*k)*nx+(a*k-c*h)*ny+(b*h-a*j)*nz;
      const C=(b*f-c*e)*nx+(c*d-a*f)*ny+(a*e-b*d)*nz;
      const len=Math.sqrt(A*A+B*B+C*C)||1;
      normal[i]=A/len;normal[i+1]=B/len;normal[i+2]=C/len;
      // Transport authored tangent frames with the same Jacobian as positions.
      // Normal maps must not retain a stale rest tangent after reshaping.
      if(tangent){
        const o=i/3*4,tx=t[o],ty=t[o+1],tz=t[o+2];
        let X=a*tx+b*ty+c*tz,Y=d*tx+e*ty+f*tz,Z=h*tx+j*ty+k*tz;
        const dot=X*normal[i]+Y*normal[i+1]+Z*normal[i+2];
        X-=dot*normal[i];Y-=dot*normal[i+1];Z-=dot*normal[i+2];
        const l=Math.hypot(X,Y,Z);
        if(!(l>1e-8))throw Error('Вырожденный касательный базис');
        tangent[o]=X/l;tangent[o+1]=Y/l;tangent[o+2]=Z/l;
      }
    }
    next.push({mesh,g,pos,normal,tangent});
  }
  for(const {mesh,g,pos,normal,tangent} of next){
    g.attributes.position.array.set(pos);g.attributes.normal.array.set(normal);
    g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true;
    if(tangent){g.attributes.tangent.array.set(tangent);g.attributes.tangent.needsUpdate=true;}
    g.boundingBox=g.boundingSphere=mesh.boundingBox=mesh.boundingSphere=null;
  }
  return {minDet,maxMm:Math.sqrt(maxShift)*1000};
}

// Barycentric hit in the posed mesh -> the corresponding original bind point.
// Symmetric pairs are a single undo step. Coordinates are independent of view.
export function stamp(meshes,camera,ndc,radius,amount,mirror){
  const ray=new T.Raycaster();
  ray.setFromCamera(ndc,camera);
  const candidates=meshes.filter(m=>m.visible&&m.isSkinnedMesh);
  for(const m of candidates)m.boundingSphere=null;
  const hit=ray.intersectObjects(candidates,false)[0];
  if(!hit)throw Error('Выберите поверхность модели');
  const obj=hit.object, {a,b,c}=hit.face;
  const points=[a,b,c].map(i=>obj.getVertexPosition(i,new T.Vector3()));
  const weights=T.Triangle.getBarycoord(obj.worldToLocal(hit.point.clone()),...points,new T.Vector3());
  if(!weights)throw Error('Не удалось определить грань');
  const {p,n}=source(obj.geometry);
  function interpolate(buf){
    const res=new T.Vector3();
    [a,b,c].forEach((index,i)=>res.addScaledVector(new T.Vector3().fromArray(buf,index*3),weights.getComponent(i)));
    return res;
  }
  const center=interpolate(p).toArray(),d=interpolate(n).normalize().multiplyScalar(amount*.001).toArray();
  const r=[radius*.001,radius*.001,radius*.001],ops=[{c:center,r,d}];
  if(mirror&&Math.abs(center[0])>radius*.0005)
    ops.push({c:[-center[0],center[1],center[2]],r,d:[-d[0],d[1],d[2]]});
  return ops;
}
