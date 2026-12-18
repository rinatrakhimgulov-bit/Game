from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
bases={'Weighted':p.parent/'unity-duel-weighted-strike','Ready':p.parent/'unity-duel-ready'}
def sha(s): return hashlib.sha256(s.encode()).hexdigest()
dest=p/'ISKAZHENIE_Authored_Wrists.unitypackage'
paths={}; hashes={}
for key,prior in bases.items():
    orig=(prior/'DuelPreview.cs').read_text()
    s=orig
    def rep(a,b):
        global s
        assert s.count(a)==1,a
        s=s.replace(a,b)
    rep('                    ApplyReadyArms(heroPhase);','                    if(heroAttacks)ApplyReadyArms(heroPhase);')
    if key=='Weighted':
        rep('''            float calm=1f-Mathf.Max(coil,load,release);
            float l=Mathf.Clamp01(.64f*calm+.52f*coil+.42f*release);
            float chamberBlend=StepRamp(StepPhase(p,.20f,.30f));
            float r=Mathf.Clamp01(.64f*calm+.74f*coil)*(1f-chamberBlend);
            r=Mathf.Max(r,.64f*calm*StepRamp(StepPhase(p,.66f,.96f)));''',
            '''            float l=Mathf.Clamp01(.52f*coil+.42f*release);
            float chamberBlend=StepRamp(StepPhase(p,.20f,.30f));
            float r=Mathf.Clamp01(.74f*coil)*(1f-chamberBlend);''')
    else:
        rep('''            float calm=1f-Mathf.Max(coil,load,release);
            float l=Mathf.Clamp01(.84f*calm+.70f*coil);
            float free=1f-StepRamp(StepPhase(p,.235f,.312f))*(1f-StepRamp(StepPhase(p,.62f,.92f)));
            float r=Mathf.Clamp01(.86f*calm+.85f*coil)*free;''',
            '''            float l=Mathf.Clamp01(.70f*coil);
            float free=1f-StepRamp(StepPhase(p,.235f,.312f));
            float r=Mathf.Clamp01(.85f*coil)*free;''')
    rep('float coil=HeroCoil(p),load=HeroLoad(p),release=HeroUnwind(p);','float coil=HeroCoil(p),release=HeroUnwind(p);' if key=='Weighted' else 'float coil=HeroCoil(p);')
    rep('            var originalWristRotation=wrist.rotation;\n','')
    rep(f'            wrist.rotation=Quaternion.RotateTowards(wrist.rotation,originalWristRotation,{22 if key=="Weighted" else 46}f*weight);','            // Keep the clip-authored wrist local rotation under the repositioned forearm.')
    # Nothing outside the arm override and its call site may differ.
    old_prefix,old_tail=orig.split('        void ApplyReadyArms',1)
    new_prefix,new_tail=s.split('        void ApplyReadyArms',1)
    assert old_prefix==new_prefix.replace('if(heroAttacks)ApplyReadyArms','ApplyReadyArms')
    assert old_tail.split('        void CalibrateHeroFocusAndFeet',1)[1]==new_tail.split('        void CalibrateHeroFocusAndFeet',1)[1]
    hashes[key]=(sha(orig),sha(s))
    (p/f'DuelPreview.{key}.cs').write_text(s)
    paths[f'Assets/Iskazhenie/AuthoredWristsUpdate/DuelPreview.{key}.txt']=s.encode()
old=(bases['Weighted']/'InstallWeightedStrike.cs').read_text()
v=old.replace('InstallWeightedStrike','InstallAuthoredWrists').replace('WeightedStrikeUpdate','AuthoredWristsUpdate').replace('Weighted Strike','Authored Wrists').replace('weighted-strike','authored-wrists')
v=re.sub(r'        const string (Payload|Before|After)=.*\n','',v)
k=v.index('        static string Hash')
decl='        const string Payload="Assets/Iskazhenie/AuthoredWristsUpdate/DuelPreview.";\n'
for key,h in hashes.items():
    decl+=f'        const string Before{key}="{h[0]}",After{key}="{h[1]}";\n'
v=v[:k]+decl+v[k:]
v=v.replace('            var payload=Path.Combine(root,Payload);\n','')
a=v.index('                if(before==After)')
b=v.index('                string backup=',a)
v=v[:a]+'''                if(before==AfterWeighted||before==AfterReady){Debug.Log("Authored Wrists is already installed.");return;}
                bool weighted=before==BeforeWeighted;
                if(!weighted&&before!=BeforeReady){
                    EditorUtility.DisplayDialog("Authored Wrists","DuelPreview is not a verified Weighted Strike or Combat Ready source. Nothing was changed.","OK");return;
                }
                string next=File.ReadAllText(Path.Combine(root,Payload+(weighted?"Weighted":"Ready")+".txt"));
                if(Hash(next)!=(weighted?AfterWeighted:AfterReady))throw new InvalidOperationException("The update file is incomplete.");
'''+v[b:]
(p/'InstallAuthoredWrists.cs').write_text(v)
paths['Assets/Iskazhenie/Editor/InstallAuthoredWrists.cs']=v.encode()
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-authored-wrists-v1:'+path).hex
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
print(dest.name,dest.stat().st_size,{k:[x[:12] for x in h] for k,h in hashes.items()})
