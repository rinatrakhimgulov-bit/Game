import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import catalog from '../assets/catalog.json' with { type: 'json' };
import sockets from '../assets/equipment/sockets.json' with { type: 'json' };
import { fighter } from './actors.js';

export function wardrobe({ sex, equipment, layers = {} }) {
  const spec = catalog.heroes[sex];
  if (!spec) return;
  const slots = catalog.wardrobes[spec.wardrobe];
  if (Object.entries(equipment).some(([slot, id]) => id && !slots[slot]?.[id])) return;
  const set = {
    spec,
    id: sex,
    parts: [...spec.base],
    packs: new Set(),
    style: '',
    socket: sockets[spec.socket],
  };
  for (const [name, layer] of Object.entries(spec.layers || {})) {
    if (layer.replacedBy && equipment[layer.replacedBy]) continue;
    set.parts.push(...(layers[name] === false ? layer.off : layer.on));
  }
  for (const [slot, items] of Object.entries(slots)) {
    const item = items[equipment[slot] || 'default'];
    if (item.hide) set.parts = set.parts.filter((name) => !item.hide.includes(name));
    set.parts.push(...(item.parts || []));
    if (item.hair) set.parts.push(...spec.hair);
    if (item.pack) set.packs.add(spec.packs[item.pack]);
    if (item.mantle) set.mantle = true;
    if (item.prop)
      Object.assign(set, { prop: item.prop, style: item.style, length: item.length, travel: item.travel });
  }
  set.key = [sex, ...set.parts, equipment.weapon, set.mantle ? 'cape' : ''].filter(Boolean).join(' ');
  return set;
}

export function opponent(id) {
  const spec = catalog.enemies[id];
  if (!spec) return;
  const set = { id, spec, parts: spec.base, packs: [], style: '', enemy: true };
  if (spec.held) {
    // Factory actors use the exact same item, socket and grip style as a hero.
    const { prop, socket, style, length } = wardrobe({
      sex: spec.held.body,
      equipment: { weapon: spec.held.item },
    });
    Object.assign(set, { prop, socket, style, length });
  }
  return set;
}

function finish(material, effect) {
  if (!effect) return;
  material.customProgramCacheKey = () => effect;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 rest;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrest=position;');
    if (effect === 'knit') {
      shader.vertexShader =
        'varying float binding;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbinding=uv.x;');
      shader.fragmentShader = 'varying float binding;\n' + shader.fragmentShader;
    }
    if (effect === 'face') {
      shader.uniforms.detailMap = { value: material.userData.detailMap };
      shader.fragmentShader = 'uniform sampler2D detailMap;\n' + shader.fragmentShader;
    }
    const code = {
      face: `
        float x=rest.x;
        float y=rest.y;
        float vertical=y>=1.7196?.424-(y-1.7196)*3.42:
        y>=1.649?.424+(1.7196-y)*3.48:.670+(1.649-y)*3.03;
        vec2 uvDetail=vec2(.5+3.915*x,vertical);
        float mask=smoothstep(.063,.117,rest.z)*(1.-smoothstep(.055,.078,abs(x)))*smoothstep(1.575,1.601,y);
        vec3 base=texture2D(detailMap,uvDetail).rgb;
        float eye=1.-smoothstep(.004,.012,abs(y-1.7196));
        mask*=1.-.33*eye*(1.-smoothstep(.013,.022,abs(abs(x)-.03)));
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.54,.44,.37),base,mask);
      `,

      rift: `
   vec3 q=rest*32.;
   float line=abs(sin(q.x+.52*sin(q.y*1.72)+.13*sin(3.7*q.z)) + cos(q.y+q.z+.35*sin(q.x*4.)));
   float glow=(1.-smoothstep(.035,.18,line))*smoothstep(-.4,.7,sin(q.z*.35+q.x*.47));
   float crust=fract(317.3*sin(dot(floor(rest*630.),vec3(73.23,7.58,43.85))));
   diffuseColor.rgb*=(.73+.26*sin(q.y*.5)+.28*crust)*mix(vec3(1.),vec3(.39,.07,.07),smoothstep(.49,.74,line)*.59);
   totalEmissiveRadiance+=vec3(1.,.048,.008)*glow*.71;`,
      wear: `
   float patina=fract(sin(dot(floor(rest*440.),vec3(41.1,289.3,154.6)))*14242.);
   diffuseColor.rgb*=(.86+.28*patina)*7.;
   roughnessFactor=clamp(roughnessFactor+.3*(patina-.5),.09,1.);`,
      knit: `
        float hem = 1.-smoothstep(.007,.009,binding);
        float thread = (1.-smoothstep(.0007,.0017,abs(binding-.005)));
        float panel = smoothstep(.120,.15,abs(rest.x))*.26;
        diffuseColor.rgb *= (.97+.04*sin(rest.x*1300.)*sin(rest.y*920.))*(1.-hem*.58-panel);
        diffuseColor.rgb += vec3(.16,.118,.074)*thread*(.66+.34*sin(680.*(rest.x+rest.y+rest.z)));
      `,
      weave: `diffuseColor.rgb*=.94+.06*sin(rest.y*930.)*sin(rest.x*840.);`,
    }[effect];
    shader.fragmentShader =
      'varying vec3 rest;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n' + code,
      );
  };
}

