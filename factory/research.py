"""Common U1 entry for preserved native research tools. Never installs candidates."""
from pathlib import Path
import argparse
import json
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
MANIFEST=ROOT/'factory/native_tools.json'

def registry():
    m=json.loads(MANIFEST.read_text(encoding='utf-8'))
    assert m['schema']=='astra.native-tools.v1'
    return {t['id']:t for t in m['tools']}

def safe_output(value):
    p=Path(value).resolve()
    for protected in ('astra','factory','.git','game'):
        if p.is_relative_to(ROOT/protected):
            raise ValueError('Choose an output outside engine source and asset directories')
    if p.exists():
        raise ValueError('Choose a new output path: '+str(p))
    return p

def body_audit(args):
    p=argparse.ArgumentParser(description='Read-only body deformation audit on current U1 assets')
    p.add_argument('--out',required=True,type=Path)
    p.add_argument('--sex',choices=['male','female','both'],default='both')
    a=p.parse_args(args)
    out=safe_output(a.out)
    # The historical source stays byte-identical. Bind its old root before running it.
    source=ROOT/registry()['body-audit']['source']
    original=source.read_text(encoding='utf-8')
    old="ROOT=Path(__file__).resolve().parent/'Game-M9'"
    assert original.count(old)==1, 'Unexpected archive root contract'
    sys.path.insert(0,str(ROOT/'astra/tools'))
    namespace={'__name__':'astra_recovered_audit','__file__':str(source)}
    exec(compile(original.replace(old,"ROOT=Path(__file__).resolve().parents[2]"),str(source),'exec'),namespace)
    report=[namespace['audit'](sex) for sex in (('male','female') if a.sex=='both' else (a.sex,))]
    out.mkdir(parents=True,exist_ok=False)
    (out/'body_audit.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n',encoding='utf-8')
    print(json.dumps({'status':'diagnostic_only','output':str(out/'body_audit.json'),'subjects':len(report)}))
    return 0

def prepare_recipe(args):
    p=argparse.ArgumentParser(description='Stage a research recipe using current U1 source paths')
    p.add_argument('sex',choices=['male','female'])
    p.add_argument('--prop',type=Path,default=ROOT/'astra/assets/weapons/field_cleaver.glb')
    p.add_argument('--out',required=True,type=Path)
    a=p.parse_args(args)
    out=safe_output(a.out)
    prop=a.prop.resolve()
    if not prop.is_file() or prop.suffix.lower()!='.glb':
        p.error('Existing GLB prop required')
    chains={k:[f'{k}_{i:02d}_r' for i in range(1,4)] for k in ('index','middle','pinky','ring','thumb')}
    pos,rotation=([-0.031731,-0.06949,0.082067],[0.420639,-0.168766,-0.313389,0.834487]) if a.sex=='male' else ([-0.024558,-0.067604,0.063441],[0.455589,-0.154373,-0.320745,0.815923])
    recipe={'family':'human','source':a.sex,'body':'Body','hand':'hand_r','prop':str(prop),'grip':'Grip','clips':['GuardBlade','HighBlade','DownBlade'],'samples':3,'maxAngleDeg':25,'maxShiftMm':20,'pads':{k:[v[-1]] for k,v in chains.items()},'fingerChains':chains,'socket':{'bone':'hand_r','position':pos,'rotation':rotation}}
    out.parent.mkdir(parents=True,exist_ok=True)
    with out.open('x',encoding='utf-8') as f:json.dump(recipe,f,indent=2)
    print(json.dumps({'status':'staged_recipe','path':str(out),'notice':'S4.2 original human socket seeds, not accepted grasps'}))
    return 0

def main(argv=None):
    argv=list(sys.argv[1:] if argv is None else argv)
    tools=registry()
    if not argv or argv[0] in ('-h','--help','list'):
        print(json.dumps({'engine':'U1','tools':list(tools.values()),'commands':['list','prepare-recipe','doctor']},ensure_ascii=False,indent=2))
        return 0
    if argv[0]=='doctor':
        for name in tools:
            code=subprocess.call([sys.executable,str(Path(__file__).resolve()),name,'--help'])
            if code:return code
        print('Native research launcher: all eight entrypoints reachable')
        return 0
    name,*args=argv
    if name=='prepare-recipe':return prepare_recipe(args)
    if name not in tools:raise ValueError('Unknown research tool: '+name)
    if name=='body-audit':return body_audit(args)
    if not any(a in ('--help','-h') for a in args):
        if name=='grip-inspect':
            if len(args)!=3:raise ValueError('Expected recipe report output JSON')
            safe_output(args[2])
        else:
            if '--out' not in args or args.index('--out')+1==len(args):raise ValueError('Explicit --out required')
            safe_output(args[args.index('--out')+1])
    # Preserve the caller's relative recipe paths; native module resolves input paths.
    return subprocess.call([sys.executable,str(ROOT/tools[name]['source']),*args])

if __name__=='__main__':
    try:sys.exit(main())
    except (ValueError,OSError) as exc:
        print(json.dumps({'status':'blocked','reason':str(exc)},ensure_ascii=False),file=sys.stderr)
        sys.exit(1)
