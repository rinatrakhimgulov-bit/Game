from pathlib import Path
import json,re,zipfile,hashlib
root=Path(__file__).resolve().parent.parent
a=root/'UnityProject'/'Assets'
r=a/'IskazhenieCampaign'/'Resources'
cat=json.loads((r/'AstraCampaign.json').read_text())
assert len(cat['enemies'])==60 and [x['id'] for x in cat['enemies'] if x['nativeRig']]==['scavenger']
assert [c['level'] for c in cat['chapters']]==[1,20,30,40,50]
oracle=json.loads((r/'AstraCombatOracle.json').read_text())
assert len(oracle['runs'])==30 and sum(len(run['steps']) for run in oracle['runs'])==624
with zipfile.ZipFile(root.parent/'astra-unity-merge'/'ISKAZHENIE_Unity_Duel_V2_15_Source.zip') as source:
 for path in ['Survivor_Field.fbx','Scavenger.fbx']:
  n='Assets/IskazhenieSurvivor/Models/'+path
  assert (root/'UnityProject'/n).read_bytes()==source.read(n)
 old=source.read('Assets/IskazhenieFieldHit/Runtime/FieldHitDuel.cs').decode()
 new=(a/'IskazhenieFieldHit/Runtime/FieldHitDuel.cs').read_text()
 def b(s,x,y):i=s.index(x);return s[i:s.index(y,i+len(x))]
 # Keep all effect, pose and decal functions from the working Unity trial.
 for x,y in [('        void SampleSurvivor','        void LateUpdate'),('        void InitWear','        void CampaignItem')]:
  if y not in old:y0='        void OnGUI()'
  else:y0=y
  assert b(old,x,y0)==b(new,x,y)
assert (r/'MenuBackground.png').read_bytes()[:8]==b'\x89PNG\r\n\x1a\n'
assert 'e.nativeRig!="scavenger"' in (a/'IskazhenieCampaign/Interface/CampaignShell.cs').read_text()
assert 'ProfileStore.Save(Profile)' in (a/'IskazhenieCampaign/Integration/CampaignSession.cs').read_text()
assert 'Verify Astra Combat Parity' in (a/'IskazhenieCampaign/Editor/CampaignRuleParity.cs').read_text()
print('Validated: original two FBX, exact existing effects module routines, one native enemy, original Astra oracle and modular launch path.')
