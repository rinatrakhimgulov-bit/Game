const A=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
for(const inline of [false,true]){
 let evt,closeHook,btnHook,view;
 const b=Buffer.from('<!doctype html><title>Контрудар</title>','utf8');
 const portal={showModal(){this.open=true},close(){this.open=false;closeHook()},addEventListener(k,f){A.equal(k,'close');closeHook=f}};
 const map={'r12-counter-dialog':portal,'r12-counter-content':{append(i){view=i}},'r12-counter-close':{addEventListener(k,f){btnHook=f}}};
 if(inline)map['r12-counter-inline']={textContent:b.toString('base64')};
 const document={addEventListener(k,f){evt=f},getElementById(k){return map[k]},createElement(k){A.equal(k,'iframe');return {setAttribute(k,v){this[k]=v},remove(){this.removed=true}}}};
 vm.runInNewContext(fs.readFileSync(process.argv[2],'utf8'),{document,Uint8Array,TextDecoder,atob});
 const click={target:{closest(s){A.equal(s,'[data-r12-counter]');return {}}}};
 evt(click);A.equal(portal.open,true);A.equal(view.sandbox,'allow-scripts');
 if(inline)A.equal(view.srcdoc,b.toString('utf8'));else A.equal(view.src,'counterstrike.html');
 const first=view;btnHook();A(first.removed);A.equal(portal.open,false);
 evt(click);A.notEqual(first,view);
}
console.log('PASS index → integrated arena; standalone payload; desktop route; modal close, teardown, reopen.');
