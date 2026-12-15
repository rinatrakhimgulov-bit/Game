import assert from 'node:assert/strict';
import {exposureTarget,createExposure} from '../labs/cinematic-exposure.js';
const dark={median:.008,highlight:.12},bright={median:.5,highlight:.98};
assert.equal(exposureTarget(dark),.18);
assert.equal(exposureTarget(bright),-.28);
assert.equal(exposureTarget(null),0);
assert(exposureTarget({median:.008,highlight:.98})<0);
const e=createExposure(),b=createExposure();
for(const q of [e,b]){q.configure({enabled:true,amount:1});q.meter(dark);}
e.step(1);for(let i=0;i<60;i++)b.step(1/60);
assert(Math.abs(e.stats().current-b.stats().current)<1e-10);
assert(e.stats().current>0&&e.stats().current<.18);
e.settle();assert.equal(e.stats().applied,.18);
e.meter(bright,'frame');e.step(.35);assert(e.stats().current<0);
assert.equal(e.stats().source,'frame');
e.configure({enabled:false});assert.equal(e.stats().current,0);assert.equal(e.stats().target,0);
e.configure({enabled:true,amount:0});e.settle();assert.equal(e.stats().applied,0);
console.log('C3 bounded metering, highlight guard, smoothing and neutral reset passed');
