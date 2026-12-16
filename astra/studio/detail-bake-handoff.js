const DB='neo-u1-authoring-handoff', STORE='pending-detail';
const MAX=25*1024**2, TTL=15*60*1000;
const scope=()=>new URL('./head.html',location.href).pathname;

function open(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);let blocked=false;
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onerror=()=>reject(req.error);
  req.onblocked=()=>{blocked=true;reject(Error('Хранилище NEO занято другой вкладкой.'));};
  req.onsuccess=()=>{if(blocked){req.result.close();return;}req.result.onversionchange=()=>req.result.close();resolve(req.result);};
 });
}

async function transaction(work){
 const db=await open();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,'readwrite');
   let result;
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(tx.error||Error('Не удалось передать файл.'));
   work(tx.objectStore(STORE),v=>{result=v;});
  });
 }finally{db.close();}
}

export async function stageBakedDetail(data){
 if(!(data instanceof ArrayBuffer)||data.byteLength<20||data.byteLength>MAX)throw Error('Для сборки нужен GLB до 25 МиБ.');
 const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 await transaction(store=>store.put({token,data,expires:Date.now()+TTL},scope()));
 return token;
}

export async function takeBakedDetail(token){
 if(!/^[a-f0-9]{32}$/.test(token))return null;
 const data=await transaction((store,set)=>{
  const key=scope(),req=store.get(key);
  req.onsuccess=()=>{
   const record=req.result;
   if(!record)return;
   if(record.expires<=Date.now()){store.delete(key);return;}
   if(record.token!==token)return;
   store.delete(key);
   if(record.data instanceof ArrayBuffer&&record.data.byteLength>=20&&record.data.byteLength<=MAX)set(record.data);
  };
 });
 return data ? new File([data],'neo-baked-detail.glb',{type:'model/gltf-binary'}) : null;
}
