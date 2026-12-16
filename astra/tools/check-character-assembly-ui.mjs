import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mountCharacterAssembly} from '../studio/character-assembly-ui.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

if(!globalThis.self)globalThis.self=globalThis;
if(!globalThis.FileReader)globalThis.FileReader=class{async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.();}};
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.value='';this.files=[];}
 setAttribute(name,value){this[name]=value;}
 append(...nodes){for(const x of nodes)if(x&&typeof x==='object')x.parentNode=this;this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);if(this.tagName==='select')this.value=nodes[0]?.value??'';}
 remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this);}
}
globalThis.Option=class {constructor(text,value){this.text=text;this.value=value;}};
const ids=['neo-rig','neo-parts','neo-assembly-status','neo-assembly-clips','neo-assembly-save','neo-assembly-play','neo-assembly-add','neo-assembly-build','neo-assembly-back','neo-assembly-recipe','neo-assembly-restore'];
const elements=Object.fromEntries(ids.map(id=>[id,new Element(id.endsWith('clips')?'select':'div')]));
globalThis.document={createElement:t=>new Element(t),getElementById:id=>elements[id]};
const $=id=>elements[id];
let shown=null,downloaded=null,played=null;
mountCharacterAssembly({download:(blob,name)=>{downloaded={blob,name};},show:r=>{shown=r;},hide:()=>{shown=null;},play:name=>{played=name;}});
const from=async(path,name)=>new File([await readFile(path)],name);
const base=await from(process.argv[2]+'/rig.glb','rig.glb'),armor=await from(process.argv[2]+'/shoulder.glb','armor.glb');
for(const kind of ['human','creature']){
 const head=await from(process.argv[3]+'/'+kind+'-head.glb','head.glb');
 const json=new File([JSON.stringify({schema:'neo.character-assembly/1',rig:'rig.glb',parts:[{id:'pad',socket:'socket_armor',anchor:'NEO_ATTACH',file:'armor.glb'},{id:'face',socket:'socket_head',anchor:'NEO_ATTACH',file:'head.glb'}]})],'example.json');
 const restore=$('neo-assembly-restore');
 restore.files=[json,base,armor];await restore.onchange();
 assert.match($('neo-assembly-status').textContent,/Не хватает/);
 restore.files=[json,base,armor,head];await restore.onchange();
 assert.match($('neo-assembly-status').textContent,/Рецепт загружен/);
 await $('neo-assembly-build').onclick();
 assert(shown&&shown.report.length===2,$('neo-assembly-status').textContent);
 $('neo-assembly-clips').value='face__jaw_open_close';$('neo-assembly-play').onclick();assert.equal(played,'face__jaw_open_close');
 await $('neo-assembly-save').onclick();
 assert.equal(downloaded.name,'neo-character.glb');
 const g=await new GLTFLoader().parseAsync(await downloaded.blob.arrayBuffer(),'');
 assert(g.animations.some(c=>c.name==='face__jaw_open_close')&&g.animations.some(c=>c.name==='body_sway'));
 await $('neo-assembly-recipe').onclick();
 assert.deepEqual(JSON.parse(await downloaded.blob.text()),JSON.parse(await json.text()));
 $('neo-assembly-back').onclick();assert.equal(shown,null);
 console.log('NEO_CHARACTER_ASSEMBLY_UI_HANDLERS_PASS',kind);
}
