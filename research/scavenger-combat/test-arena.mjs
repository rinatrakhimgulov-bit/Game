import { chromium } from 'playwright';
import fs from 'node:fs';import path from 'node:path';import http from 'node:http';
const dir=path.resolve(process.argv[2]||'output');
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');fs.createReadStream(path.join(dir,'Arena.html')).pipe(res)});
await new Promise(r=>server.listen(8765,'127.0.0.1',r));
let browser;try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
 let errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.goto('http://127.0.0.1:8765',{waitUntil:'load'});await page.waitForFunction(()=>window.__arena?.ready,{timeout:60000});
 await page.evaluate(()=>window.__arena.manual());
 const data=await page.evaluate(()=>({clips:window.__arena.clips,bones:window.__arena.bones}));if(data.bones<20||data.clips.length<6)throw Error(JSON.stringify(data));
 let proof={...data,actions:{}};
 for(const name of ['ClawAttack','HeavyAttack','HitReact','Walk','Death']){
  await page.locator('#reset').click();await page.evaluate(()=>window.__arena.step(.2));
  const before=await page.evaluate(()=>window.__arena.snapshot());
  await page.locator('[data-act="'+name+'"]').click();await page.evaluate(()=>{for(let i=0;i<12;i++)window.__arena.step(1/30)});
  const after=await page.evaluate(()=>window.__arena.snapshot());
  const delta=Math.max(...after.map((v,i)=>Math.abs(v-before[i])));if(delta<.003)throw Error('No bone motion '+name);
  proof.actions[name]={max_component_change:delta,health:await page.evaluate(()=>window.__arena.health())};
  await page.screenshot({path:path.join(dir,name+'.png')});
 }
 if(errors.length)throw Error(errors.join(';'));
 await page.locator('#reset').click();await page.evaluate(()=>window.__arena.step(.2));await page.screenshot({path:path.join(dir,'Arena.png')});
 // Actual rendered frames, deterministic animation time; video is generated from these screenshots.
 fs.mkdirSync(path.join(dir,'frames'),{recursive:true});await page.locator('#demo').click();
 for(let i=0;i<82;i++){await page.evaluate(()=>{for(let j=0;j<3;j++)window.__arena.step(1/30)});await page.screenshot({path:path.join(dir,'frames',String(i).padStart(3,'0')+'.png')})}
 await page.setViewportSize({width:844,height:390});await page.evaluate(()=>window.__arena.step(.1));await page.screenshot({path:path.join(dir,'Arena-mobile.png')});
 fs.writeFileSync(path.join(dir,'browser-report.json'),JSON.stringify(proof,null,2));console.log(JSON.stringify(proof));
}finally{await browser?.close();server.close()}
