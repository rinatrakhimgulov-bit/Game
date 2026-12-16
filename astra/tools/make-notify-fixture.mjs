import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {writeFile} from 'node:fs/promises';
globalThis.self ??= globalThis;
globalThis.FileReader ??= class {async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.();}};
const root=new T.Group();
const cube=new T.Mesh(new T.BoxGeometry(.4,.26,.2),new T.MeshStandardMaterial({color:0x42c7b5,roughness:.5}));cube.name='fixture';root.add(cube);
const clip=new T.AnimationClip('Calibration',1.25,[
 new T.VectorKeyframeTrack('fixture.position',[0,.625,1.25],[0,0,0,.4,.15,0,0,0,0]),
]);
const glb=await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip]});
await writeFile(process.argv[2],Buffer.from(glb));
