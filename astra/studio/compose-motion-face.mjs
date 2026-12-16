import {AnimationClip,InterpolateDiscrete,InterpolateLinear} from 'three';
const BODY=/^[^.]+\.(position|quaternion|scale)$/;
const FACE=/^[^.]+\.morphTargetInfluences$/;

function validTrack(track,duration){
 const t=track.times,v=track.values;
 if(!t?.length||!v?.length||!Number.isInteger(v.length/t.length)||!Array.from(v).every(Number.isFinite)
  ||!Array.from(t).every((time,i)=>Number.isFinite(time)&&time>=0&&time<=duration+1e-6&&(i===0||time>t[i-1]))){
  throw Error('Некорректные ключи: '+track.name);
 }
}
export function composeMotionFace(body,face,{offset=0,speed=1,neutralByTrack={},name='body_plus_face'}={}){
 if(!body?.tracks?.length||body.tracks.some(t=>!BODY.test(t.name)))throw Error('Для тела нужен клип только с дорожками положения, поворота и масштаба.');
 if(!face?.tracks?.length||face.tracks.some(t=>!FACE.test(t.name)))throw Error('Для лица нужен клип только с дорожками весов морфов.');
 if(![body.duration,face.duration,offset,speed].every(Number.isFinite)||body.duration<=0||face.duration<=0||speed<=0||offset<0
  ||offset+face.duration/speed>body.duration+1e-6)throw Error('Клип лица выходит за пределы клипа тела.');
 const tracks=[],used=new Set();
 for(const [clip,facial] of [[body,false],[face,true]]){
  for(const src of clip.tracks){
   if(used.has(src.name))throw Error('Повторная дорожка: '+src.name);
   used.add(src.name);validTrack(src,clip.duration);
   const tack=src.clone();
   if(facial){
    const arity=tack.getValueSize(),neutral=neutralByTrack[src.name];
    if(![InterpolateLinear,InterpolateDiscrete].includes(tack.getInterpolation())||!Array.isArray(neutral)||neutral.length!==arity
     ||!neutral.every((v,i)=>Number.isFinite(v)&&Math.abs(v-tack.values[i])<1e-6&&Math.abs(v-tack.values[tack.values.length-arity+i])<1e-6)){
      throw Error('Клип лица должен начинаться и заканчиваться в нейтральном положении.');
    }
    tack.scale(1/speed).shift(offset);
    validTrack(tack,body.duration);
   }
   tracks.push(tack);
  }
 }
 return new AnimationClip(name,body.duration,tracks);
}
