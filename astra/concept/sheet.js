import { geometryInfo } from './character.js';

export function sheet(engine,cfg){
  const board=document.createElement('canvas');
  board.width=2400;board.height=1500;
  const g=board.getContext('2d'),cream='#efe6d5',orange='#dc9566',muted='#aaa29b';
  function rect(x,y,w,h,fill='#141416'){
    g.fillStyle=fill;g.fillRect(x,y,w,h);
  }
  function text(str,x,y,size,color=cream,align='left',font='Arial',max=900){
    g.textAlign=align;g.fillStyle=color;g.font='500 '+size+'px '+font;
    g.fillText(str,x,y,max);
  }
  function section(n,title,x,y){
    text(n,x,y,18,orange,'left','monospace');
    text(title,x+48,y,19,muted);
  }
  function photo(x,y,w,h,options={},style='beauty',list=null,fit=true){
    const glow=g.createRadialGradient(x+w*.5,y+h*.54,0,x+w*.5,y+h*.55,Math.max(w,h)*.61);
    glow.addColorStop(0,'#403c3a');glow.addColorStop(.83,'#201f20');glow.addColorStop(1,'#181819');
    rect(x,y,w,h,glow);
    const frame=engine.render({...cfg,zoom:1,focus:'all',...options},w,h,style,list,fit);
    g.drawImage(frame,x,y,w,h);
  }
  const stats=geometryInfo(engine.meshes),beast=cfg.who==='scavenger';
  rect(0,0,2400,1500,'#111113');
  rect(46,45,7,48,orange);
  text('ИСКАЖЕНИЕ',73,85,44,cream);
  text('A S T R A   /   S 5 . 3     •     '+(beast?'Б Е С Т И А Р И Й':'П Е Р С О Н А Ж И'),428,81,20,muted);
  text('01    /    '+(beast?'RIFT BIPED':'MPFB 55')+'     +     PBR     /     WEBGL',2350,80,20,orange,'right','monospace');
  rect(45,120,2310,2,'#483f39');
  photo(45,150,845,1090,{yaw:cfg.yaw,zoom:.99});
  text(cfg.title,64,1317,62,cream,'left','Georgia',800);
  text([stats.triangles.toLocaleString('ru')+' треуг.',stats.bones+' кост.',engine.clips.length+' аним.'].join('    /    '),68,1368,24,orange,'left','monospace');
  text(cfg.clip+'    •    '+Math.round(cfg.phase*100)+' %    /    '+Math.round(cfg.yaw)+'°',68,1433,21,muted,'left','monospace');
  section('02','ПОВОРОТНАЯ МОДЕЛЬ',924,177);
  const clip=beast?'Guard':cfg.equipment.weapon&&cfg.equipment.weapon!=='default'?'StandBlade':'Stand';
  [0,90,180,-42].forEach((yaw,i)=>{
    const x=924+360*i;
    photo(x,204,351,443,{yaw,clip:i===3?(clip==='StandBlade'?'MidBlade':'Mid'):clip,phase:i===3?.46:.1});
    text(['ФАС','ПРОФИЛЬ','СПИНА','ДВИЖЕНИЕ'][i],x+175,679,17,muted,'center','monospace');
  });
  section('03','ДЕТАЛИЗАЦИЯ',924,735);
  const modes=['beauty','clay','wire'];
  modes.forEach((mode,i)=>{
    const x=924+i*362;
    photo(x,758,352,297,{focus:'head',yaw:i===1?36:-16,zoom:beast?1.13:1.04},mode,null,false);
    text(['МАТЕРИАЛ','ОБЪЁМ','СЕТКА'][i],x+176,1084,17,muted,'center','monospace');
  });
  section('04','КАРТЫ ТЕЛА',2010,735);
  const body=engine.meshes.find(m=>m.name===(beast?'Organic':'Body'));
  ['map','normalMap','roughnessMap'].forEach((slot,i)=>{
    const image=body.material[slot]?.image;
    if(!image)return;
    const y=758+i*104;
    g.drawImage(image,2010,y,93,93);
    text(['Альбедо','Нормали','Шероховатость'][i],2126,y+38,21);
    text(image.width+' × '+image.height,2126,y+69,17,muted,'left','monospace');
  });
  section('05','МОДУЛИ КОМПЛЕКТА',924,1140);
  const groups=beast?[
    ['Капюшон','Cowl','ScavengerHood','Rags','Rope'],['Оплечье','ScavengerMantle'],['Челюсть','Mandible','Teeth','Canines','Maxilla'],
    ['Рёбра','Ribs'],['Пояс','ScavengerBelt'],['Полы','ScavengerLappets'],['Когти','Claws'],['Сухожилия','Flexors','Sinew']
  ]:[
    ['Голова','Helmet','Visor','Comms','GuardMask','Breather'],['Броня','Hauberk','Webbing','Pauldrons','Carrier','Cowl','Harness'],
    ['Футболка','Shirt'],['Пояс','Belt'],['Брюки','Pants','Greaves'],['Ботинки','Boots','Treads'],
    ['Клинок','Blade','HonedEdge','Tang','Grip','Rivets','Binding'],['Перчатки','Cuffs','Gloves']
  ];
  const entries=groups.map(([label,...names])=>[label,engine.meshes.filter(m=>names.includes(m.name))])
    .filter(([,meshes])=>meshes.length).slice(0,6);
  entries.forEach(([label,meshes],i)=>{
    const w=Math.min(356,Math.floor(1438/entries.length)),x=924+i*w;
    photo(x,1162,w-9,248,{yaw:24,clip,phase:0},'beauty',meshes);
    text(label,x+w/2,1447,21,muted,'center');
  });
  return board;
}
