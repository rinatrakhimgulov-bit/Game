// Keep the chosen photographic background on this browser only.
// No network or cloud upload. Cache failure must never block the live scene.
const DB='astra-environment-local-v1',STORE='scene',KEY='background';
function open(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('IndexedDB недоступна'));return;}
  const req=indexedDB.open(DB,1);
  let settled=false;
  const timer=setTimeout(()=>{settled=true;reject(Error('Хранилище не ответило'));},2000);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};
  req.onsuccess=()=>{clearTimeout(timer);if(settled){req.result.close();return;}settled=true;resolve(req.result);};
  req.onerror=()=>{clearTimeout(timer);if(!settled){settled=true;reject(req.error);}};
  req.onblocked=()=>{clearTimeout(timer);if(!settled){settled=true;reject(Error('Хранилище занято'));}};
 });
}
async function transaction(mode,operation){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),request=operation(tx.objectStore(STORE));
  const timeout=setTimeout(()=>{try{tx.abort();}catch{}reject(Error('Хранилище не ответило'));},2000);
  tx.oncomplete=()=>{clearTimeout(timeout);resolve(request.result);};
  tx.onabort=tx.onerror=()=>{clearTimeout(timeout);reject(tx.error||Error('Хранилище недоступно'));};
 });}finally{db.close();}
}
export const readBackground=()=>transaction('readonly',s=>s.get(KEY));
export const saveBackground=(file,location)=>transaction('readwrite',s=>s.put({file,name:file.name,location},KEY));
export const clearBackground=()=>transaction('readwrite',s=>s.delete(KEY));
