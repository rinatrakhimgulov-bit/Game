from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
here=Path(__file__).resolve().parent
prior=here.parent/'unity-duel-ready'
original=(prior/'DuelPreview.cs').read_text()
s=original
def rep(old,new):
    global s
    assert s.count(old)==1,old
    s=s.replace(old,new)
# Keep the already-tested foot landing window and phase of the hit.
rep('forward*(.38f*lead+.047f*adjust)','forward*(.32f*lead+.047f*adjust)')
rep('-.027f*HeroCoil(p)','-.068f*HeroCoil(p)')
rep('+.20f*body+.025f*sway','+.17f*body+.025f*sway')
rep('-.124f*body-.008f*Mathf.Abs(sway)','-.074f*body-.008f*Mathf.Abs(sway)-.009f*HeroCoil(p)')
for side in ('L','R'):
    rep(f'.48f*yaw{side}',f'.68f*yaw{side}')
rep('float pitch=7f+15f*load+4f*release+1.15f*breathe;', 'float pitch=9f+12f*load+4f*release-2f*coil+1.15f*breathe;')
rep('(-6f*neutral-16f*coil+17f*release)','(-8f*neutral-19f*coil+19f*release)')
rep('''            TurnWorld(heroNeck,Vector3.up,heroTurnSign*(10f*coil-11f*release));
            TurnWorld(heroNeck,leanAxis,-4.2f*load-.9f*breathe);''',
    '            // The final look pass owns the neck; do not stack a second correction here.')
rep('''            float l=Mathf.Clamp01(.84f*calm+.70f*coil);
            float free=1f-StepRamp(StepPhase(p,.235f,.312f))*(1f-StepRamp(StepPhase(p,.62f,.92f)));
            float r=Mathf.Clamp01(.86f*calm+.85f*coil)*free;
            var lead=heroShoulderL.position+forward*(.275f+.055f*coil)-Vector3.up*(.245f-.025f*coil)-side*.08f;
            var chamber=heroShoulderR.position-forward*(.045f+.265f*coil)-Vector3.up*(.365f-.16f*coil)+side*(.09f+.015f*coil);''',
    '''            float l=Mathf.Clamp01(.64f*calm+.52f*coil+.42f*release);
            float chamberBlend=StepRamp(StepPhase(p,.20f,.30f));
            float r=Mathf.Clamp01(.64f*calm+.74f*coil)*(1f-chamberBlend);
            r=Mathf.Max(r,.64f*calm*StepRamp(StepPhase(p,.66f,.96f)));
            // The free hand draws back as the chest opens. The weapon arm goes back
            // to the authored clip before impact so the contact key and grip survive.
            var lead=heroShoulderL.position+forward*(.258f+.022f*coil-.385f*release)
                -Vector3.up*(.202f+.035f*release)-side*.10f;
            var chamber=heroShoulderR.position-forward*(.07f+.205f*coil)
                -Vector3.up*(.335f-.14f*coil)+side*(.11f+.015f*coil);''')
rep('46f*weight','22f*weight')
rep('.20f+.31f*prepared+.16f*strike','.28f+.17f*prepared+.10f*strike')
rep('Quaternion.identity,delta,36f','Quaternion.identity,delta,33f')
(here/'DuelPreview.cs').write_text(s)
before=hashlib.sha256(original.encode()).hexdigest()
after=hashlib.sha256(s.encode()).hexdigest()
old=(prior/'InstallCombatReady.cs').read_text()
installer=old.replace('InstallCombatReady','InstallWeightedStrike').replace('CombatReadyUpdate','WeightedStrikeUpdate').replace('Combat Ready','Weighted Strike').replace('combat-ready','weighted-strike')
installer=re.sub(r'^        const string Alternate=.*\n','',installer,flags=re.M)
installer=installer.replace('before!=Before&&before!=Alternate','before!=Before').replace('verified Focus and Feet or Reference Strike base','verified Combat Ready base')
for key,value in [('Before',before),('After',after)]:
    installer=re.sub(fr'const string {key}="[^"]+";',f'const string {key}="{value}";',installer)
(here/'InstallWeightedStrike.cs').write_text(installer)
paths={'Assets/Iskazhenie/Editor/InstallWeightedStrike.cs':installer.encode(),'Assets/Iskazhenie/WeightedStrikeUpdate/DuelPreview.txt':s.encode()}
dest=here/'ISKAZHENIE_Weighted_Strike.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644
    tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-weighted-strike-v1:'+path).hex
        d=tarfile.TarInfo(g);d.type=tarfile.DIRTYPE;d.mode=0o755;tar.addfile(d)
        add(tar,g+'/pathname',path.encode());add(tar,g+'/asset.meta',f'fileFormatVersion: 2\nguid: {g}\n'.encode())
        add(tar,g+'/asset',data)
with tarfile.open(dest,mode='r:gz') as tar:
    found={}
    for m in tar.getmembers():
        if m.name.endswith('/pathname'):
            name=tar.extractfile(m).read().decode()
            found[name]=tar.extractfile(m.name.split('/')[0]+'/asset').read()
    assert found==paths
assert before!=after
for a,b in [('        void ResetFight','        void InitHeroStep'),('        void InitFoeStep','        void ApplyReferenceTorso'),('        void ApplyFoeIdle','        void OnGUI'),('        void LateUpdate','        static float UiScale'),('        static float HeroClipPhase','        void ApplyReadyArms')]:
    assert original.split(a,1)[1].split(b,1)[0]==s.split(a,1)[1].split(b,1)[0],a
print(dest.name,dest.stat().st_size,'base',before[:12],'updated',after[:12])
