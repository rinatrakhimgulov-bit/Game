from pathlib import Path
import gzip, hashlib, io, re, tarfile, uuid
p=Path(__file__).resolve().parent
prior=p.parent/'unity-duel-screen-stance'
source=(prior/'DuelPreview.cs').read_text()
s=source
def rep(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
rep('        float heroSupportOpenYaw;','''        float heroSupportOpenYaw;
        float heroSoleLiftL,heroSoleLiftR;
        bool heroGroundCalibration;''')
rep('''                heroLowerPositions[i]=bone.localPosition;heroLowerRotations[i]=bone.localRotation;
            }
        }
        static float HeroUnwind''','''                heroLowerPositions[i]=bone.localPosition;heroLowerRotations[i]=bone.localRotation;
            }
            CalibrateHeroSoles();
        }
        static float HeroUnwind''')
rep('float sway=Mathf.Sin(age*1.52f)*idle;','float sway=heroGroundCalibration?0f:Mathf.Sin(age*1.52f)*idle;')
rep('float crossSway=Mathf.Sin(age*1.17f+.55f)*idle;','float crossSway=heroGroundCalibration?0f:Mathf.Sin(age*1.17f+.55f)*idle;')
rep('''            var spread=forward*.10f+outwardFoot*.025f;
            // Keep the rear support at the old anchor. The lead foot starts wider and
            // only travels once it leaves the floor; the old contact anchor is exact.
            var swing=forward*(.32f*lead)+spread*(1f-lead)+Vector3.up*lift;
            var drive=forward*(.014f+.085f*(1f-body)+.17f*body+.012f*sway)+side*(.011f*crossSway)
                -outwardFoot*(.023f*(1f-body))
                +Vector3.up*(-.003f*(1f-body)-.074f*body-.005f*Mathf.Abs(sway)+.008f*(1f-lead));''',
    '''            var spread=forward*.161f+outwardFoot*.025f;
            var swing=forward*(.32f*lead)+spread*(1f-lead)+Vector3.up*lift;
            // These relaxed offsets were fit against the reference's hip/knee/ankle
            // profile. The scene keeps the original strike contact unchanged.
            var drive=forward*(.014f+.076f*(1f-body)+.17f*body+.006f*sway)+side*(.006f*crossSway)
                +outwardFoot*(.037f*(1f-lead))
                +Vector3.up*(.008f*(1f-body)-.074f*body-.003f*Mathf.Abs(sway)+Mathf.Min(heroSoleLiftL,heroSoleLiftR)*(1f-lead));''')
rep('float roll=3.2f*relaxed;','float roll=-2f*relaxed;')
rep('''            // Lead foot turns in the air. The rear pivots around its planted anchor.
            var poleL''','''            var rightBase=neutralR-outwardFoot*(.035f*relaxed)-forward*(.003f*relaxed);
            var leftTarget=neutralL;
            var rightTarget=rightBase;
            leftTarget=leftTarget+Vector3.up*(heroSoleLiftL*relaxed);
            rightTarget=rightTarget+Vector3.up*(heroSoleLiftR*relaxed);
            var poleL''')
assert s.count('swing,drive,neutralL,neutralR,yaw,roll')==3
s=s.replace('swing,drive,neutralL,neutralR,yaw,roll','swing,drive,leftTarget,rightTarget,yaw,roll')
rep('heroSupportOpenYaw=Mathf.Clamp(Vector3.SignedAngle(forward,screen,Vector3.up),-90f,90f)*(12f/90f);','heroSupportOpenYaw=Mathf.Clamp(Vector3.SignedAngle(forward,screen,Vector3.up),-90f,90f)*(43f/90f);')
rep('''            heroRelaxedPoleL=Quaternion.AngleAxis(.68f*relaxedYawL,Vector3.up)*heroRestPoleL;
            heroRelaxedPoleR=Quaternion.AngleAxis(.68f*relaxedYawR,Vector3.up)*heroRestPoleR;''',
    '''            float cameraSide=Mathf.Sign(heroSupportOpenYaw);
            heroRelaxedPoleL=Quaternion.AngleAxis(.68f*relaxedYawL-16f*cameraSide,Vector3.up)*heroRestPoleL;
            heroRelaxedPoleR=Quaternion.AngleAxis(.68f*relaxedYawR+25f*cameraSide,Vector3.up)*heroRestPoleR;''')
rep('+.9f*heroSupportOpenYaw*neutral','-.47f*heroSupportOpenYaw*neutral')
a=s.index('        void ApplyHeroFocus')
s=s[:a]+'''        struct SoleProbe {
            public float heel,toe,heelAlong,toeAlong;
            public int heelCount,toeCount;
            public bool valid { get {return heelCount>=8&&toeCount>=8&&toeAlong-heelAlong>.045f;} }
        }
        static SoleProbe ProbeSole(Vector3[] vertices,Transform foot,Transform toeBone,Transform mesh,
            SoleProbe probe){
            var ankle=foot.position;
            var axis=Vector3.ProjectOnPlane(toeBone.position-ankle,Vector3.up);
            float length=axis.magnitude;
            if(length<.025f)return probe;
            axis/=length;
            var side=Vector3.Cross(Vector3.up,axis);
            foreach(var local in vertices){
                var world=mesh.TransformPoint(local);
                var delta=world-ankle;
                if(delta.y>-.025f||delta.y<-.31f||Mathf.Abs(Vector3.Dot(delta,side))>.095f)continue;
                float along=Vector3.Dot(delta,axis);
                if(along>=-.105f&&along<.015f){
                    if(probe.heelCount++==0||world.y<probe.heel){probe.heel=world.y;probe.heelAlong=along;}
                }else if(along>=length*.52f&&along<=length+.07f){
                    if(probe.toeCount++==0||world.y<probe.toe){probe.toe=world.y;probe.toeAlong=along;}
                }
            }
            return probe;
        }
        static Quaternion LevelSole(Quaternion q,SoleProbe sample,Transform foot,Transform toeBone){
            if(!sample.valid)return q;
            var axis=Vector3.ProjectOnPlane(toeBone.position-foot.position,Vector3.up).normalized;
            float pitch=Mathf.Atan2(sample.toe-sample.heel,sample.toeAlong-sample.heelAlong)*Mathf.Rad2Deg;
            return Quaternion.AngleAxis(Mathf.Clamp(pitch,-11f,11f),Vector3.Cross(Vector3.up,axis))*q;
        }
        static float SoleFloorOffset(float groundLevel,SoleProbe sample){
            if(!sample.valid)return 0f;
            float heel=sample.heel,toe=sample.toe;
            return Mathf.Clamp(groundLevel-Mathf.Min(heel,toe)+.001f,-.045f,.045f);
        }
        void CalibrateHeroSoles(){
            var floor=GameObject.Find("Arena floor");
            var floorRenderer=floor?floor.GetComponent<Renderer>():null;
            var toeL=Bone(hero,"ball_l");var toeR=Bone(hero,"ball_r");
            if(!floorRenderer||!toeL||!toeR)return;
            var meshes=hero.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            if(meshes.Length==0)return;
            var snapshot=new Mesh();
            var initL=heroRelaxedLRotation;var initR=heroRelaxedRRotation;
            heroGroundCalibration=true;
            try {
                for(int pass=0;pass<3;pass++){
                    ApplyHeroStep(0f,false);
                    SoleProbe left=new SoleProbe(),right=new SoleProbe();
                    foreach(var renderer in meshes){
                        if(!renderer||!renderer.sharedMesh)continue;
                        renderer.BakeMesh(snapshot,false);
                        var vertices=snapshot.vertices;
                        left=ProbeSole(vertices,footL,toeL,renderer.transform,left);
                        right=ProbeSole(vertices,footR,toeR,renderer.transform,right);
                    }
                    if(pass<2){
                        heroRelaxedLRotation=LevelSole(heroRelaxedLRotation,left,footL,toeL);
                        heroRelaxedRRotation=LevelSole(heroRelaxedRRotation,right,footR,toeR);
                    }else {
                        float floorY=floorRenderer.bounds.max.y;
                        heroSoleLiftL=SoleFloorOffset(floorY,left);
                        heroSoleLiftR=SoleFloorOffset(floorY,right);
                        if(!left.valid)heroRelaxedLRotation=initL;
                        if(!right.valid)heroRelaxedRRotation=initR;
                    }
                }
            }catch(System.Exception ex){
                heroRelaxedLRotation=initL;heroRelaxedRRotation=initR;
                heroSoleLiftL=0f;heroSoleLiftR=0f;
                Debug.LogWarning("Survivor sole calibration unavailable: "+ex.Message);
            }finally{
                heroGroundCalibration=false;
                Destroy(snapshot);
                heroStage.position=heroRestRoot;
                Pose(hero,centerSlash,0f);
            }
        }
'''+s[a:]
for a,b in [('        void LateUpdate','        static float UiScale'),('        void InitFoeStep','        void ApplyReferenceTorso'),
            ('        void PoseHeroDirect','        void CalibrateHeroFocusAndFeet'),('        void ApplyHeroFocus','        void OnGUI')]:
    assert source.split(a,1)[1].split(b,1)[0]==s.split(a,1)[1].split(b,1)[0],a
(p/'DuelPreview.cs').write_text(s)
def sha(v):return hashlib.sha256(v.encode()).hexdigest()
v=(prior/'InstallScreenStance.cs').read_text().replace('InstallScreenStance','InstallReferenceGrounded').replace('ScreenStanceUpdate','ReferenceGroundedUpdate').replace('Screen Stance','Reference Grounded').replace('screen-stance','reference-grounded')
v=re.sub(r'const string After="[^"]+";',f'const string After="{sha(s)}";',v)
alt=(p.parent/'unity-duel-direct-strike/DuelPreview.cs').read_text()
v=re.sub(r'static readonly string\[\] Bases=.*;', 'static readonly string[] Bases={"'+sha(source)+'","'+sha(alt)+'"};',v)
v=v.replace('not the verified Direct Strike version','not a verified Screen Stance or Direct Strike version')
(p/'InstallReferenceGrounded.cs').write_text(v)
paths={'Assets/Iskazhenie/Editor/InstallReferenceGrounded.cs':v.encode(),
       'Assets/Iskazhenie/ReferenceGroundedUpdate/DuelPreview.txt':s.encode()}
dest=p/'ISKAZHENIE_Reference_Grounded.unitypackage'
def add(tar,name,data):
    inf=tarfile.TarInfo(name);inf.size=len(data);inf.mode=0o644;tar.addfile(inf,io.BytesIO(data))
with dest.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz,tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
    for path,data in sorted(paths.items()):
        g=uuid.uuid5(uuid.NAMESPACE_URL,'iskazhenie-reference-grounded-v1:'+path).hex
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
print(dest.name,dest.stat().st_size,sha(source)[:12],sha(s)[:12])
