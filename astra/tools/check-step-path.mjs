import assert from 'node:assert/strict';
import {stepTarget,stepWindow} from '../src/step-path.js';
const anchors=[[0,.1,0],[.4,.1,.1],[0,.1,0]];
for(const contact of [.35,.5,.65])for(const leg of [0,1])for(const rightFirst of [true,false]){
 const o={rightFirst,overlap:.05,lift:.075};
 for(const [t,i] of [[0,0],[contact,1],[1,2]]){
  const q=stepTarget(t,contact,leg,anchors,o);
  assert(q.position.every((x,j)=>Math.abs(x-anchors[i][j])<1e-10));
  assert(q.planted);
 }
 for(let i=0;i<=1000;i++){
  const t=i/1000,q=stepTarget(t,contact,leg,anchors,o),w=stepWindow(t,contact,leg,o);
  assert(q.position.every(Number.isFinite));
  assert(q.position[1]>=.1-1e-10&&q.position[1]<=.175+1e-10);
  if(w.planted)assert(Math.abs(q.position[1]-.1)<1e-10);
 }
}
console.log('ME2.5 step endpoints and finite swing trajectories passed');
