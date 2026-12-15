import * as T from 'three';
import {createBreathing} from './breathing.js';
import {createSupportGuard} from './support-guard.js';
import { correctiveDriver } from './correctives.js';
// A short mantle suspended between shoulder joints. Rows trail behind the
// moving chest with increasing lag and a ragged hem, in character space.
function mantle(root, bone) {
  const geo = new T.PlaneGeometry(1, 1, 18, 14);
  const pos = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const trim = i % 19 === 1 || i % 19 === 17 || Math.floor(i / 19) === 13;
    const color = new T.Color(trim ? 0x996c49 : 0x652921);
    const fold = 0.68 + 0.28 * Math.sin((i % 19) * 1.72) + 0.08 * Math.sin(i * 3.58);
    colors.push(...color.multiplyScalar(fold).toArray());
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
  mesh.material.onBeforeCompile = (shader) => {
    shader.fragmentShader =
      'varying vec2 cloth;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float grain=fract(758.2*sin(dot(floor(cloth*412.),vec2(34.15,78.66))));
    float fringe=.035*sin(cloth.x*86.)+.053*sin(cloth.x*126.)+.015*grain;
    if(cloth.y<.071+fringe||min(cloth.x,1.-cloth.x)<.009*grain)discard;
    diffuseColor.rgb*=(.6+.5*grain)*mix(vec3(.33,.25,.27),vec3(.9,.65,.5),smoothstep(.0,.6,cloth.y));
    `,
      );
    shader.vertexShader =
      'varying vec2 cloth;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncloth=uv;');
  };
  mesh.frustumCulled = false;
  root.add(mesh);
  const a = new T.Vector3(),
    b = a.clone(),
    p = a.clone(),
    hips = a.clone();
  function update(time, rush, fall) {
    if (!mesh.visible) return;
    const point = (name, v) => root.worldToLocal(bone(name).getWorldPosition(v));
    point('upperarm_r', a);
    point('upperarm_l', b);
    point('pelvis', hips);
    const dx = b.x - a.x,
      dz = b.z - a.z;
    for (let row = 0; row <= 14; row++) {
      const t = row / 14,
        sway = Math.sin(time * 3 - t * 4) * 0.038 * t;
      for (let col = 0; col <= 18; col++) {
        const u = col / 9 - 1;
        p.lerpVectors(a, b, 0.5 + u * (0.49 + 0.34 * t));
        const trail = 0.415 + 0.24 * t + 0.4 * rush * t * t;
        p.x += dz * trail + 0.09 * u * t;
        p.z -= dx * trail;
        // Only constrain the skirt. The top must follow the rotating
        // shoulder line, including on the forward lean of a low hit.
        const edge = 0.15 * u * t + 0.065 * Math.sin(12 * u + 2 * t);
        const skirt = hips.z - 0.205 - 0.325 * t * t - 0.05 * t - 0.2 * rush * t - sway + edge;
        p.z = T.MathUtils.lerp(p.z, skirt, T.MathUtils.smoothstep(t, 0, 0.49));
        p.y += 0.044 - 1.16 * t + Math.pow(t, 6) * (0.114 * Math.cos(17 * col) + 0.2 * u * u + 0.18 * rush);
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

export function fighter(model, clips, enemy, spec) {
  const root = new T.Group();
  root.add(model);
  const shadow = shadows(root);
  const joints = new Map();
  model.traverse((node) => {
    if (node.isBone) joints.set(node.name, node);
  });
  const bone = (name) => joints.get(name);
  const cape = enemy ? null : mantle(model, bone);
  const mixer = new T.AnimationMixer(model);
  const breathing=createBreathing(model,spec);
  const support=createSupportGuard(model,spec);
  const correct = correctiveDriver(model);
  const actions = new Map();
  for (const clip of clips) {
    const action = mixer.clipAction(clip).play();
    action.paused = true;
    action.weight = 0;
    actions.set(clip.name, action);
  }
  let length = 0;
  let style = '',
    travel;
  const socket = new T.Group();
  const body = model.getObjectByName('Body');
  const coverage = body?.userData.regions;
  const complete = coverage && body.geometry.index.array.slice();
  // Lab-only overlay uses the same buffer attributes and bones as the full body.
  let overlay,
    selection = '';
  function highlight(regions) {
    if (!coverage || selection === regions) return;
    selection = regions;
    if (!regions) {
      if (overlay) overlay.visible = false;
      return;
    }
    if (!overlay) {
      const g = new T.BufferGeometry();
      for (const name of ['position', 'skinIndex', 'skinWeight'])
        g.setAttribute(name, body.geometry.getAttribute(name));
      g.setIndex(new T.BufferAttribute(complete.slice(), 1));
      overlay = new T.SkinnedMesh(
        g,
        new T.MeshBasicMaterial({
          color: 0x71edeb,
          transparent: true,
          opacity: 0.46,
          wireframe: true,
          depthTest: false,
          depthWrite: false,
        }),
      );
      overlay.bind(body.skeleton, body.bindMatrix);
      overlay.frustumCulled = false;
      overlay.renderOrder = 20;
      body.add(overlay);
    }
    let used = 0;
    const spans = regions.runs
      ? regions.runs.split(',').map((pair) => pair.split(':').map((n) => 3 * Number(n)))
      : coverage.filter(([name]) => regions.includes(name)).map(([, , offset, count]) => [offset, count]);
    for (const [offset, count] of spans) {
      overlay.geometry.index.array.set(complete.subarray(offset, offset + count), used);
      used += count;
    }
    overlay.geometry.index.needsUpdate = true;
    overlay.geometry.setDrawRange(0, used);
    overlay.visible = true;
  }
  // These faces are selected offline in triangle order, before body masking.
  const overlays = new Map();
  let lastMarks;
  function highlightContacts(marks) {
    if (marks === lastMarks) return;
    lastMarks = marks;
    for (const layer of overlays.values()) layer.visible = false;
    const groups = new Map();
    for (const { part, color, runs } of marks || []) {
      const key = part + '/' + color;
      const obj = model.getObjectByName(part);
      if (!obj?.visible) continue;
      if (!overlays.has(key)) {
        const g = new T.BufferGeometry();
        for (const name of ['position', 'skinIndex', 'skinWeight'])
          g.setAttribute(name, obj.geometry.getAttribute(name));
        g.setIndex(new T.BufferAttribute(obj.geometry.index.array.slice(), 1));
        const layer = new T.SkinnedMesh(
          g,
          new T.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.83,
            depthTest: false,
            depthWrite: false,
            side: T.DoubleSide,
          }),
        );
        layer.bind(obj.skeleton, obj.bindMatrix);
        layer.frustumCulled = false;
        layer.renderOrder = 22;
        obj.add(layer);
        overlays.set(key, layer);
      }
      const layer = overlays.get(key);
      if (!groups.has(layer)) groups.set(layer, new Set());
      const faces = groups.get(layer);
      for (const run of runs.split(',')) {
        const [start, count] = run.split(':').map(Number);
        for (let i = start; i < start + count; i++) faces.add(i);
      }
    }
    for (const [layer, faces] of groups) {
      const src = layer.parent.geometry.index.array;
      const g = layer.geometry;
      let offset = 0;
      for (const i of faces) {
        g.index.array.set(src.subarray(i * 3, i * 3 + 3), offset);
        offset += 3;
      }
      g.index.needsUpdate = true;
      g.setDrawRange(0, offset);
      layer.visible = true;
    }
  }
  function dress(set, prop) {
    if (coverage) {
      // Only compact the live index buffer. Keep shared vertices, UV seams,
      // normals and skin weights untouched, including beneath every garment.
      const { index } = body.geometry;
      const covering = set.coverage || set.parts;
      let used = 0;
      for (const [, covers, start, count] of coverage) {
        if (covers.some((name) => covering.includes(name))) continue;
        index.array.set(complete.subarray(start, start + count), used);
        used += count;
      }
      index.needsUpdate = true;
      body.geometry.setDrawRange(0, used);
      model.position.y = covering.some((p) => p === 'Treads' || p === 'Boots')
        ? 0
        : -body.userData.soleOffset;
    }
    style = set.style;
    length = set.length || 0;
    travel = set.travel ?? spec.travel ?? 0.53;
    for (const node of model.children) if (node.isSkinnedMesh) node.visible = set.parts.includes(node.name);
    set.customize?.(model);
    if (cape) cape.mesh.visible = !!set.mantle;
    socket.clear();
    if (prop) {
      bone(set.socket.bone).add(socket);
      socket.position.fromArray(set.socket.position);
      socket.quaternion.fromArray(set.socket.rotation);
      socket.add(prop);
    }
  }
  function sample(name, phase, weight) {
    const key = name + style;
    const action = actions.get(spec.clips?.[key] || key);
    action.weight = weight;
    action.time = phase * action.getClip().duration;
  }
  const side = enemy ? 'enemy' : 'hero';
  function pose(clock, arena, event, t, c, outcome, hybridX, inspection, motion) {
    breathing.restore();support.restore();
    const sign = enemy ? -1 : 1;
    const active = event?.actor === side;
    const attack = event?.kind === 'attack';
    const fallen = outcome && outcome.winner !== side;
    const after = Math.max(0, (t - c) / (1 - c));
    let rush = 0,
      fall = 0,
      phase = 0,
      mix = 0,
      clip;
    if (fallen || (attack && !active && event.hp?.[side] === 0 && t >= c)) {
      clip = 'Down';
      phase = fallen ? 1 : after;
      mix = ease(phase * 3);
      fall = ease(phase);
    } else if (outcome) {
      clip = 'Win';
      mix = ease(outcome.elapsed / 450);
    } else if (attack && active) {
      clip = event.direction === 'up' ? 'High' : event.direction === 'down' ? 'Low' : 'Mid';
      const peak = spec.contact?.[clip + style] ?? 0.46;
      phase = t < c ? (peak * t) / c : peak + (1 - peak) * after;
      mix = ease(t * 8) * ease((1 - t) * 6);
      rush = t < c ? ease((t / c - 0.42) / 0.58) : 1 - ease(after);
    } else if (attack && event.hit) {
      clip = 'Recoil';
      mix = ease(after * 6) * ease((1 - after) * 1.6);
    } else if (attack) {
      clip = event.blocked ? 'Block' : 'Evade';
      mix = t < c ? ease(t / c) : 1 - ease(after);
    } else if (active) {
      clip = 'Use';
      mix = ease(t * 3) * ease((1 - t) * 3);
    }
    for (const a of actions.values()) a.weight = 0;
    const preview = actions.get(inspection?.clip);
    if (preview) {
      // R12 blends the authored single-pose reactions against the guard.
      const single = !preview.getClip().duration && !inspection.contacts;
      const weight = single ? Math.sin(Math.PI * (inspection.phase || 0)) ** 2 : 1;
      if (single) sample('Guard', 0, 1 - weight);
      preview.weight = weight;
      preview.time = (inspection.phase || 0) * preview.getClip().duration;
      if (inspection.clip.startsWith('Down')) fall = inspection.phase || 0;
    } else {
      sample(
        arena ? 'Guard' : inspection?.stance || 'Stand',
        ((clock * (spec.anatomy?.pace ?? 1)) / 3.18 + (enemy ? 0.42 : 0)) % 1,
        1 - mix,
      );
      if (clip) sample(clip, phase, mix);
    }
    mixer.update(0);
    // Strict idle-only layer: attack/reaction/inspection remains the authored pose.
    if(arena&&!event&&!outcome&&!inspection)breathing.apply(clock,motion,1,enemy ? .37 : 0);
    // Preserve the authored contact and both endpoints; intervene only in an active attack.
    if(arena&&attack&&active&&!outcome&&!inspection){const distance=Math.abs(t-c);const weight=ease(distance/.06)*ease(t/.06)*ease((1-t)/.06);support.apply(motion,weight);}
    correct();
    model.rotation.y = arena ? sign * (enemy ? 1.26 : 1.32) : 0.245;
    model.rotation.y -= sign * (0.7 * fall + (outcome && !fallen ? 0.48 * mix : 0));
    model.position.x = arena
      ? Number.isFinite(hybridX)
        ? hybridX
        : sign * (-0.91 + rush * (travel + 0.24))
      : 0;
    model.position.z = arena ? -0.13 * rush : 0;
    shadow.position.set(model.position.x + sign * (0.21 * fall + 0.13 * rush), 0.003, 0);
    shadow.scale.set(1.16 + 0.2 * fall, 0.74 + 0.24 * fall, 0.8);
    cape?.update(clock, rush, fall);
  }
  return {
    root,
    clips: [...actions.keys()],
    animations: clips,
    pose,
    breathingStats:breathing.stats,
    supportStats:support.stats,
    edge(out) {
      if (!length) return false;
      socket.localToWorld(out.set(0, length, 0));
      return true;
    },
    inspect(yaw, regions = '', contacts) {
      model.rotation.y = yaw;
      highlight(regions);
      highlightContacts(contacts);
    },
    focus(name) {
      return bone(name).getWorldPosition(new T.Vector3());
    },
    dress,
    release() {
      shadow.material.map.dispose();
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
}
