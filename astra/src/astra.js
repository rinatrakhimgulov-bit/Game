import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { library, wardrobe, opponent } from './content.js';

const use3D = new URLSearchParams(location.search).get('graphics') === '3d';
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

async function prepare() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  const canvas = renderer.domElement;
  canvas.className = 'astra-model';
  canvas.setAttribute('role', 'img');
  canvas.addEventListener('webglcontextlost', fail);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera();
  const room = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.05, 0.1, 50, { size: 64 }).texture;
  scene.environmentIntensity = 0.46;
  room.dispose();
  pmrem.dispose();
  const load = library();
  let hero, enemy;
  async function mount(request) {
    const [main, rival] = await Promise.all([load(request.set), request.foe && load(request.foe)]);
    if (request !== current) return;
    hero?.root.removeFromParent();
    enemy?.root.removeFromParent();
    hero = main();
    scene.add(hero.root);
    enemy = rival?.();
    if (enemy) scene.add(enemy.root);
    request.ready = true;
    display();
  }
  scene.add(new T.HemisphereLight(0xd8efff, 0x897468, 1.16));
  function light(color, power, x, y, z) {
    const lamp = new T.DirectionalLight(color, power);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
  light(0xffddb5, 2.02, -3, 5, 3);
  light(0xffb35f, 3.8, -2, 3, -4);
  light(0x91ceff, 2.3, 4, 2, -3);
  function paint(now, event, t = 0, c = 0.5, outcome = null, positions = null) {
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
    const worldX = side => positions && Number.isFinite(positions[side]) ? (positions[side]/800-0.5)*span*aspect : undefined;
    hero.pose(clock, arena, event, t, c, outcome, worldX('hero'));
    if (arena) enemy.pose(clock, true, event, t, c, outcome, worldX('enemy'));
    renderer.render(scene, camera);
  }
  return { canvas, mount, paint };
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
  const { canvas } = stage;
  if (view === 'profile') legacy(false);

  canvas.setAttribute(
    'aria-label',
    view === 'battle' ? 'Герой и ' + current.foe.spec.label : 'Герой в текущей экипировке',
  );
  host.dataset.astra = view;
  canvas.dataset.loadout = set.key;
  if (view === 'battle') host.style.setProperty('--location', 'url("' + background + '")');
  host.prepend(canvas);
  lastPreview = -Infinity;
  preview(performance.now());
}
function present(view, look, foe, zone, legacy) {
  // Preserve the approved R10.5/R12 visual assets as the default. The Astra GLB renderer remains available for comparison with ?graphics=3d.
  if (!use3D) { legacy(view === 'profile'); return; }
  // R12 settles the profile before the last attack finishes. Retain the
  // encounter visuals through the final impact, fall and victory.
  if (view === 'battle' && current?.view === 'battle') return;
  cancelAnimationFrame(frameId);
  if (current?.host) delete current.host.dataset.astra;
  stage?.canvas.remove();
  const set = wardrobe(look);
  const rival = view === 'battle' ? opponent(foe) : null;
  const eligible = set && !failed && (view !== 'battle' || rival);
  const host = eligible && hosts[view];
  const background =
    zone === 'clinic' ? 'assets/environment/clinic.webp' : 'assets/environment/street.webp';
  const request = (current = { host, view, set, legacy, background, foe: rival });
  legacy(view === 'profile' && (!host || !stage));
  if (!host) return;
  pending ??= prepare().then((result) => (stage = result));
  pending
    .then((result) => {
      if (request === current) return result.mount(request);
    })
    .catch((error) => {
      if (request === current) fail(error);
    });
}

function battle(now, playing, outcome, timing, progress, positions) {
  if (!stage || !current?.ready || current.view !== 'battle' || failed) return;
  try {
    if (playing) {
      const m = timing(playing.event);
      stage.paint(now, playing.event, progress(now - playing.start, m), m.contact, null, positions);
    } else
      stage.paint(now, null, 0, 0.5, outcome && { winner: outcome.winner, elapsed: now - outcome.start }, positions);
  } catch (error) {
    fail(error);
  }
}
window.Astra = { present, battle };
