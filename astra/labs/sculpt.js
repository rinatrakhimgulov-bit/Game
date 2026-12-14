// Lab only. Apply one continuous bind-space deformation to every visible
// skinned layer. Retain the source attributes for lossless reversibility.
const original = new WeakMap(),
  colors = new WeakMap(),
  skins = new WeakMap();
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function reshape(mesh, d, joints) {
  const geo = mesh.geometry;
  let state = original.get(geo);
  const position = geo.attributes.position;
  if (!state) {
    if (!d.build && !d.jaw) return;
    state = { base: position.array.slice() };
    original.set(geo, state);
  }
  const key = d.jaw + '/' + d.build;
  if (state.key === key) return;
  state.key = key;
  const { base } = state;
  const { waist, shoulder, eye } = joints;
  for (let i = 0; i < base.length; i += 3) {
    const x = base[i],
      y = base[i + 1],
      z = base[i + 2];
    const front = smooth(0.03, 0.094, z);
    const jaw =
      smooth(eye - 0.146, eye - 0.101, y) * (1 - smooth(eye - 0.069, eye - 0.009, y)) * front * d.jaw;
    const cheek = smooth(eye - 0.086, eye - 0.044, y) * (1 - smooth(eye - 0.034, eye, y)) * front * d.jaw;
    const trunk =
      smooth(waist - 0.145, waist + 0.04, y) *
      (1 - smooth(shoulder - 0.025, shoulder + 0.08, y)) *
      (1 - smooth(0.2, 0.33, Math.abs(x))) *
      d.build;
    const upper = smooth(waist + 0.01, shoulder, y);
    position.setXYZ(
      i / 3,
      x * (1 + 0.055 * jaw + 0.021 * cheek + trunk * (0.019 + 0.026 * upper)),
      y,
      z * (1 + trunk * 0.045) + 0.003 * jaw + 0.001 * cheek,
    );
  }
  position.needsUpdate = true;
}
function skin(mat, eye, d) {
  if (!skins.has(mat)) {
    if (!d.scar && d.age === 30 && d.complexion === 'neutral') return;
    const shade = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey() + '-lab-skin-v1';
    const uniforms = {
      labAge: { value: 0 },
      labScar: { value: 0 },
      labEye: { value: eye },
      labTint: { value: mat.color.clone() },
    };
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = function (shader, renderer) {
      shade.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        'varying vec3 labBind;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nlabBind=position;',
        );
      shader.fragmentShader =
        `
        varying vec3 labBind;
        uniform float labAge, labScar, labEye;
        uniform vec3 labTint;
      ` +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 localFace=labBind-vec3(0.,labEye,0.);
        float cheekDistance=abs(localFace.x-.046-.36*localFace.y+.001*sin(localFace.y*210.));
        float mark=(1.-smoothstep(.0008,.0029,cheekDistance))*
          smoothstep(-.068,-.035,localFace.y)*(1.-smoothstep(-.015,.009,localFace.y));
        float foldZone=(1.-smoothstep(.012,.036,abs(abs(localFace.x)-.048)))*
          (1.-smoothstep(.002,.021,abs(localFace.y+.014)));
        float fold=foldZone*pow(max(0.,cos(1460.*(localFace.y+.25*abs(localFace.x)))),4.);
        float faceSide=smoothstep(.072,.105,labBind.z);
        outgoingLight*=labTint*(1.-labAge*faceSide*.29*fold);
        outgoingLight*=mix(vec3(1.),vec3(.69,.31,.25),labScar*mark*faceSide);
        #include <opaque_fragment>`,
        );
    };
    mat.needsUpdate = true;
    skins.set(mat, uniforms);
  }
  const u = skins.get(mat);
  u.labAge.value = Math.max(0, (d.age - 30) / 35);
  u.labScar.value = d.scar ? 1 : 0;
  u.labTint.value.setRGB(
    ...{ neutral: [1, 1, 1], pale: [1.13, 1.08, 1.04], bronze: [0.78, 0.61, 0.51] }[d.complexion],
  );
}
export function artist(d) {
  return (model) => {
    const main = model.getObjectByName('Body');
    if (!main) return;
    const skeleton = main.skeleton;
    const y = (name) =>
      -skeleton.boneInverses[skeleton.bones.findIndex((b) => b.name === name)].elements[13];
    const joints = { waist: y('pelvis'), shoulder: y('upperarm_l'), eye: y('eye_l') };
    for (const mesh of model.children) {
      if (!mesh.isSkinnedMesh || !mesh.visible) continue;
      reshape(mesh, d, joints);
      if (mesh === main) skin(mesh.material, joints.eye, d);
      if (['Crop', 'Undercut', 'Pony', 'Brows'].includes(mesh.name)) {
        const color = mesh.material.color;
        if (!colors.has(mesh)) colors.set(mesh, color.clone());
        const natural = colors.get(mesh);
        color.copy(natural).lerp(natural.clone().setRGB(0.83, 0.82, 0.79), smooth(31, 65, d.age) * 0.82);
      }
    }
  };
}