function memo(table, key, load) {
  if (!table.has(key))
    table.set(
      key,
      load().catch((error) => {
        table.delete(key);
        throw error;
      }),
    );
  return table.get(key);
}

// Keep only the active hero and encounter in GPU memory. Packs and props are
// requested on demand. No duplicate skeleton updates for replacement clothes.
export function library() {
  const gltf = new GLTFLoader(),
    maps = new T.TextureLoader();
  const active = new Map();
  async function load(spec, enemy) {
    const [{ scene: model }, { animations }] = await Promise.all([
      gltf.loadAsync(spec.model),
      gltf.loadAsync(spec.motion),
    ]);
    const actor = fighter(model, animations, enemy, spec);
    const skeleton = model.getObjectByProperty('isSkinnedMesh', true).skeleton;
    const packs = new Map(),
      props = new Map(),
      textures = new Map();
    const initialized = new WeakMap();
    function shade(mesh) {
      const mat = mesh.material;
      if (initialized.has(mat)) return initialized.get(mat);
      const surface = catalog.surfaces[mat.name] || {};
      if (surface.color) mat.color.set(surface.color);
      finish(mat, surface.effect);
      const promise = Promise.all(
        ['map', 'detailMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].map(
          async (slot) => {
            const url = surface[slot];
            if (!url) return;
            const color = ['map', 'detailMap', 'emissiveMap'].includes(slot);
            const tex = await memo(textures, url + color + surface.tile, () => maps.loadAsync(url));
            tex.flipY = false;
            if (surface.tile) tex.wrapS = tex.wrapT = T.RepeatWrapping;
            if (color) tex.colorSpace = T.SRGBColorSpace;
            if (slot === 'detailMap') mat.userData.detailMap = tex;
            else mat[slot] = tex;
            mat.needsUpdate = true;
          },
        ),
      );
      initialized.set(mat, promise);
      return promise;
    }
    function getPack(url) {
      return memo(packs, url, async () => {
        const { scene } = await gltf.loadAsync(url);
        for (const mesh of [...scene.children]) {
          if (!mesh.isSkinnedMesh) continue;
          const skin = mesh.skeleton;
          if (
            skin.bones.length !== skeleton.bones.length ||
            skin.bones.some(
              (b, i) =>
                b.name !== skeleton.bones[i].name || !skin.boneInverses[i].equals(skeleton.boneInverses[i]),
            )
          )
            throw Error('Incompatible skin ' + url);
          mesh.bind(skeleton, mesh.bindMatrix);
          mesh.visible = false;
          model.add(mesh);
        }
      });
    }
    async function prepare(set) {
      const weapon = set.prop
        ? memo(props, set.prop, async () => {
            const { scene } = await gltf.loadAsync(set.prop);
            const jobs = [];
            scene.traverse((n) => {
              if (n.isMesh) jobs.push(shade(n));
            });
            await Promise.all(jobs);
            return scene;
          })
        : null;
      const [prop] = await Promise.all([weapon, ...Array.from(set.packs, getPack)]);
      await Promise.all(
        set.parts.map((name) => {
          const mesh = model.getObjectByName(name);
          if (!mesh?.isSkinnedMesh) throw Error('Missing part ' + name);
          mesh.frustumCulled = false;
          return shade(mesh);
        }),
      );
      return () => {
        actor.dress(set, prop);
        return actor;
      };
    }
    async function dispose() {
      await Promise.allSettled([...packs.values(), ...props.values(), ...textures.values()]);
      const clear = (n) => {
        if (n.isMesh) {
          n.geometry.dispose();
          n.material.dispose();
          n.skeleton?.dispose();
        }
      };
      for (const promise of props.values()) (await promise).traverse(clear);
      actor.root.traverse(clear);
      for (const promise of textures.values()) (await promise).dispose();
      actor.release();
    }
    return { prepare, dispose };
  }
  return async (set) => {
    const lane = set.enemy ? 'enemy' : 'hero';
    const old = active.get(lane);
    const assets = new Set([...set.packs, set.prop].filter(Boolean));
    const cached = new Set([...(old?.assets || []), ...assets]);
    // Bound lifetime even when a very large catalog is browsed in one session.
    if (old?.spec !== set.spec || cached.size > Math.max(6, assets.size)) {
      if (old) old.actor.then((a) => a.dispose()).catch(console.warn);
      active.set(lane, { spec: set.spec, actor: load(set.spec, set.enemy), assets });
    } else old.assets = cached;
    return (await active.get(lane).actor).prepare(set);
  };
}
