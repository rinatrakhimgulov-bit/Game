"""Generate an original short nonverbal creature reaction. No recordings used."""
import base64,math,random,struct,textwrap,wave
from pathlib import Path
p=Path(__file__).resolve().parent
sample_rate=24000
duration=.43
def smooth(t,a,b):
 q=max(0,min(1,(t-a)/(b-a)))
 return q*q*(3-2*q)
def render():
 rng=random.Random(34087)
 phase=slow=last=.0
 states=[[0,0] for _ in range(3)]
 signal=[]
 for i in range(round(sample_rate*duration)):
  t=i/sample_rate
  lift=smooth(t,.014,.101)
  slump=smooth(t,.12,.387)
  pitch=(145+117*lift-155*slump)*(1+.045*math.sin(2*math.pi*27*t))
  old=phase
  phase=(phase+pitch/sample_rate)%1
  if phase<old:slow=1-slow
  pulse=(math.sin(math.pi*min(1,phase/.57))**1.8 if phase<.57 else 0)*(.70+.30*slow)
  noise=rng.uniform(-1,1)
  pressure=(pulse-last)*4.2
  last=pulse
  source=pressure+.19*noise*(.7+.3*lift)
  formants=((705-242*slump,380,.81),(1545-583*slump,504,.52),(2490-634*slump,670,.18))
  voice=.17*math.sin(2*math.pi*phase)*(.65+.35*slow)
  for state,(freq,bw,gain) in zip(states,formants):
   r=math.exp(-math.pi*bw/sample_rate)
   y=2*r*math.cos(2*math.pi*freq/sample_rate)*state[0]-r*r*state[1]+(1-r)*source
   state[:]=[y,state[0]]
   voice+=gain*y
  env=smooth(t,0,.025)*(1-smooth(t,.158,.421))
  flutter=.83+.17*math.sin(2*math.pi*(19*t+17*t*t))
  signal.append(math.tanh(voice*1.72)*env*flutter)
 scale=.85/max(map(abs,signal))
 return bytes(max(1,min(255,round(128+math.copysign(math.sqrt(abs(v*scale))*127,v)))) for v in signal)
def decode(raw):
 return [math.copysign(((x-128)/127)**2,x-128) for x in raw]
if __name__=='__main__':
 raw=render()
 with wave.open('/tmp/Iskazhenie_Cry_Preview.wav','wb') as w:
  w.setparams((1,2,sample_rate,0,'NONE','not compressed'))
  w.writeframes(struct.pack('<'+'h'*len(raw),*(round(v*32767) for v in decode(raw))))
 text=base64.b64encode(raw).decode('ascii')
 (p/'cry_payload.txt').write_text('\n'.join('            "'+line+'"' for line in textwrap.wrap(text,120)))
 print(len(raw),'samples',duration,'seconds')
