import assert from 'node:assert/strict';
import {motionSettings,replayAt,createFrameProfile} from '../labs/render-core.js';
assert.equal(motionSettings({amount:9,supportAmount:-1}).amount,1);
assert.equal(motionSettings({amount:9,supportAmount:-1}).supportAmount,0);
assert.equal(replayAt(1600,{}).event,null);
for(const actor of ['hero','enemy']){
 const settings={mode:actor,direction:'down',result:'block'};
 assert.equal(replayAt(999,settings).event,null);
 assert.equal(replayAt(1000,settings).t,0);
 const hit=replayAt(1600,settings);
 assert.equal(hit.t,.5);assert.equal(hit.contact,.5);assert.equal(hit.event.actor,actor);
 assert.equal(hit.event.direction,'down');assert.equal(hit.event.blocked,true);assert.equal(hit.event.hit,false);
 assert.equal(replayAt(2200,settings).t,1);
 assert.equal(replayAt(2201,settings).event,null);
 assert.deepEqual(replayAt(5600,settings),hit);
}
const p=createFrameProfile(2);
for(const n of [1,2,3]){p.start(0);p.mark('depth',n);p.mark('scene',n*2);p.end(n*2);}
const q=p.stats();assert.equal(q.samples,2);assert.equal(q.parts.total.medianMs,4);assert.equal(q.parts.depth.medianMs,2);
p.reset();assert.equal(p.stats().samples,0);
console.log('RC1 normalized motion, deterministic replay and bounded CPU profile passed');
