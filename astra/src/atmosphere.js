// Atmosphere A1: opt-in real-time lighting for the existing transparent 3D arena.
 // No changes to geometry, animation, wardrobe, textures, or the game background.
import * as T from 'three';

export const atmospherePresets = Object.freeze({
  clinic: Object.freeze({
    key: '#a8e7ff', keyPower: 2.2, rim: '#ff596b', rimPower: 2.8,
    back: '#6984b3', backPower: 0.85, sky: '#8faec9', ground: '#3e4651',
    ambient: 0.7, environment: 0.36, exposure: 1.08,
    local: '#73eaff', localPower: 2.5, shadowOpacity: 0.32
  })
});

export function atmosphereOptions(search) {
  const params = new URLSearchParams(search);
  const preset = params.get('atmosphere');
  if (!Object.hasOwn(atmospherePresets, preset)) return null;
  return { preset, quality: params.get('quality') === 'mobile' ? 'mobile' : 'high' };
}

export function createAtmosphere(renderer, scene, lights) {
  const { hemi, key, back, rim } = lights;
  const initial = {
    hemi: hemi.intensity, sky: hemi.color.clone(), ground: hemi.groundColor.clone(),
    key: key.intensity, rim: rim.intensity, back: back.intensity,
    backColor: back.color.clone(), environment: scene.environmentIntensity,
    toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure,
    shadows: renderer.shadowMap.enabled, shadowType: renderer.shadowMap.type, cast: key.castShadow
  };
  const accent = new T.PointLight(0x73eaff, 0, 5, 2);
  accent.position.set(-2.2, 1.3, 1.1);
  const catcher = new T.Mesh(new T.PlaneGeometry(12, 12),
    new T.ShadowMaterial({ color: 0x000000, opacity: 0.32, depthWrite: false }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = 0.001;
  catcher.receiveShadow = true;
  catcher.visible = false;
  scene.add(catcher);
  const saved = new Map();
  let active = false;
  function reset() {
    if (!active) return;
    for (const [mesh, flags] of saved) {
      mesh.castShadow = flags[0];
      mesh.receiveShadow = flags[1];
    }
    saved.clear();
    hemi.intensity = initial.hemi;
    hemi.color.copy(initial.sky);
    hemi.groundColor.copy(initial.ground);
    key.color.copy(initial.keyColor);
    rim.color.copy(initial.rimColor);
    key.intensity = initial.key;
    rim.intensity = initial.rim;
    back.intensity = initial.back;
    back.color.copy(initial.backColor);
    scene.environmentIntensity = initial.environment;
    renderer.toneMapping = initial.toneMapping;
    renderer.toneMappingExposure = initial.exposure;
    renderer.shadowMap.enabled = initial.shadows;
    renderer.shadowMap.type = initial.shadowType;
    key.castShadow = initial.cast;
    accent.removeFromParent();
    accent.intensity = 0;
    catcher.visible = false;
    active = false;
  }
  function apply(options, actors = []) {
    reset();
    if (!options) return;
    const p = atmospherePresets[options.preset];
    if (!p) throw Error('Unknown atmosphere preset');
    initial.keyColor = key.color.clone();
    initial.rimColor = rim.color.clone();
    active = true;
    key.color.set(p.key); key.intensity = p.keyPower;
    rim.color.set(p.rim); rim.intensity = p.rimPower;
    back.color.set(p.back); back.intensity = p.backPower;
    hemi.color.set(p.sky); hemi.groundColor.set(p.ground); hemi.intensity = p.ambient;
    scene.environmentIntensity = p.environment;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = p.exposure;
    accent.color.set(p.local); accent.intensity = p.localPower;
    scene.add(accent);
    const shadows = options.quality === 'high';
    renderer.shadowMap.enabled = shadows;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    key.castShadow = shadows;
    catcher.visible = shadows;
    catcher.material.opacity = p.shadowOpacity;
    if (shadows) {
      Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.1, far: 18 });
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.00015;
      key.shadow.normalBias = 0.02;
      for (const actor of actors) actor?.traverse(mesh => {
        if (!mesh.isMesh) return;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        // Exclude the existing soft-shadow sprite, diagnostics and blended effects.
        if (!materials.every(m => m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && !m.transparent)) return;
        saved.set(mesh, [mesh.castShadow, mesh.receiveShadow]);
        mesh.castShadow = true; mesh.receiveShadow = true;
      });
    }
  }
  return { apply, reset, accent, catcher };
}
