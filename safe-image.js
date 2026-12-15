// Keep pixel access origin-clean even when the static host redirects assets.
// A rejected CORS response is never bypassed; CSS fallback remains available.
export async function decodeSafeImage(url){
  const u=new URL(url,document.baseURI);
  if(!['http:','https:','blob:','data:'].includes(u.protocol))throw Error('Неподдерживаемый источник изображения');
  let local=null;
  try{
    if(u.protocol==='http:'||u.protocol==='https:'){
      const response=await fetch(u.href,{mode:'cors',credentials:'omit'});
      if(!response.ok||response.type==='opaque')throw Error('Изображение недоступно: HTTP '+response.status);
      const data=await response.blob();
      if(data.size>32*1024*1024)throw Error('Изображение слишком большое');
      local=URL.createObjectURL(data);
    }
    const img=new Image();
    img.crossOrigin='anonymous';
    await new Promise((resolve,reject)=>{
      img.onload=resolve;img.onerror=()=>reject(Error('Не удалось декодировать изображение'));
      img.src=local||u.href;
    });
    if(!img.naturalWidth||!img.naturalHeight)throw Error('Пустое изображение');
    return img;
  }finally{if(local)URL.revokeObjectURL(local);}
}
