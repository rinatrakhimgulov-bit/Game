import catalog from '../assets/catalog.json' with { type: 'json' };
import { impact } from './impact.js';
import { atmosphereOptions } from './atmosphere.js';
import * as T from 'three';
import { lightRig } from './light-rig.js';
import { createEnvironmentEffects } from './environment-effects.js';
import { createWetReflection } from './wet-reflection.js';
import { createWeather } from './weather.js';
import { createVolume } from './volume.js';
import { createArenaGeometry } from './arena-geometry.js';
import { createSurfaceInteraction } from './surface-interaction.js';
import { createPuddles,puddleMask } from './puddles.js';
import { createLightMatch } from './light-match.js';
import { createMaterialCalibration } from './material-calibration.js';
import { createMicroDetail } from './micro-detail.js';
import { library, wardrobe, opponent } from './content.js';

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

async function prepare(getRequest = () => current, onMount = display, onFail = fail) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  const canvas = renderer.domElement;
  canvas.className = 'astra-model';
  canvas.setAttribute('role', 'img');
  canvas.addEventListener('webglcontextlost', onFail);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera();
  const strike = impact(scene);
  const rig = lightRig(renderer, scene);
  const { key, rim, atmosphere } = rig;
  const lightMatch = createLightMatch(renderer, rig);
  const environment = createEnvironmentEffects(scene);
  const reflection = createWetReflection(renderer, scene);
  const weather = createWeather(scene);
  const volume = createVolume(scene);
  const geometry = createArenaGeometry(scene);
  const interaction = createSurfaceInteraction(scene);
  const puddles = createPuddles(scene);
  const materials = createMaterialCalibration();
  const microDetail = createMicroDetail();
  function configureEnvironment(options) { environment.configure(options); reflection.configure(options); puddles.configure(options); weather.configure(options); volume.configure(options); geometry.configure(options); interaction.configure(options); geometry.setWetness(interaction.wetness); weather.setObstacles(interaction.collisions ? geometry.obstacles() : []); lightMatch.configure(options); }
  const load = library();
  let hero, enemy;
  function warm(set, foe) { return Promise.all([load(set), foe && load(foe)]); }
  async function mount(request) {
    microDetail.restore();materials.restore();
    const [main, rival] = await warm(request.set, request.foe);
    if (request !== getRequest()) return;
    lightMatch.reset();
    atmosphere.reset();
    configureEnvironment(null);
    hero?.root.removeFromParent();
    enemy?.root.removeFromParent();
    hero = main();
    scene.add(hero.root);
    enemy = rival?.();
    if (enemy) scene.add(enemy.root);
    if(request.materialLab===true)materials.attach([hero.root,enemy?.root]);
    if(request.microDetailLab===true)microDetail.attach([hero.root,enemy?.root]);
    if (request.inspection) request.clips = hero.clips;
    request.ready = true;
    key.color.set(request.location?.key ?? '#ffe2cc');
    rim.color.set(request.location?.rim ?? '#91ceff');
    if (request.view === 'battle' && !request.hybrid && !request.inspection) {
      atmosphere.apply(request.atmosphere ?? atmosphereOptions(window.location.search), [hero.root, enemy?.root]);
      lightMatch.capture();
      configureEnvironment(request.environment);
    } else { lightMatch.capture(); }
    onMount(request, canvas);
  }
  function paint(now, event, t = 0, c = 0.5, outcome = null) {
    const request = getRequest();
    const { host, view, inspection } = request;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h || document.hidden) return;
    const renderScale = Number.isFinite(request.renderScale) ? T.MathUtils.clamp(request.renderScale,.55,1) : 1;
    const ratio = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1000000 / (w * h)))*renderScale;
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    const arena = view === 'battle',
      hub = view === 'hub',
      close = view === 'profile' && host.dataset.camera === 'portrait';
    const aspect = w / h;
    let span = inspection
      ? request.set.spec.anatomy && !inspection.bone
        ? Math.max(request.set.spec.anatomy.span, request.set.spec.anatomy.width / aspect,
            /^(High|Mid|Low)$/.test(inspection.clip) ? 2.96 / aspect : 0)
        : Math.max(inspection.span, inspection.width / aspect)
      : arena
        ? Math.max(2.72, (request.foe?.spec.anatomy?.arenaWidth ?? 3.55) / aspect)
        : hub
          ? 2.12
          : close
            ? 1.28
            : 2.24;
    if (arena && !request.hybrid && !inspection && Number.isFinite(request.environmentSpan)) {
      span *= T.MathUtils.clamp(request.environmentSpan,.85,1.35);
    }
    let origin = arena
      ? span * (Number.isFinite(request.environmentFloor) ? T.MathUtils.clamp(request.environmentFloor, .42, .90) : aspect > 1 ? 0.82 : (request.location?.floor ?? 0.69))
      : hub
        ? 1.97
        : close
          ? 1.91
          : 2.04;
    let cx = hub ? -0.28 : 0;
    if (arena && !request.hybrid && !inspection && request.environmentCamera) {
      cx += T.MathUtils.clamp(request.environmentCamera.x || 0,-1,1)*span*.035;
      origin += T.MathUtils.clamp(request.environmentCamera.y || 0,-1,1)*span*.035;
    }
    let hybridX;
    if (arena && request.hybrid) {
      const svg = host.querySelector('svg[data-graphic-stage]');
      const box = svg?.viewBox.baseVal;
      if (box?.width && box.height) {
        const scale = Number(host.dataset.actorScale) || 1;
        const meters = request.set.id === 'female' ? 1.745 / 207 : 1.815 / 217;
        const unit = meters / scale;
        span = box.height * unit;
        origin = (294 - box.y) * unit;
        cx = (box.x + box.width / 2 - 400) * unit;
        const x = Number(svg.querySelector('[data-b213-camera="hero"]')?.dataset.groundX || 220);
        hybridX = (x - 400) * unit;
      }
    }
    // R12 places labels at y=112 and sparks near y=194, with the ground
    // at 294 in its SVG. Align these layers to the orthographic camera.
    if (arena && !request.hybrid) {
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
    camera.position.set(0, request.hybrid ? 0 : 0.94, 9);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    const clock =
      reduced.matches ||
      (view === 'profile' && host.querySelector('.ge-motion')?.getAttribute('aria-pressed') === 'true')
        ? 0
        : now / 1000;
    const motion=request.motionLab===true&&!reduced.matches?request.motion:null;
    hero.pose(clock, arena, event, t, c, outcome, hybridX, inspection,motion);

    if (arena && enemy) enemy.pose(clock, true, event, t, c, outcome,undefined,undefined,motion);
    if (inspection) {
      hero.inspect(inspection.yaw, inspection.regions, inspection.contacts);
      const point = inspection.bone ? hero.focus(inspection.bone) : new T.Vector3(0, request.set.spec.anatomy?.center ?? 0.94, 0);
      camera.position.set(point.x, point.y + 0.7, 8);
      camera.lookAt(point);
      camera.left = -span * aspect * 0.5;
      camera.right = -camera.left;
      camera.top = span * 0.5;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
    }
    strike(hero, arena ? event : null, t, c, reduced.matches);
    environment.paint(camera, reduced.matches ? 0 : now / 1000);
    reflection.paint(camera, [hero.root, enemy?.root, geometry.root.visible ? geometry.root : null], reduced.matches ? 0 : now / 1000);
    puddles.paint(canvas.width,canvas.height,reduced.matches ? 0 : now / 1000);
    weather.paint(camera, canvas.height, reduced.matches ? 0 : now / 1000);
    volume.paint(camera, reduced.matches ? 0 : now / 1000);
    renderer.render(scene, camera);
  }
  // Read-only, opt-in measurement after the actual runtime mixer and corrections.
  function motionStats(){
    if(getRequest()?.motionAudit!==true)return null;
    const inspect=(actor,spec)=>{
      if(!actor)return null;
      actor.root.updateMatrixWorld(true);
      const names=spec?.rig==='creature_v2'?[...spec.anatomy.support,spec.anatomy.strike]:['foot_r','foot_l','hand_r'];
      const points={};for(const name of names){const b=actor.root.getObjectByName(name);if(b)points[name]=b.getWorldPosition(new T.Vector3()).toArray();}
      const edge=new T.Vector3(),tip=actor.edge(edge)?edge.toArray():null;
      const model=actor.root.children.find(n=>n.isGroup)||actor.root.children[0];
      return {points,tip,breathing:actor.breathingStats(),support:actor.supportStats(),modelPosition:model?.getWorldPosition(new T.Vector3()).toArray()??null};
    };
    return {hero:inspect(hero,getRequest().set.spec),enemy:inspect(enemy,getRequest().foe?.spec)};
  }
  return { canvas, mount, paint, warm, motionStats, setMaterialOptions: o => materials.configure(o), materialStats: () => materials.stats(), setMicroDetail: o => microDetail.configure(o), microDetailStats: () => microDetail.stats(), setWaterFilm: o => microDetail.configureFilm(o), waterFilmStats: () => microDetail.filmStats(), setEnvironment: configureEnvironment, cameraStats: () => ({left:camera.left,right:camera.right,top:camera.top,bottom:camera.bottom}), renderStats: () => ({width:canvas.width,height:canvas.height,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures}), lightStats: () => lightMatch.stats(), puddleStats: () => puddles.stats(), puddleMaskAt: (x,y) => puddleMask(x,y), interactionStats: () => ({...interaction.stats(),obstacles:weather.obstacleCount}), surfaceHeight: (x,z) => weather.surfaceHeight(x,z), geometryStats: () => geometry.stats(), setGeometryLayout: items => geometry.setLayout(items), getGeometryLayout: () => geometry.getLayout(), volumeStats: () => volume.stats(), weatherStats: () => weather.stats(), reflectionStats: () => ({ passes: reflection.passes, size: reflection.size }) };
}

