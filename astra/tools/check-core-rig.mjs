import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {join} from 'node:path';

for(const dir of process.argv.slice(2)){
  const read=p=>readFileSync(join(dir,p));
  const result=JSON.parse(read('report.json'));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(read('anatomy.glb')).buffer,'');
  scene.updateMatrixWorld(true);
  const s=scene.getObjectByName('skin'),bones=s.skeleton.bones;
  assert.equal(bones.length,result.joints);
  const {position,skinWeight,skinIndex}=s.geometry.attributes;
  const point=new Vector3(),neutral=new Vector3();
  for(let i=0;i<position.count;i++){
    let sum=0;
    for(let k=0;k<4;k++){
      const v=skinWeight.getComponent(i,k);
      assert(v>=0&&skinIndex.getComponent(i,k)<bones.length);
      sum+=v;
    }
    assert(Math.abs(1-sum)<1e-5);
    assert(s.getVertexPosition(i,point).distanceTo(neutral.fromBufferAttribute(position,i))<1e-5);
  }
  const tests=[];
  for(const [joint,axis,angle,min] of [['L_elbow','x',-.81,.08],['R_knee','x',.65,.09],['L_index_1','x',-.52,.003],['chest','y',.22,.01]]){
    const bone=scene.getObjectByName(joint);
    bone.rotation[axis]=angle;
    scene.updateMatrixWorld(true);
    let moved=0,max=0,leak=0;
    for(let i=0;i<position.count;i++){
      neutral.fromBufferAttribute(position,i);
      const delta=s.getVertexPosition(i,point).distanceTo(neutral);
      assert(Number.isFinite(delta));
      if(delta>.001)moved++;
      if(joint[1]==='_'&&neutral.x*(joint[0]==='L'?1:-1)>.05)leak=Math.max(leak,delta);
      max=Math.max(max,delta);
    }
    assert(max>min&&leak<.001,joint+' max='+max+' leak='+leak);
    tests.push({joint,axis,angle,moved,max,leak});
    bone.rotation[axis]=0;scene.updateMatrixWorld(true);
  }
  console.log(dir,tests.map(t=>[t.joint,t.moved,t.max]));
  writeFileSync(join(dir,'pose-check.json'),JSON.stringify(tests,null,2));
}
