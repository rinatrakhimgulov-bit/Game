(() => {
 'use strict';
 const dialog=document.getElementById('r12-counter-dialog');
 const host=document.getElementById('r12-counter-content');
 const close=document.getElementById('r12-counter-close');
 if(!dialog||!host||!close)return;
 let arena=null,opener=null;
 document.addEventListener('click',event=>{
  const button=event.target?.closest?.('[data-r12-counter]');
  if(!button||dialog.open)return;
  opener=button;
  const inline=document.getElementById('r12-counter-inline');
  const frame=document.createElement('iframe');
  frame.title='Искажение: Контрудар';
  frame.setAttribute('sandbox','allow-scripts');
  if(inline)frame.srcdoc=new TextDecoder().decode(Uint8Array.from(atob(inline.textContent.trim()),c=>c.charCodeAt(0)));
  else frame.src='counterstrike.html';
  arena=frame;host.append(frame);dialog.showModal();
 });
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{arena?.remove();arena=null;opener?.focus?.();opener=null;});
})();