function fail(error) {
  console.warn('Astra: using R12 graphics', error);
  failed = true;
  cancelAnimationFrame(frameId);
  stage?.canvas.remove();
  if (current?.host) delete current.host.dataset.astra;
  if (current) { current.ready = false; current.mode = 'legacy'; }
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
    view === 'battle' && current.foe ? 'Герой и ' + current.foe.spec.label : 'Герой в текущей экипировке',
  );
  host.dataset.astra = current.hybrid ? 'hybrid' : view;
  canvas.dataset.loadout = set.key;
  if (view === 'battle') host.style.setProperty('--location', 'url("' + background + '")');
  host.prepend(canvas);
  // Render the first real frame before the controller reveals the arena.
  stage.paint(performance.now());
  current.mode = current.hybrid ? 'hybrid' : '3d';
  lastPreview = -Infinity;
  preview(performance.now());
}
let warmedKey = '', warmTask;
function prewarm(look, foe) {
  const set = wardrobe(look), rival = opponent(foe);
  if (!set || failed) return;
  const key = set.key + '/' + foe;
  if (key === warmedKey) return warmTask;
  warmedKey = key;
  pending ??= prepare().then(result => (stage = result));
  warmTask = pending.then(result => result.warm(set, rival)).catch(error => {
    if (warmedKey === key) warmedKey = '';
    console.warn('Arena preload:', error);
  });
  return warmTask;
}
function present(view, look, foe, zone, legacy) {
  // R12 settles the profile before the last attack finishes. Retain the
  // encounter visuals through the final impact, fall and victory.
  if (view === 'battle' && current?.view === 'battle') return;
  const nextSet = wardrobe(look);
  if (nextSet && current?.host && current.view === view && current.set?.key === nextSet.key && !failed) return;
  cancelAnimationFrame(frameId);
  if (current?.host) delete current.host.dataset.astra;
  stage?.canvas.remove();
  const set = nextSet;
  const rival = view === 'battle' ? opponent(foe) : null;
  const eligible = set && !failed;
  const hybrid = view === 'battle' && !!set && !rival;
  const host = eligible && hosts[view];
  const location = catalog.arenas[zone] || catalog.arenas.street;
  const background = location.map;
  const request = (current = { host, view, set, legacy, background, location, foe: rival, hybrid, mode: host ? 'loading' : 'legacy' });
  legacy(view === 'profile' && (!host || !stage));
  if (!host) return;
  pending ??= prepare().then((result) => (stage = result));
  const timeout = setTimeout(() => {
    if (request === current && request.mode === 'loading') fail(Error('3D load timeout'));
  }, 14000);
  pending
    .then((result) => {
      if (request === current && !failed) return result.mount(request);
    })
    .catch((error) => {
      if (request === current) fail(error);
    })
    .finally(() => clearTimeout(timeout));
}

function battle(now, playing, outcome, timing, progress) {
  if (!stage || !current?.ready || current.view !== 'battle' || failed) return;
  try {
    current.host.dataset.astraActor = playing?.event.actor || '';
    if (playing) {
      const m = timing(playing.event);
      stage.paint(now, playing.event, progress(now - playing.start, m), m.contact);
    } else
      stage.paint(now, null, 0, 0.5, outcome && { winner: outcome.winner, elapsed: now - outcome.start });
  } catch (error) {
    fail(error);
  }
}
function battleMode() { return current?.view === 'battle' ? current.mode : 'legacy'; }
window.Astra = { present, battle, battleMode, prewarm, hasOpponent: id => !!opponent(id) };
if (document.body.dataset.lab) window.Astra.lab = { prepare, catalog, wardrobe, opponent, loadAuthoring: () => import(new URL('authoring.js', document.baseURI).href) };
