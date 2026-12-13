import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fighter, wardrobe } from './actors.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let current,
  stage,
  pending,
  failed = false,
  frameId;
const profile = document.querySelector('#hero-preview');
const hosts = {
  hub: document.querySelector('.sc-banner'),
  profile,
  battle: document.querySelector('#arena'),
};

// Bind all replacement regions to the live hero. Never animate a second
// skeleton underneath clothing. The build also verifies the rest transforms.
function attachOutfits(body, outfits) {
  const armature = body.getObjectByName('CharacterArmature');
  const skeleton = body.getObjectByProperty('isSkinnedMesh', true).skeleton;
  const parts = outfits.getObjectByName('CharacterArmature').children.filter((n) => !n.isBone);
  for (const part of parts) {
    part.traverse((mesh) => {
      if (!mesh.isSkinnedMesh) return;
      const bones = mesh.skeleton.bones;
      if (
        bones.length !== skeleton.bones.length ||
        bones.some(
          (b, i) =>
            b.name !== skeleton.bones[i].name ||
            !mesh.skeleton.boneInverses[i].equals(skeleton.boneInverses[i]),
        )
      ) {
        throw new Error('Incompatible skin: ' + part.name);
      }
      mesh.bind(skeleton, mesh.bindMatrix);
    });
    armature.add(part);
  }
}

async function prepare() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  const canvas = renderer.domElement;
  canvas.className = 'astra-model';
  canvas.setAttribute('role', 'img');
  canvas.addEventListener('webglcontextlost', fail);
  const loader = new GLTFLoader();
  const [body, foe, outfits, motion, knife, dagger] = await Promise.all(
    [
      'assets/characters/survivor.glb',
      'assets/enemies/sentinel.glb',
      'assets/equipment/outfits.glb',
      'assets/animations/humanoid.glb',
      'assets/weapons/knife.glb',
      'assets/weapons/dagger.glb',
    ].map((url) => loader.loadAsync(url)),
  );
  attachOutfits(body.scene, outfits.scene);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera();
  const hero = fighter({ scene: body.scene, animations: motion.animations }, false, {
    knife: knife.scene,
    dagger: dagger.scene,
  });
  const enemy = fighter({ scene: foe.scene, animations: motion.animations }, true);
  scene.add(hero.root, enemy.root, new T.HemisphereLight(0xd8efff, 0x897468, 1.42));
  function light(color, power, x, y, z) {
    const lamp = new T.DirectionalLight(color, power);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
  light(0xffddb5, 2.1, -3, 5, 3);
  light(0xffb35f, 3.8, -2, 3, -4);
  light(0x91ceff, 2.3, 4, 2, -3);
  function paint(now, event, t = 0, c = 0.5, outcome = null) {
    const { host, view } = current;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h || document.hidden) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1000000 / (w * h)));
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    const arena = view === 'battle',
      hub = view === 'hub',
      close = view === 'profile' && host.dataset.camera === 'portrait';
    const aspect = w / h;
    const span = arena ? Math.max(2.85, 3.42 / aspect) : hub ? 2.12 : close ? 1.28 : 2.24;
    const origin = arena ? span * (aspect > 1 ? 0.79 : 0.69) : hub ? 1.97 : close ? 1.91 : 2.04;
    const cx = hub ? -0.28 : 0;
    // R12 places labels at y=112 and sparks near y=194, with the ground
    // at 294 in its SVG. Align these layers to the orthographic camera.
    if (arena) {
      const px = 800 / (span * aspect);
      const numbers = 182 - 2.08 * px;
      const hit = 100 - 1.16 * px;
      if (host.style.getPropertyValue('--numbers-y') !== numbers + 'px') {
        host.style.setProperty('--numbers-y', numbers + 'px');
        host.style.setProperty('--hit-y', hit + 'px');
      }
    }
    Object.assign(camera, {
      left: cx - (span * aspect) / 2,
      right: cx + (span * aspect) / 2,
      top: origin,
      bottom: origin - span,
      near: 0.1,
      far: 25,
    });
    camera.position.set(0, 0.94, 9);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    const clock =
      reduced.matches ||
      (view === 'profile' && host.querySelector('.ge-motion')?.getAttribute('aria-pressed') === 'true')
        ? 0
        : now / 1000;
    hero.pose(clock, arena, event, t, c, outcome);
    enemy.root.visible = arena;
    if (arena) enemy.pose(clock, true, event, t, c, outcome);
    renderer.render(scene, camera);
  }
  return { canvas, hero, paint };
}

function fail(error) {
  console.warn('Astra: using R12 graphics', error);
  failed = true;
  cancelAnimationFrame(frameId);
  stage?.canvas.remove();
  if (current?.host) delete current.host.dataset.astra;
  if (current?.view === 'profile') current.legacy(true);
}

let lastPreview = -Infinity;
function preview(now) {
  if (!current?.host || current.view === 'battle' || failed) return;
  try {
    if (now - lastPreview >= 1000 / 30 - 1) {
      stage.paint(now);
      lastPreview = now;
    }
    frameId = requestAnimationFrame(preview);
  } catch (error) {
    fail(error);
  }
}
function display() {
  if (!current?.host || failed) return;
  const { host, set, view, legacy, background } = current;
  const { canvas, hero } = stage;
  if (view === 'profile') legacy(false);
  hero.dress(set);
  canvas.setAttribute(
    'aria-label',
    view === 'battle' ? 'Выживший и Искажённый' : 'Герой в текущей экипировке',
  );
  host.dataset.astra = view;
  canvas.dataset.loadout = [...set.parts, set.blade, set.gloves ? 'gloves' : '', set.cape ? 'cape' : '']
    .filter(Boolean)
    .join(' ');
  if (view === 'battle') host.style.setProperty('--location', 'url("' + background + '")');
  host.prepend(canvas);
  lastPreview = -Infinity;
  preview(performance.now());
}
function present(view, look, foe, zone, legacy) {
  // R12 settles the profile before the last attack finishes. Retain the
  // encounter visuals through the final impact, fall and victory.
  if (view === 'battle' && current?.view === 'battle') return;
  cancelAnimationFrame(frameId);
  if (current?.host) delete current.host.dataset.astra;
  stage?.canvas.remove();
  const set = wardrobe(look);
  const eligible = set && !failed && (view !== 'battle' || foe === 'sentinel');
  const host = eligible && hosts[view];
  const background =
    zone === 'clinic' ? 'assets/environment/clinic.webp' : 'assets/environment/street.webp';
  current = { host, view, set, legacy, background };
  if (view !== 'profile' || !host || !stage) legacy(view === 'profile');
  if (!host) return;
  if (stage) display();
  else if (!pending)
    pending = prepare()
      .then((result) => {
        stage = result;
        display();
      })
      .catch(fail);
}

function battle(now, playing, outcome, timing, progress) {
  if (!stage || !current?.host || current.view !== 'battle' || failed) return;
  try {
    if (playing) {
      const m = timing(playing.event);
      stage.paint(now, playing.event, progress(now - playing.start, m), m.contact);
    } else
      stage.paint(now, null, 0, 0.5, outcome && { winner: outcome.winner, elapsed: now - outcome.start });
  } catch (error) {
    fail(error);
  }
}
window.Astra = { present, battle };
