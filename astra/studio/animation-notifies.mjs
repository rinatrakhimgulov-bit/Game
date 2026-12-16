export const notifyKinds = Object.freeze({footstep:'Шаг',sound:'Звук',vfx:'Эффект',contact:'Контакт',custom:'Своя метка'});
export const notifySchema = 'neo.animation-notifies/1';

export function normalizeNotifies(events, duration){
 if(!Number.isFinite(duration)||duration<=0)throw Error('Недопустимая длительность клипа.');
 if(!Array.isArray(events)||events.length>128)throw Error('До 128 меток на клип.');
 const ids=new Set();
 return events.map(e=>{
  if(!e||typeof e.id!=='string'||!/^[a-zA-Z0-9_-]{1,36}$/.test(e.id)||ids.has(e.id))throw Error('Неоднозначный ID метки.');
  ids.add(e.id);
  if(!Number.isFinite(e.time)||e.time<0||e.time>=duration)throw Error('Недопустимое время метки в клипе.');
  if(!Object.hasOwn(notifyKinds,e.kind))throw Error('Неизвестный тип метки.');
  if(typeof e.label!=='string'||!e.label.trim()||e.label.trim().length>80)throw Error('Название метки: от 1 до 80 символов.');
  return {id:e.id,time:e.time,kind:e.kind,label:e.label.trim()};
 }).sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id,'en'));
}

// Absolute clip time, not the wrapped pose time. Rewinds/seeks are not playback.
export function crossingNotifies(events,duration,from,to,loop=false){
 if(![duration,from,to].every(Number.isFinite)||duration<=0||to<=from||to<0||!events.length)return [];
 const first=loop?Math.max(0,Math.floor(from/duration)):0,last=loop?Math.floor(to/duration):0;
 if(last-first>128||!Number.isSafeInteger(last))throw Error('Интервал воспроизведения слишком велик.');
 const crossed=[];
 for(let cycle=first;cycle<=last;cycle++){
  const start=cycle*duration;
  for(const event of events){const at=start+event.time;if(at>from&&at<=to)crossed.push({...event,cycle,absoluteTime:at});}
 }
 return crossed;
}

export function normalizeNotifySheet(sheet,clips,assetHash){
 if(!sheet||sheet.schema!==notifySchema||!Array.isArray(sheet.clips)||sheet.clips.length>64)throw Error('Неверный формат разметки NEO.');
 if(!/^[a-f0-9]{64}$/.test(assetHash)||sheet.assetHash!==assetHash)throw Error('Разметка относится к другому GLB.');
 const seen=new Set(), source=new Map(clips.map(c=>[c.name,c.duration]));
 return {schema:notifySchema,assetHash,clips:sheet.clips.map(c=>{
  if(!c||seen.has(c.name)||!source.has(c.name)||!Number.isFinite(c.duration)||Math.abs(c.duration-source.get(c.name))>1e-6)throw Error('Не найден однозначный клип с указанной длительностью.');
  seen.add(c.name);const duration=source.get(c.name);
  return {name:c.name,duration,events:normalizeNotifies(c.events,duration)};
 })};
}
