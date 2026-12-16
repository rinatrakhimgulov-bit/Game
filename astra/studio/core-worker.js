import {generate} from './core/body.js';
self.onmessage=({data})=>{
  try{
    const model=generate(data),buffers=[];
    for(const s of model.segments){
      s.positions=new Float32Array(s.positions);s.indices=new Uint32Array(s.indices);
      delete s.uv;
      buffers.push(s.positions.buffer,s.indices.buffer);
    }
    self.postMessage({model},buffers);
  }catch(e){self.postMessage({error:e.message});}
};
