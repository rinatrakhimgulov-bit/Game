import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Each region is a replacement mesh including its exposed skin, never stacked.
const bodies = { lightArmor: 'Casual2', tacticalArmor: 'Adventurer', aegisArmor: 'Swat' };
const blades = { basicBlade: 'knife', pulseBlade: 'dagger' };
export function wardrobe({ sex, equipment: e }) {
  if (
    sex !== 'male' ||
    Object.entries(e).some(
      ([slot, id]) =>
        id &&
        !{
          armor: Object.keys(bodies),
          weapon: Object.keys(blades),
          head: ['survivor_head', 'r10_headset'],
          legs: ['survivor_legs'],
          hands: ['survivor_hands'],
          feet: ['survivor_feet'],
        }[slot]?.includes(id),
    )
  )
    return null;
  return {
    parts: [
      (bodies[e.armor] || 'Beach') + '_Body',
      (e.head ? 'Swat' : 'Adventurer') + '_Head',
      (e.legs ? 'Swat' : 'Adventurer') + '_Legs',
      (e.feet ? 'Swat' : 'Adventurer') + '_Feet',
    ],
    gloves: !!e.hands,
    cape: e.armor === 'aegisArmor',
    blade: blades[e.weapon],
  };
}

const palette = {
  Hair: 0x372c28,
  Skin: 0xc78660,
  Eyebrows: 0x271f1a,
  LightBrown: 0x687065,
  Brown: 0x49453e,
  Brown2: 0x272925,
  Grey: 0x483e35,
  Black: 0x25282b,
  Green: 0x63533c,
  LightGreen: 0xc77a35,
  Swat: 0x425968,
  Swat_Black: 0x232933,
  Visor: 0xe7953e,
};
const infected = {
  Skin: 0x71777c,
  Red: 0x311a21,
  Red_Dark: 0x541e19,
  Eye: 0xff5420,
  Black: 0x26202a,
  White: 0x762e22,
  LightBlue: 0x39313a,
  Earrings: 0xe85c21,
};
function style(mesh, enemy, gloves) {
  const mat = (mesh.material = mesh.material.clone());
  const key = mat.name.split('_').slice(2).join('_');
  const color = (enemy ? infected : palette)[key];
  if (color) mat.color.setHex(color);
  mat.roughness = 0.78;
  if (!enemy && mat.name.endsWith('_Body_Skin')) {
    // All five source bodies share the same T-pose. Dye the entire hand
    // including fingers without a second skin layer or modified joint weights.
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.gloves = gloves;
      shader.vertexShader =
        'varying float distanceFromSpine;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ndistanceFromSpine=abs(position.x);',
        );
      shader.fragmentShader =
        'uniform bool gloves; varying float distanceFromSpine;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          if(gloves && distanceFromSpine>.59)
            diffuseColor.rgb = distanceFromSpine<.61 ? vec3(.54,.18,.04) : vec3(.023,.026,.031);
        `,
        );
    };
  }
  if (key === 'Visor' || (enemy && key === 'Eye')) {
    mat.emissive.copy(mat.color).multiplyScalar(enemy ? 3 : 0.58);
    mat.roughness = 0.28;
  }
  if (key === 'Visor') {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying float height;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nheight=position.y;',
        );
      shader.fragmentShader =
        'varying float height;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
          float line = smoothstep(.001,.012, abs(height-1.685));
          vec3 amber = mix(vec3(1.,.51,.13), vec3(.098,.033,.004), line);
          diffuseColor.rgb *= smoothstep(1.68,1.76,height);
          totalEmissiveRadiance = amber;
        `,
        );
    };
  }
  if (enemy && key === 'Skin') {
    // Animate fissures in bind space so they move with the skin.
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 rest;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrest=position;');
      shader.fragmentShader =
        'varying vec3 rest;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
          vec3 q = rest * 38.;
          float v = sin(q.x + sin(q.y*1.6)) + cos(q.y + q.z + .45*sin(q.x*4.));
          float edge = 1.-smoothstep(.025,.19,abs(v));
          float glow = smoothstep(.1,.8,cos(q.z*.35+q.x*.35));
          diffuseColor.rgb *= .55 + .3*sin(q.y*.5) - .24*edge;
          totalEmissiveRadiance += vec3(1.,.092,.014)*edge*glow*2.15;
        `,
        );
    };
  }
}

// A short mantle suspended between shoulder joints. Rows trail behind the
// moving chest with increasing lag and a ragged hem, in character space.
function mantle(root, bone) {
  const geo = new T.PlaneGeometry(1, 1, 18, 14);
  const pos = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const trim = i % 19 === 1 || i % 19 === 17 || Math.floor(i / 19) === 13;
    colors.push(...new T.Color(trim ? 0xe09846 : 0x963c24).toArray());
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
  mesh.frustumCulled = false;
  root.add(mesh);
  const a = new T.Vector3(),
    b = a.clone(),
    p = a.clone(),
    hips = a.clone();
  function update(time, rush, fall) {
    if (!mesh.visible) return;
    const point = (name, v) => root.worldToLocal(bone(name).getWorldPosition(v));
    point('UpperArmR', a);
    point('UpperArmL', b);
    point('Hips', hips);
    const dx = b.x - a.x,
      dz = b.z - a.z;
    for (let row = 0; row <= 14; row++) {
      const t = row / 14,
        sway = Math.sin(time * 3 - t * 4) * 0.038 * t;
      for (let col = 0; col <= 18; col++) {
        const u = col / 9 - 1;
        p.lerpVectors(a, b, 0.5 + u * (0.49 + 0.34 * t));
        const trail = 0.17 + 0.25 * t + 0.4 * rush * t * t;
        p.x += dz * trail + 0.09 * u * t;
        p.z -= dx * trail;
        // Only constrain the skirt. The top must follow the rotating
        // shoulder line, including on the forward lean of a low hit.
        const edge = 0.175 * u * t + 0.043 * Math.sin(10 * u + 2 * t);
        const skirt = hips.z - 0.175 - 0.325 * t * t - 0.05 * t - 0.2 * rush * t - sway + edge;
        p.z = T.MathUtils.lerp(p.z, skirt, T.MathUtils.smoothstep(t, 0, 0.49));
        p.y += 0.044 - 1.16 * t + Math.pow(t, 6) * (0.044 * Math.cos(17 * col) + 0.2 * u * u + 0.18 * rush);
        p.y = Math.max(0.026, p.y * (1 - fall) + 0.03 * fall);
        pos.setXYZ(row * 19 + col, p.x, p.y, p.z);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { mesh, update };
}

function shadows(root) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    gradient = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, '#000f');
  gradient.addColorStop(0.55, '#0008');
  gradient.addColorStop(1, '#0000');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const mat = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
  });
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), mat);
  shadow.rotation.x = -Math.PI / 2;
  root.add(shadow);
  return shadow;
}

const ease = (t) => T.MathUtils.smoothstep(t, 0, 1);
const smoothWindow = (t) => ease(t * 5) * ease((1 - t) * 4);

// Bone-local costume details. Instanced facets share one draw call per finish.
function accents(bone, enemy) {
  const carrier = new T.Group();
  bone('Chest').add(carrier);
  const solid = (color, emissive = 0) =>
    new T.MeshStandardMaterial({ color, emissive, roughness: 0.7, flatShading: true });
  if (enemy) {
    const spikes = new T.InstancedMesh(new T.OctahedronGeometry(), solid(0x371c22, 0x140408), 14);
    const embers = new T.InstancedMesh(spikes.geometry, solid(0xff4b17, 0xe82e02), 14);
    const axis = new T.Object3D();
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1,
        k = Math.floor(i / 2);
      axis.position.set(side * (0.15 - 0.012 * k), 0.09 - 0.048 * k, -0.108);
      axis.rotation.set(-0.83 - 0.145 * k + 0.19 * Math.sin(i), 0.48 * side, -0.64 * side);
      axis.scale.set(0.055, 0.23 - 0.021 * k + 0.068 * Math.cos(i * 2.7), 0.062);
      axis.updateMatrix();
      spikes.setMatrixAt(i, axis.matrix);
      axis.scale.multiplyScalar(0.76);
      axis.position.y += 0.027;
      axis.updateMatrix();
      embers.setMatrixAt(i, axis.matrix);
    }
    carrier.add(spikes, embers);
    return carrier;
  }
  const scarf = new T.Mesh(new T.TorusGeometry(0.125, 0.044, 6, 16), solid(0x9d3d21));
  scarf.rotation.x = Math.PI * 0.57;
  scarf.position.set(0, 0.122, 0);
  scarf.scale.set(1, 0.92, 1.14);
  carrier.add(scarf);
  const shape = new T.Shape(
    [
      [-0.073, 0.064],
      [0.073, 0.064],
      [0.115, 0.023],
      [0.099, -0.064],
      [0.056, -0.096],
      [-0.056, -0.096],
      [-0.099, -0.064],
      [-0.115, 0.023],
    ].map(([x, y]) => new T.Vector2(x, y)),
  );
  const plate = new T.Mesh(
    new T.ExtrudeGeometry(shape, {
      depth: 0.028,
      bevelSegments: 1,
      bevelSize: 0.014,
      bevelThickness: 0.012,
    }),
    solid(0x515e65),
  );
  plate.position.z = 0.107;
  carrier.add(plate);
  const vents = new T.InstancedMesh(new T.BoxGeometry(0.128, 0.011, 0.008), solid(0x192025), 3);
  for (let i = 0; i < 3; i++)
    vents.setMatrixAt(i, new T.Matrix4().makeTranslation(0, -0.015 - i * 0.021, 0.147));
  carrier.add(vents);
  const tabs = new T.InstancedMesh(new T.BoxGeometry(0.028, 0.012, 0.008), solid(0xe88739, 0x8e3610), 3);
  for (let i = 0; i < 3; i++)
    tabs.setMatrixAt(i, new T.Matrix4().makeTranslation(-0.036 + i * 0.036, 0.028, 0.147));
  carrier.add(tabs);
  return carrier;
}

export function fighter(source, enemy, weapons) {
  const root = new T.Group();
  const model = clone(source.scene);
  const bones = new Map();
  model.traverse((n) => {
    if (n.isBone) bones.set(n.name, n);
  });
  const bone = (name) => bones.get(name);
  root.add(model);
  const shadow = shadows(root);
  const detail = accents(bone, enemy);
  const gloves = { value: false };
  const pieces = model.getObjectByName('CharacterArmature').children.filter((n) => !n.isBone);
  for (const part of pieces) {
    part.traverse((n) => {
      if (!n.isMesh) return;
      n.frustumCulled = false;
      style(n, enemy, gloves);
    });
  }
  const mixer = new T.AnimationMixer(model);
  const actions = {};
  for (const clip of source.animations) {
    const action = mixer.clipAction(clip).play();
    action.paused = true;
    actions[clip.name] = action;
  }
  const socket = new T.Group();
  socket.position.set(0.012, 0.119, -0.021);
  socket.rotation.z = Math.PI / 2;
  bone('WristR').add(socket);
  const cape = enemy ? null : mantle(model, bone);
  let armed = false;
  if (!enemy) {
    for (const [id, prop] of Object.entries(weapons)) {
      prop.name = id;
      prop.traverse((n) => {
        if (!n.isMesh) return;
        const edge = n.material.name.includes('Steel') || n.material.name.includes('Grey');
        n.material.color.setHex(
          edge ? (n.material.name.startsWith('Light') ? 0xf5f8ef : 0x829da1) : 0x723a1b,
        );
        n.material.metalness = 0.22;
        if (edge) n.material.emissive.setHex(id === 'dagger' ? 0x0b3847 : 0x211c11);
      });
      socket.add(prop);
    }
  }
  function dress(set) {
    for (const p of pieces) p.visible = enemy ? p.name.startsWith('Punk_') : set.parts.includes(p.name);
    if (cape) detail.visible = cape.mesh.visible = set.cape;
    gloves.value = !!set?.gloves;
    armed = !!set?.blade;
    for (const p of socket.children) p.visible = p.name === set.blade;
  }
  if (enemy) dress(null);
  const fingers = [];
  if (!enemy) {
    // Retain the source closed grip even when blending to a recoil or item clip.
    actions.Idle_Sword.weight = 1;
    for (const [k, v] of Object.entries(actions)) if (k !== 'Idle_Sword') v.weight = 0;
    mixer.update(0);
    model.traverse((n) => {
      if (n.isBone && /^(Index|Middle|Ring|Pinky|Thumb)\dR$/.test(n.name))
        fingers.push([n, n.quaternion.clone()]);
    });
  }
  function sample(name, phase, weight) {
    const action = actions[name];
    action.time = phase * action.getClip().duration;
    action.weight = weight;
  }
  const side = enemy ? 'enemy' : 'hero';
  // AnimationMixer skips writes on constant tracks. Undo procedural offsets
  // before sampling so an idle frame never accumulates rotations.
  const offsets = [
    'Abdomen',
    'Neck',
    'LowerArmR',
    'WristR',
    'FootL',
    'FootR',
    'UpperLegL',
    'UpperLegR',
    'LowerLegL',
    'LowerLegR',
  ].map((name) => {
    const joint = bone(name);
    return { joint, base: joint.quaternion.clone(), position: joint.position.clone() };
  });
  function pose(clock, arena, event, t, c, outcome) {
    const sign = enemy ? -1 : 1;
    const actor = event?.actor === side;
    const strike = event?.kind === 'attack';
    const victim = strike && !actor;
    const fallen = outcome && outcome.winner !== side;
    const after = Math.max(0, (t - c) / (1 - c));
    let rush = 0,
      fall = 0,
      dodge = 0,
      clip,
      phase = 0,
      mix = 0;
    if (fallen || (victim && event.hp?.[side] === 0 && t >= c)) {
      clip = 'Death';
      phase = fallen ? 1 : after;
      mix = ease(phase * 6);
      fall = ease((phase - 0.26) * 2);
    } else if (outcome) {
      clip = 'Wave';
      phase = Math.min(0.43, outcome.elapsed / 1250);
      mix = ease(outcome.elapsed / 250);
    } else if (strike && actor) {
      clip = armed ? 'Sword_Slash' : 'Punch_Right';
      const peak = armed ? 0.4 : 0.69;
      phase = t < c ? (peak * t) / c : peak + (1 - peak) * after;
      mix = smoothWindow(t);
      rush = t < c ? ease((t / c - 0.25) / 0.75) : 1 - ease(after);
    } else if (victim && event.hit) {
      clip = 'HitRecieve';
      phase = after;
      mix = ease(after * 9) * ease((1 - after) * 3);
    } else if (victim) {
      dodge = t < c ? ease(t / c) : 1 - ease(after);
      mix = dodge * 0.7;
      clip = event.blocked ? 'Punch_Left' : 'HitRecieve';
      phase = event.blocked ? 0 : dodge * 0.22;
    } else if (actor) {
      clip = 'Interact';
      phase = t;
      mix = smoothWindow(t);
    }
    for (const a of Object.values(actions)) a.weight = 0;
    const idle = (clock / 1.667 + (enemy ? 0.43 : 0)) % 1;
    const guard = arena && !armed;
    sample(armed ? 'Idle_Sword' : 'Idle', idle, (1 - mix) * (guard ? 0.13 : 1));
    if (guard) sample('Punch_Right', 0.012 * Math.sin(idle * Math.PI) ** 2, (1 - mix) * 0.87);
    if (clip) {
      const extra = actions[clip].weight;
      sample(clip, phase, mix + extra);
    }
    for (const { joint, base, position } of offsets) {
      joint.quaternion.copy(base);
      joint.position.copy(position);
    }
    mixer.update(0);
    for (const { joint, base, position } of offsets) {
      base.copy(joint.quaternion);
      position.copy(joint.position);
    }
    if (armed) for (const [finger, q] of fingers) finger.quaternion.copy(q);
    const lean = event?.direction === 'up' ? -0.25 : event?.direction === 'down' ? 0.47 : 0;
    bone('Abdomen').rotateX(
      (enemy ? 0.23 : arena ? 0.115 : 0.045) * (1 - fall) + rush * lean - 0.27 * dodge,
    );
    bone('Neck').rotateX((enemy ? -0.14 : 0) * (1 - fall));
    if (armed) {
      bone('LowerArmR').rotateX(-0.32 * (1 - mix));
      bone('WristR').rotateZ(0.29 * (1 - mix));
    }
    // Stagger the planted and passing feet during the approach and recovery.
    if (rush > 0) {
      const travel = Math.sin(Math.PI * rush);
      const lead = armed ? 'R' : 'L';
      const rear = armed ? 'L' : 'R';
      for (const leg of [lead, rear]) {
        const forward = leg === lead;
        const lift = forward === t < c ? travel : 0;
        const stride = (forward ? 0.16 : -0.16) * travel;
        bone('Foot' + leg).position.z += stride;
        bone('Foot' + leg).position.y += 0.074 * lift;
        bone('UpperLeg' + leg).rotateX(-stride * 1.2 - 0.34 * lift);
        bone('LowerLeg' + leg).rotateX(0.63 * lift);
      }
    }
    model.rotation.y = arena ? sign * (enemy ? 1.48 : 1.32) : 0.33;
    model.rotation.y -= sign * (1.13 * fall + (outcome && !fallen ? 0.48 * mix : 0));
    model.position.x = arena
      ? sign * (-0.86 + rush * (armed ? 0.61 : 0.82) - 0.23 * dodge + 0.54 * fall)
      : 0;
    model.scale.setScalar(enemy ? 1.055 : 1);
    shadow.position.set(model.position.x - sign * 0.31 * fall, 0.003, 0);
    shadow.scale.set(0.98 + fall, 0.68 + fall, 0.8);
    cape?.update(clock, rush, fall);
  }
  return { root, pose, dress };
}
