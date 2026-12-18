from PIL import Image,ImageDraw,ImageFont
import json,math
r=json.load(open('rig-preview.json')); old=json.load(open('../unity-duel-straight-support/rig-preview.json'))
x=r['01-ready']; print('idle wrist retraction (mm):',round(x['left_hand_delta'][1]*1000,1));print('right forefoot apex (mm):',x['boot_edit'])
assert x['boot_edit']['changed_vertices']>500
assert -25<x['boot_edit']['apex_after_mm']<-8
assert x['left_hand_delta'][1]>.065
assert max(abs(y-.085) for s in 'lr' for y,_ in x['heel_toe_z'][s])<.007
assert abs(x['feet']['r']['angle_deg']-175.5)<.9
assert abs(x['feet']['l']['angle_deg']-153)<.9
for k in ('hip','blade_base','blade_direction'):
 assert math.dist(r['03-contact'][k],old['03-contact'][k])<.001
assert math.hypot(*r['03-contact']['left_hand_delta'])<.001
w,h=450,480;c=Image.new('RGB',(3*w,h+35),'#132031')
d=ImageDraw.Draw(c); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15)
for i,(folder,n,title) in enumerate([('../unity-duel-straight-support','01-ready','Было'),('.','01-ready','Стало: левая рука ближе к боку'),('.','02-boot-close','Правый ботинок: новая форма носка')]):
    c.paste(Image.open(folder+'/'+n+'.png').convert('RGB'),(i*w,0));d.text((i*w+14,h+9),title,fill='white',font=f)
c.save('Boot_And_Hand_Preview.jpg',quality=92)
